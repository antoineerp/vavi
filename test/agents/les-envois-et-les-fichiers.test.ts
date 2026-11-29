/**
 * Un agent ENVOIE et LIT (28/11, relevé des besoins des PME) : le courriel et le SMS par le fournisseur du propriétaire,
 * le fichier joint à une ligne (son texte, ou l'image montrée à l'IA). Rougit sur le code d'avant : le protocole ne
 * connaissait ni `courriel`, ni `sms`, ni `fichier`, et l'IA de l'agent ne recevait aucune image.
 * Mêmes règles que les connecteurs : chaque envoi au journal, rien ne part pendant un essai, un plafond par jour.
 */
import { describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { lancerUnAgent, type Lanceur } from '@/lib/agents/le-moteur';
import { executer, nouveauxCompteurs, BORNES, type Briques } from '@/lib/agents/le-protocole';
import { lesBriquesReelles } from '@/lib/agents/les-briques';
import type { DependancesDesPieces } from '@/lib/capacites/les-pieces-jointes';

const direct: Lanceur = (dossier, commande) => spawn(process.execPath, [...commande], { cwd: dossier, stdio: ['pipe', 'pipe', 'pipe'] });
const code = (corps: string) => `"use strict";Object.defineProperty(exports,"__esModule",{value:true});exports.default=async function(ctx){${corps}};`;
const PROJET = '11111111-2222-3333-4444-555555555555';
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

/** Les pièces d'une app : `factures/f1/piece` est un texte, `tickets/t1/photo` une image ; la base dit le chemin de la ligne. */
function desPieces(): DependancesDesPieces {
  const fichiers: Record<string, { nom: string; type: string | null; octets: Uint8Array }> = {
    [`${PROJET}/factures/f1/a`]: { nom: 'facture.txt', type: 'text/plain', octets: new TextEncoder().encode('Facture 42 : total 120 €') },
    [`${PROJET}/tickets/t1/b`]: { nom: 'ticket.png', type: null, octets: PNG },
  };
  return {
    schema: async () => ({ lu: true, valeur: 's' }),
    async base(_c, _s, _f, a) {
      const chemin = Object.keys(fichiers).find((k) => k.startsWith(`${PROJET}/${a.p_table}/${a.p_id}/`));
      return { lu: true, valeur: chemin ? { chemin, nom: fichiers[chemin]!.nom, type: fichiers[chemin]!.type } : null };
    },
    lire: async (chemin) => ({ lu: true, valeur: fichiers[chemin]?.octets ?? null }),
    deposer: async () => 'non', supprimer: async () => 'non',
  };
}

function lesBriques(o: { cles?: Record<string, string>; plafond?: boolean; appels?: string[]; modele?: unknown[] }): Briques {
  const cles = o.cles ?? {};
  return lesBriquesReelles({
    base: {} as never, schema: 's', compte: 'c', cleIA: 'sk', modele: 'm', plafondIA: async () => ({ lu: true, valeur: true }),
    appel: async (_u, i) => { o.modele?.push(JSON.parse(i.body)); return { ok: true, status: 200, text: async () => JSON.stringify({ content: [{ type: 'text', text: 'lu' }], stop_reason: 'end_turn' }) }; },
    connecteurs: () => ({}) as never, proprietaire: 'c', comptesQuiOntRelie: async () => ({ lu: true, valeur: [] }), projet: PROJET, pieces: desPieces(),
    secret: async (nom) => ({ lu: true, valeur: cles[nom] ?? null }),
    plafondDEnvoi: async () => ({ lu: true, valeur: o.plafond ?? true }),
    envoi: async (url) => { o.appels?.push(url); return { ok: true, status: 200, text: async () => '{"id":"e1","sid":"SM1"}', headers: { get: () => null } }; },
    opposition: { opposees: async () => ({ lu: true, valeur: new Set<string>() }), ajouter: async () => ({ lu: true, valeur: null }), retirer: async () => ({ lu: true, valeur: null }), lister: async () => ({ lu: true, valeur: [] }) },
    cleDesLiens: Buffer.alloc(32, 7),
  });
}
const RESEND = { RESEND_API_KEY: 're_x', COURRIEL_EXPEDITEUR: 'bonjour@exemple.fr' };
const TWILIO = { TWILIO_ACCOUNT_SID: `AC${'a'.repeat(32)}`, TWILIO_AUTH_TOKEN: 't', TWILIO_NUMERO: '+33600000000' };

describe('le protocole : courriel, SMS, fichier', () => {
  it('relit un envoi avant la brique, et chaque envoi va au journal', async () => {
    const c = nouveauxCompteurs();
    const b = lesBriques({ cles: RESEND, appels: [] });
    expect(await executer('courriel', { a: 'pas-une-adresse', sujet: 's', texte: 't' }, b, c)).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/^courriel\.envoyer: .*adresse/) });
    expect(await executer('courriel', { a: ['Client@Exemple.fr'], sujet: 'Relance', texte: 'Votre facture 42' }, b, c)).toEqual({ lu: true, valeur: { envoye: true, id: 'e1' } });
    expect(c.journal).toEqual(['courriel → client@exemple.fr : sent']);
    expect(await executer('sms', { a: '06 12', texte: 'x' }, b, c)).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/^sms\.envoyer:/) });
    expect(await executer('fichier', { table: 'factures', id: 'f1' }, b, c)).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/^fichier\.lire:/) });
    expect(await executer('ia', { prompt: 'p', images: 'photo' }, b, c)).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/^ia: `images`/) });
  });
  it(`borne les envois d'une course à ${BORNES.envois}`, async () => {
    const c = nouveauxCompteurs();
    c.envois = BORNES.envois;
    expect(await executer('courriel', { a: 'a@b.fr', sujet: 's', texte: 't' }, lesBriques({ cles: RESEND }), c)).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/at most/) });
  });
});

describe('les briques réelles : courriel et SMS', () => {
  it('pendant un essai, rien ne part, même branché : la règle des connecteurs, dans le protocole', async () => {
    const appels: string[] = [];
    const c = nouveauxCompteurs(true);
    expect(await executer('courriel', { a: 'a@b.fr', sujet: 's', texte: 't' }, lesBriques({ cles: RESEND, appels }), c)).toEqual({ lu: true, valeur: { envoye: false, id: null, simule: true } });
    const r = await executer('sms', { a: '+33612345678', texte: 'rappel' }, lesBriques({ appels }), c);
    expect(r).toEqual({ lu: true, valeur: { envoye: false, id: null, simule: true } });
    expect(appels).toEqual([]);
    expect(c.journal).toEqual(['courriel → a@b.fr : not sent (try)', 'sms → +33612345678 : not sent (try)']);
  });
  it('pour de vrai : envoie par le fournisseur du propriétaire ; sans clé ou au plafond, refuse et dit pourquoi', async () => {
    const appels: string[] = [];
    expect(await lesBriques({ cles: TWILIO, appels }).sms({ a: '+33612345678', texte: 'rappel' }, false)).toEqual({ lu: true, valeur: { envoye: true, id: 'SM1' } });
    expect(appels[0]).toMatch(/^https:\/\/api\.twilio\.com\//);
    expect(await lesBriques({}).courriel({ a: ['a@b.fr'], sujet: 's', texte: 't' }, [], false)).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/RESEND_API_KEY/) });
    expect(await lesBriques({ cles: RESEND, plafond: false }).courriel({ a: ['a@b.fr'], sujet: 's', texte: 't' }, [], false)).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/daily cap/) });
  });
});

describe('les briques réelles : le fichier d’une ligne', () => {
  it('lit le texte d’un document, dit une image, et refuse une ligne sans pièce', async () => {
    const b = lesBriques({});
    expect(await b.fichier({ table: 'factures', id: 'f1', colonne: 'piece' })).toEqual({ lu: true, valeur: { nom: 'facture.txt', type: 'text/plain', nature: 'texte', texte: 'Facture 42 : total 120 €', image: false } });
    expect(await b.fichier({ table: 'tickets', id: 't1', colonne: 'photo' })).toMatchObject({ lu: true, valeur: { type: 'image/png', image: true, texte: null } });
    expect(await b.fichier({ table: 'factures', id: 'f9', colonne: 'piece' })).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/^fichier factures f9 piece:/) });
  });
  it('montre l’image d’une ligne au modèle ; un document n’est pas une image', async () => {
    const modele: unknown[] = [];
    const b = lesBriques({ modele });
    expect(await b.ia({ prompt: 'Le total ?', system: null, maxTokens: 500, schema: null, images: [{ table: 'tickets', id: 't1', colonne: 'photo' }] })).toEqual({ lu: true, valeur: 'lu' });
    expect(modele[0]).toMatchObject({ messages: [{ content: [{ type: 'image', source: { media_type: 'image/png', data: Buffer.from(PNG).toString('base64') } }, { type: 'text', text: 'Le total ?' }] }] });
    expect(await b.ia({ prompt: 'p', system: null, maxTokens: 500, schema: null, images: [{ table: 'factures', id: 'f1', colonne: 'piece' }] })).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/not a PNG/) });
  });
});

describe('le contexte de l’agent, dans son processus', () => {
  it('ctx.courriel.envoyer, ctx.sms.envoyer, ctx.fichier.lire et ctx.ia.texte avec images', async () => {
    const modele: unknown[] = [];
    const r = await lancerUnAgent({ lanceur: direct, briques: lesBriques({ cles: RESEND, modele }), declencheur: { type: 'essai', entree: '' }, code: code(`
      const f = await ctx.fichier.lire('factures', 'f1', 'piece');
      const e = await ctx.courriel.envoyer({ a: 'client@exemple.fr', sujet: 'Votre facture', texte: f.texte });
      const s = await ctx.sms.envoyer({ a: '+33612345678', texte: 'Facture envoyée' });
      const t = await ctx.ia.texte('Le total ?', { images: [{ table: 'tickets', id: 't1', colonne: 'photo' }] });
      return [f.nature, e.simule, s.simule, t].join(' ');`) });
    expect(r).toMatchObject({ ok: true, resultat: 'texte true true lu', ia: 1 });
    expect(r.journal).toEqual(expect.arrayContaining(['courriel → client@exemple.fr : not sent (try)']));
    expect(modele).toHaveLength(1);
  }, 20_000);
});
