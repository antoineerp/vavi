/**
 * L'APPEL ENTRANT D'UN AUTRE LOGICIEL (Antoine, 01/12 : brancher son propre n8n à son app, dans les deux sens) — un agent
 * au réveil `webhook` reçoit le corps qu'envoie le n8n (Make, Zapier) du propriétaire, si la clé de l'app est la bonne.
 * Rougit sur le code d'avant : le réveil `webhook` n'existait pas (app.json refusé), aucune clé ni adresse, et Claude
 * n'avait aucun pas à pas pour brancher n8n.
 */
import { spawn } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { lireCeQueClaudeEnvoie } from '@/lib/backend/app/manifeste';
import { laCleEstBonne, laCleRecue, lAdresseDuWebhook, leDeclencheurDEssai, LE_PAS_A_PAS_DE_N8N, lireLAppel, OCTETS_D_UN_APPEL, PREFIXE_DE_LA_CLE, uneCleNeuve } from '@/lib/agents/l-appel-entrant';
import { lancerUnAgent, type Lanceur } from '@/lib/agents/le-moteur';
import type { Briques } from '@/lib/agents/le-protocole';
import { MODES_D_EMPLOI } from '@/lib/mcp/les-gestes';
import { DIRECTION } from '../aides/un-manifeste';

const base = { version: 1, nature: 'app', nom: 'Atelier', description: 'Une app.', langues: { principale: 'fr' }, direction: DIRECTION, organisations: 'une',
  roles: [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }],
  tables: [{ nom: 'prospect', libelle: 'Prospects', appartenance: 'organisation', lecture: ['gerant'], ecriture: ['gerant'], champs: [{ nom: 'nom', libelle: 'Nom', type: 'texte' }] }] };
const agent = (reveil: unknown) => ({ nom: 'depuis_n8n', libelle: 'Prospects de n8n', dit: 'Range chaque prospect que le n8n du propriétaire envoie.', reveil });

describe('un logiciel du propriétaire réveille l’app', () => {
  it('app.json : un agent au réveil `webhook` ; « n8n » ou « zapier » se lit `webhook`', () => {
    const ok = lireCeQueClaudeEnvoie({ ...base, agents: [agent({ type: 'webhook' })] });
    if (!ok.ok) throw new Error(ok.erreurs.join(' | '));
    expect(ok.manifeste.agents[0]!.reveil).toEqual({ type: 'webhook' });
    for (const nom of ['n8n', 'Zapier', 'make']) {
      const r = lireCeQueClaudeEnvoie({ ...base, agents: [agent({ type: nom })] });
      if (!r.ok) throw new Error(r.erreurs.join(' | '));
      expect(r.manifeste.agents[0]!.reveil).toEqual({ type: 'webhook' });
    }
  });

  it('la clé : neuve à chaque fois, lue de Authorization: Bearer ou X-Vavi-Cle, comparée exactement ; absente, rien n’ouvre', () => {
    const a = uneCleNeuve();
    expect(a.startsWith(PREFIXE_DE_LA_CLE)).toBe(true);
    expect(a.length).toBeGreaterThan(40);
    expect(uneCleNeuve()).not.toBe(a);
    expect(laCleRecue(new Headers({ authorization: `Bearer ${a}` }))).toBe(a);
    expect(laCleRecue(new Headers({ 'x-vavi-cle': a }))).toBe(a);
    expect(laCleRecue(new Headers({ authorization: 'Basic eDp5' }))).toBeNull();
    expect(laCleEstBonne(a, a)).toBe(true);
    expect(laCleEstBonne(a, `${a}x`)).toBe(false);
    expect(laCleEstBonne(a, null)).toBe(false);
    expect(laCleEstBonne(null, a)).toBe(false);
    expect(laCleEstBonne('', '')).toBe(false);
  });

  it('le corps : un JSON tel quel, un formulaire en objet, un texte en { texte } ; trop gros ou JSON cassé, refusé', () => {
    expect(lireLAppel('{"nom":"Durand","montant":12}', 'application/json')).toEqual({ lu: true, donnees: { nom: 'Durand', montant: 12 } });
    expect(lireLAppel('[1,2]', null)).toEqual({ lu: true, donnees: [1, 2] });
    expect(lireLAppel('nom=Durand&ville=Lyon', 'application/x-www-form-urlencoded')).toEqual({ lu: true, donnees: { nom: 'Durand', ville: 'Lyon' } });
    expect(lireLAppel('Bonjour', 'text/plain')).toEqual({ lu: true, donnees: { texte: 'Bonjour' } });
    expect(lireLAppel('', 'application/json')).toEqual({ lu: true, donnees: {} });
    expect(lireLAppel('{"nom":', 'application/json')).toMatchObject({ lu: false, statut: 400 });
    expect(lireLAppel('x'.repeat(OCTETS_D_UN_APPEL + 1), 'text/plain')).toMatchObject({ lu: false, statut: 413 });
  });

  it('l’adresse de l’agent, sans double barre', () => {
    expect(lAdresseDuWebhook('https://www.vavi.dev/', 'ba1411bd-669f-43ef-9b21-435588d9396f', 'depuis_n8n'))
      .toBe('https://www.vavi.dev/api/agents/ba1411bd-669f-43ef-9b21-435588d9396f/webhook/depuis_n8n');
  });

  it('un appel feint (try_agent) : l’entrée de l’essai arrive comme le corps, dans ctx.declencheur.donnees', async () => {
    const d = leDeclencheurDEssai('{"nom":"Durand"}', new Date('2026-12-01T10:00:00Z'));
    expect(d).toEqual({ type: 'webhook', essai: true, donnees: { nom: 'Durand' }, recu_le: '2026-12-01T10:00:00.000Z' });
    const direct: Lanceur = (dossier, commande) => spawn(process.execPath, [...commande], { cwd: dossier, stdio: ['pipe', 'pipe', 'pipe'] });
    const code = '"use strict";exports.default=async function(ctx){const d=ctx.declencheur;return d.type+\':\'+d.donnees.nom;};';
    const r = await lancerUnAgent({ lanceur: direct, briques: {} as Briques, code, declencheur: d });
    expect(r).toMatchObject({ ok: true, resultat: 'webhook:Durand' });
  }, 20_000);

  it('Claude a le pas à pas : les deux sens, la clé jamais dans la conversation', () => {
    expect(Object.keys(MODES_D_EMPLOI)).toContain('n8n');
    const t = LE_PAS_A_PAS_DE_N8N.join('\n');
    expect(t).toContain("reveil: { \"type\": \"webhook\" }");
    expect(t).toContain("capacites.connecteur.appeler('n8n'");
    expect(t).toMatch(/Never ask for the key/);
  });
});
