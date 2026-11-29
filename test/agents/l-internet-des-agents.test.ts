/**
 * Un agent va sur internet, seulement aux adresses qu'il DÉCLARE (Antoine, 29/11 : « que vavi sache faire tout ce qui
 * manque »). Rougit sur le code d'avant : le protocole ne connaissait pas `web` (« unknown request web »), app.json
 * n'avait pas `agents[].internet`, et le build ne posait pas la liste à côté du code des agents.
 * La porte reste celle des connecteurs : https seul, l'hôte déclaré seul, aucune adresse interne, aucune clé posée par
 * l'agent ; pendant un essai, seules les lectures partent.
 */
import { describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { lancerUnAgent, type Lanceur } from '@/lib/agents/le-moteur';
import { executer, nouveauxCompteurs, type Briques } from '@/lib/agents/le-protocole';
import { lesBriquesReelles, lesHotesDeLAgent } from '@/lib/agents/les-briques';
import { lInternetDesAgents } from '@/lib/atelier/construire';
import { Agent } from '@/lib/backend/app/les-agents';
import { fetchSortant, type OptionsSortie } from '@/lib/connecteurs/la-sortie';

const direct: Lanceur = (dossier, commande) => spawn(process.execPath, [...commande], { cwd: dossier, stdio: ['pipe', 'pipe', 'pipe'] });
const code = (corps: string) => `"use strict";Object.defineProperty(exports,"__esModule",{value:true});exports.default=async function(ctx){${corps}};`;
const PUBLIC = async () => ['142.250.0.1'];

function lesBriques(internet: readonly string[], vus: string[], resolveur = PUBLIC): Briques {
  return lesBriquesReelles({
    base: {} as never, schema: 's', compte: 'c', cleIA: null, modele: 'm', plafondIA: async () => ({ lu: true, valeur: true }),
    connecteurs: () => ({}) as never, proprietaire: 'c', comptesQuiOntRelie: async () => ({ lu: true, valeur: [] }), projet: 'p', pieces: {} as never,
    secret: async () => ({ lu: true, valeur: null }), plafondDEnvoi: async () => ({ lu: true, valeur: true }), internet,
    // Ce qui est vraiment parti : la porte (`fetchSortant`) a laissé passer.
    sortir: (url: string, o: OptionsSortie) => fetchSortant(url, { ...o, resolveur,
      transport: (async () => { vus.push(`${o.methode} ${url} ${JSON.stringify(o.entetes)}`); return Response.json({ pluie: 3 }); }) as unknown as typeof fetch }),
  });
}

describe('app.json : les adresses d’un agent', () => {
  const lu = (internet: unknown) => Agent.safeParse({ nom: 'meteo', libelle: 'Météo', dit: 'Prévient la veille d’un jour de pluie.', reveil: { type: 'horaire', cadence: 'quotidien' }, internet });
  it('une URL est réparée en son hôte, les doublons retirés ; absente : aucune adresse', () => {
    expect(lu(['https://API.open-meteo.com/v1/forecast?x=1', 'api.open-meteo.com', '*.data.gouv.fr'])).toMatchObject({ success: true, data: { internet: ['api.open-meteo.com', '*.data.gouv.fr'] } });
    expect(lu(undefined)).toMatchObject({ success: true, data: { internet: [] } });
  });
  it('refuse une adresse IP, un suffixe entier, une adresse interne ou vavi lui-même', () => {
    for (const h of ['169.254.169.254', '*.fr', 'localhost', 'base.internal', 'www.vavi.dev', 'pas un hôte']) expect(lu([h]).success, h).toBe(false);
    expect(lu(Array.from({ length: 21 }, (_, i) => `h${i}.exemple.fr`)).success).toBe(false);
  });
});

describe('le build pose la liste, l’agent la relit', () => {
  it('chaque agent garde ses hôtes ; une entrée illisible n’ouvre rien', () => {
    const t = JSON.stringify(lInternetDesAgents(JSON.stringify({ agents: [{ nom: 'meteo', internet: ['api.open-meteo.com'] }, { nom: 'tri' }] })));
    expect(lesHotesDeLAgent(t, 'meteo')).toEqual(['api.open-meteo.com']);
    expect(lesHotesDeLAgent(t, 'tri')).toEqual([]);
    expect(lesHotesDeLAgent(null, 'meteo')).toEqual([]);
    expect(lesHotesDeLAgent('{"meteo":["10.0.0.1","api.open-meteo.com"]}', 'meteo')).toEqual(['api.open-meteo.com']);
    expect(lInternetDesAgents('pas du json')).toEqual({});
  });
});

describe('le protocole : web', () => {
  it('va à un hôte déclaré, rend la réponse lue, et l’appel est au journal', async () => {
    const vus: string[] = [];
    const c = nouveauxCompteurs();
    expect(await executer('web', { url: 'https://api.open-meteo.com/v1/forecast?d=1' }, lesBriques(['api.open-meteo.com'], vus), c))
      .toEqual({ lu: true, valeur: { ok: true, statut: 200, corps: '{"pluie":3}', donnees: { pluie: 3 } } });
    expect(c.journal).toEqual(['web GET https://api.open-meteo.com/v1/forecast?d=1 → 200']);
    expect(vus[0]).toMatch(/vavi-agent/);
  });
  it('refuse un hôte non déclaré, un agent sans adresse, une adresse interne, http', async () => {
    const vus: string[] = [];
    expect(await executer('web', { url: 'https://evil.example.com/' }, lesBriques(['api.open-meteo.com'], vus), nouveauxCompteurs()))
      .toMatchObject({ lu: false, pourquoi: expect.stringMatching(/not in the `internet` of this agent/) });
    expect(await executer('web', { url: 'https://api.open-meteo.com/' }, lesBriques([], vus), nouveauxCompteurs()))
      .toMatchObject({ lu: false, pourquoi: expect.stringMatching(/declares no address; add « api.open-meteo.com »/) });
    expect(await executer('web', { url: 'https://api.open-meteo.com/' }, lesBriques(['api.open-meteo.com'], vus, async () => ['10.0.0.5']), nouveauxCompteurs()))
      .toMatchObject({ lu: false, pourquoi: expect.stringMatching(/adresse-interne/) });
    expect(await executer('web', { url: 'http://api.open-meteo.com/' }, lesBriques(['api.open-meteo.com'], vus), nouveauxCompteurs()))
      .toMatchObject({ lu: false, pourquoi: expect.stringMatching(/https:\/\//) });
    expect(vus).toEqual([]);
  });
  it('aucune clé posée par l’agent : authorization, cookie, x-api-key sont refusés (un service à clé est un connecteur)', async () => {
    for (const k of ['Authorization', 'cookie', 'x-api-key']) {
      expect(await executer('web', { url: 'https://api.open-meteo.com/', entetes: { [k]: 'x' } }, lesBriques(['api.open-meteo.com'], []), nouveauxCompteurs()))
        .toMatchObject({ lu: false, pourquoi: expect.stringMatching(/is a connector/) });
    }
  });
  it('pendant un essai, un POST ne part pas ; un GET part', async () => {
    const vus: string[] = [];
    const essai = nouveauxCompteurs(true);
    const b = lesBriques(['api.exemple.fr'], vus);
    expect(await executer('web', { url: 'https://api.exemple.fr/inscrire', methode: 'post', requete: { a: 1 } }, b, essai)).toMatchObject({ lu: true, valeur: { simule: true } });
    expect(await executer('web', { url: 'https://api.exemple.fr/lire' }, b, essai)).toMatchObject({ lu: true, valeur: { statut: 200 } });
    expect(vus).toHaveLength(1);
    expect(essai.journal).toEqual(['web POST https://api.exemple.fr/inscrire → not sent (try)', 'web GET https://api.exemple.fr/lire → 200']);
  });
  it('un POST réel envoie son corps en JSON', async () => {
    const vus: string[] = [];
    await executer('web', { url: 'https://api.exemple.fr/x', methode: 'POST', requete: { a: 1 } }, lesBriques(['api.exemple.fr'], vus), nouveauxCompteurs());
    expect(vus[0]).toMatch(/^POST https:\/\/api\.exemple\.fr\/x .*"content-type":"application\/json"/);
  });
});

describe('le code d’un agent appelle ctx.web.appeler', () => {
  it('dans le moteur, de bout en bout', async () => {
    const r = await lancerUnAgent({ lanceur: direct, briques: lesBriques(['api.open-meteo.com'], []), declencheur: { type: 'essai', entree: '' }, code: code(`
      const m = await ctx.web.appeler('https://api.open-meteo.com/v1/forecast');
      return 'pluie ' + m.donnees.pluie;`) });
    expect(r).toMatchObject({ ok: true, resultat: 'pluie 3' });
    const refus = await lancerUnAgent({ lanceur: direct, briques: lesBriques(['api.open-meteo.com'], []), declencheur: { type: 'essai', entree: '' }, code: code(`await ctx.web.appeler('https://ailleurs.fr/');`) });
    expect(refus).toMatchObject({ ok: false, etape: 'agent', erreur: expect.stringMatching(/ailleurs\.fr/) });
  }, 20_000);
});
