/**
 * Le démarchage tenu par la loi (29/11) : avant, un courriel d'agent partait sans lien de désinscription, à une liste
 * entière en un message, et rien n'arrêtait le suivant vers une personne qui avait dit « stop ».
 */
import { describe, expect, it } from 'vitest';
import { lAdresse, leLien, lePied, lireLeLien } from '@/lib/demarchage/la-desinscription';
import { envoyerUnCourriel, leNumeroPeutRecevoir, type LOpposition } from '@/lib/demarchage/l-envoi-garde';
import { lireLaPreparation } from '@/lib/demarchage/la-file-a-valider';
import { executer, nouveauxCompteurs, type Briques } from '@/lib/agents/le-protocole';
import { lesBriquesReelles } from '@/lib/agents/les-briques';

const PROJET = '11111111-2222-4333-8444-555555555555';
const CLE = Buffer.alloc(32, 3);
const RESEND = { fournisseur: 'resend' as const, cles: ['re_x'], de: 'bonjour@exemple.fr' };

function uneListe(opposees: string[]): LOpposition & { ajoutees: string[] } {
  const ajoutees: string[] = [];
  return {
    ajoutees,
    opposees: async (_p, a) => ({ lu: true, valeur: new Set(a.filter((x) => opposees.includes(x))) }),
    ajouter: async (_p, a) => { ajoutees.push(a); return { lu: true, valeur: null }; },
    retirer: async () => ({ lu: true, valeur: null }), lister: async () => ({ lu: true, valeur: [] }),
  };
}
function unFournisseur() {
  const corps: Record<string, unknown>[] = [];
  const appel = async (_u: string, i: { body: string }) => { corps.push(JSON.parse(i.body)); return { ok: true, status: 200, text: async () => `{"id":"e${corps.length}"}`, headers: { get: () => null } }; };
  return { corps, appel };
}

describe('le lien « ne plus recevoir »', () => {
  it('se signe et se relit ; altéré, il ne désigne personne', () => {
    const lien = leLien(CLE, 'https://www.vavi.dev/', PROJET, 'jean@exemple.fr');
    expect(lien).toMatch(/^https:\/\/www\.vavi\.dev\/api\/desinscription\?p=/);
    const q = new URL(lien).searchParams;
    expect(lireLeLien(CLE, { p: q.get('p'), a: q.get('a'), s: q.get('s') })).toEqual({ projet: PROJET, adresse: 'jean@exemple.fr' });
    const autre = Buffer.from('marie@exemple.fr').toString('base64url');
    expect(lireLeLien(CLE, { p: q.get('p'), a: autre, s: q.get('s') })).toBeNull();
    expect(lireLeLien(Buffer.alloc(32, 4), { p: q.get('p'), a: q.get('a'), s: q.get('s') })).toBeNull();
  });
  it('met une adresse en forme : courriel en minuscules, numéro français en +33', () => {
    expect(lAdresse(' Jean@Exemple.FR ')).toEqual({ adresse: 'jean@exemple.fr', canal: 'courriel' });
    expect(lAdresse('06 12 34 56 78')).toEqual({ adresse: '+33612345678', canal: 'telephone' });
    expect(lAdresse('+44 7700 900123')).toEqual({ adresse: '+447700900123', canal: 'telephone' });
    expect(lAdresse('n’importe quoi')).toBeNull();
  });
});

describe('l’envoi gardé', () => {
  const sait = (opposees: string[], service = false) => ({ projet: PROJET, app: 'Atelier Lou', langue: 'fr' as const, service, opposition: uneListe(opposees), cle: CLE, plateforme: 'https://www.vavi.dev' });

  it('un démarchage part à chacun, avec son lien et les en-têtes du désabonnement en un clic ; jamais à une adresse opposée', async () => {
    const f = unFournisseur();
    const r = await envoyerUnCourriel(f.appel, RESEND, { a: ['a@exemple.fr', 'stop@exemple.fr', 'b@exemple.fr'], sujet: 'Votre site', texte: 'Bonjour' }, sait(['stop@exemple.fr']));
    expect(r).toMatchObject({ lu: true, valeur: { envoyes: ['a@exemple.fr', 'b@exemple.fr'], opposees: ['stop@exemple.fr'] } });
    expect(f.corps.map((c) => c.to)).toEqual([['a@exemple.fr'], ['b@exemple.fr']]);
    expect(String(f.corps[0]!.text)).toMatch(/^Bonjour\n\n—\nVous ne souhaitez plus recevoir de messages de Atelier Lou \? https:\/\/www\.vavi\.dev\/api\/desinscription\?/);
    expect(f.corps[0]!.headers).toMatchObject({ 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click', 'List-Unsubscribe': expect.stringMatching(/^<https:\/\/www\.vavi\.dev\/api\/desinscription\?/) });
    // Chaque lien désigne SON destinataire.
    const q = new URL(String(f.corps[1]!.text).split(' ').pop()!).searchParams;
    expect(lireLeLien(CLE, { p: q.get('p'), a: q.get('a'), s: q.get('s') })?.adresse).toBe('b@exemple.fr');
  });
  it('toutes les adresses opposées : rien ne part, et c’est dit', async () => {
    const f = unFournisseur();
    expect(await envoyerUnCourriel(f.appel, RESEND, { a: ['stop@exemple.fr'], sujet: 's', texte: 't' }, sait(['stop@exemple.fr']))).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/asked to receive no more/) });
    expect(f.corps).toEqual([]);
  });
  it('un service rendu (une facture) part tel quel, même à une adresse opposée', async () => {
    const f = unFournisseur();
    expect(await envoyerUnCourriel(f.appel, RESEND, { a: ['stop@exemple.fr'], sujet: 'Facture', texte: 'Ci-joint' }, sait(['stop@exemple.fr'], true))).toMatchObject({ lu: true });
    expect(f.corps[0]).toMatchObject({ text: 'Ci-joint' });
    expect(f.corps[0]!.headers).toBeUndefined();
  });
  it('sans la clé des liens, aucun démarchage ne part', async () => {
    const f = unFournisseur();
    expect(await envoyerUnCourriel(f.appel, RESEND, { a: ['a@exemple.fr'], sujet: 's', texte: 't' }, { ...sait([]), cle: null })).toMatchObject({ lu: false });
    expect(f.corps).toEqual([]);
  });
  it('un SMS ou un appel à un numéro opposé est refusé', async () => {
    expect(await leNumeroPeutRecevoir('06 12 34 56 78', { projet: PROJET, service: false, opposition: uneListe(['+33612345678']) })).toMatch(/asked to receive no more/);
    expect(await leNumeroPeutRecevoir('+33612345678', { projet: PROJET, service: true, opposition: uneListe(['+33612345678']) })).toBeNull();
    expect(await leNumeroPeutRecevoir('+33699999999', { projet: PROJET, service: false, opposition: uneListe(['+33612345678']) })).toBeNull();
  });
  it('le pied se dit dans la langue de l’app', () => {
    expect(lePied('en', 'Lou', 'https://x')).toBe('\n\n—\nYou no longer wish to receive messages from Lou? https://x');
  });
});

describe('un agent : préparer, et la liste tenue dans ses envois', () => {
  const briques = (opposees: string[], ranges: unknown[], corps: Record<string, unknown>[]): Briques => lesBriquesReelles({
    base: {} as never, schema: 's', compte: 'c', cleIA: null, modele: 'm', plafondIA: async () => ({ lu: true, valeur: true }),
    connecteurs: () => ({}) as never, proprietaire: 'c', comptesQuiOntRelie: async () => ({ lu: true, valeur: [] }), projet: PROJET, pieces: {} as never,
    secret: async (n) => ({ lu: true, valeur: ({ RESEND_API_KEY: 're_x', COURRIEL_EXPEDITEUR: 'bonjour@exemple.fr' } as Record<string, string>)[n] ?? null }),
    plafondDEnvoi: async () => ({ lu: true, valeur: true }),
    envoi: async (_u, i) => { corps.push(JSON.parse(i.body)); return { ok: true, status: 200, text: async () => '{"id":"e1"}', headers: { get: () => null } }; },
    manifeste: async () => ({ lu: true, valeur: { nom: 'Atelier Lou', editeur: undefined, vente: undefined, langues: { principale: 'fr', autres: [] } } as never }),
    opposition: uneListe(opposees), cleDesLiens: CLE, agent: 'prospecter',
  });

  it('ctx.courriel.envoyer ne touche pas une adresse qui a dit stop (avant le 29/11 : envoyé)', async () => {
    const corps: Record<string, unknown>[] = [];
    const c = nouveauxCompteurs();
    const r = await executer('courriel', { a: 'stop@exemple.fr', sujet: 'Relance', texte: 'Bonjour' }, briques(['stop@exemple.fr'], [], corps), c);
    expect(r).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/^courriel: .*asked to receive no more/) });
    expect(corps).toEqual([]);
    expect(await executer('courriel', { a: 'stop@exemple.fr', sujet: 'Facture', texte: 'Ci-joint', service: true }, briques(['stop@exemple.fr'], [], corps), c)).toMatchObject({ lu: true });
    expect(corps).toHaveLength(1);
  });
  it('ctx.courriel.preparer relit le message ; un essai ne range rien', async () => {
    expect(lireLaPreparation('courriel', { a: ['a@b.fr', 'c@d.fr'], sujet: 's', texte: 't' })).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/one recipient/) });
    expect(lireLaPreparation('courriel', { a: 'A@B.fr', sujet: 's', texte: 't', apres: { table: 'prospects', id: 'x', valeurs: {} } })).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/apres/) });
    expect(lireLaPreparation('courriel', { a: 'A@B.fr', sujet: 's', texte: 't', apres: { table: 'prospects', id: PROJET, valeurs: { etape: 'contacte' } } }))
      .toEqual({ lu: true, valeur: { canal: 'courriel', a: 'a@b.fr', sujet: 's', texte: 't', apres: { table: 'prospects', id: PROJET, valeurs: { etape: 'contacte' } } } });
    expect(lireLaPreparation('sms', { a: '+33612345678', texte: 'Bonjour' })).toMatchObject({ lu: true, valeur: { canal: 'sms', sujet: null } });
    const essai = nouveauxCompteurs(true);
    const b: Briques = { ...briques([], [], []), preparer: async () => { throw new Error('jamais en essai'); } };
    expect(await executer('preparer_courriel', { a: 'a@b.fr', sujet: 's', texte: 't' }, b, essai)).toEqual({ lu: true, valeur: { a_valider: true, id: null, simule: true } });
    expect(essai.journal).toEqual(['courriel prepared for a@b.fr : not stored (try)']);
    const vrai = nouveauxCompteurs();
    const ranges: unknown[] = [];
    const b2: Briques = { ...briques([], [], []), preparer: async (p) => { ranges.push(p); return { lu: true, valeur: 'v1' }; } };
    expect(await executer('preparer_courriel', { a: 'a@b.fr', sujet: 's', texte: 't' }, b2, vrai)).toEqual({ lu: true, valeur: { a_valider: true, id: 'v1' } });
    expect(ranges).toHaveLength(1);
  });
});
