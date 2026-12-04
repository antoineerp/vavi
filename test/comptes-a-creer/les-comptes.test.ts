/**
 * Les comptes qu'une app demande ailleurs (Antoine, 04/12) : lus de ce qu'elle déclare et de ce que son code appelle, leur
 * état d'après les secrets posés ; les champs collés relus avant d'écrire ; la clé ESSAYÉE en lecture seule.
 */
import { describe, expect, it } from 'vitest';
import { lesComptesDeLApp, combienAFaire } from '@/lib/comptes-a-creer/les-besoins';
import { IA, TELEPHONE, COURRIEL, lireLesChamps } from '@/lib/comptes-a-creer/les-services';
import { essayerLesCles, type Lecture } from '@/lib/comptes-a-creer/la-verification';
import { NOTES, lu } from '../donnees/une-app';

type M = Parameters<typeof lesComptesDeLApp>[0]['manifeste'];
const app = (ajout: Record<string, unknown>): M => ({ ...lu(NOTES), ...ajout }) as unknown as M;
const AGENT = `export default async function (ctx) {
  const t = await ctx.ia.texte('Résume');
  await ctx.sms.envoyer({ a: '+33600000000', texte: t });
  await ctx.connecteur.appeler('gmail', { chemin: '/users/me/messages' });
  await ctx.connecteur.appeler("n8n", { chemin: '/relance' });
}`;
const comptes = (m: M, fichiers: Record<string, string> = {}, secrets: string[] = [], stripeRelie: boolean | null = null) =>
  lesComptesDeLApp({ manifeste: m, fichiers: new Map(Object.entries(fichiers)), secrets: new Set(secrets), stripeRelie, langue: 'fr' });

describe('les comptes qu’une app demande', () => {
  it('une app qui n’appelle rien n’a aucun compte à créer', () => {
    expect(comptes(app({}))).toEqual([]);
  });

  it('lit les fonctions déclarées ET ce que le code d’un agent appelle, avec qui s’en sert', () => {
    const m = app({ fonctions: { ...lu(NOTES).fonctions, courriel: true }, agents: [{ nom: 'veille', libelle: 'Veille du matin', dit: 'Lit les messages et prévient.', reveil: { type: 'horaire' } }] });
    const cs = comptes(m, { 'src/agents/veille.ts': AGENT, 'src/pages/Accueil.tsx': 'capacites.connecteur.appeler(\'n8n\', {})' });
    expect(cs.map((c) => [c.id, c.etat])).toEqual([['courriel', 'a_creer'], ['ia', 'a_creer'], ['twilio', 'a_creer'], ['connecteur:n8n', 'a_creer'], ['oauth:google', 'a_creer']]);
    expect(cs.find((c) => c.id === 'courriel')).toMatchObject({ nom: 'Brevo', fournisseur: 'brevo', pour: ['la fonction « courriel »'] });
    expect(cs.find((c) => c.id === 'twilio')!.pour).toEqual(['l’agent « Veille du matin »']);
    expect(cs.find((c) => c.id === 'connecteur:n8n')).toMatchObject({ ecran: 'connecteurs', pour: ['l’agent « Veille du matin »', 'une page de l’app'], manquent: ['CONNECTEUR_N8N'] });
    expect(cs.find((c) => c.id === 'oauth:google')).toMatchObject({ manquent: ['OAUTH_GOOGLE'], pour: ['l’agent « Veille du matin » (Gmail)'] });
    expect(combienAFaire(cs)).toBe(5);
  });

  it('l’état suit les secrets posés : le fournisseur de courriel posé gagne, une partie posée est « à finir »', () => {
    const m = app({ fonctions: { ...lu(NOTES).fonctions, courriel: true, sms: true } });
    const cs = comptes(m, {}, ['RESEND_API_KEY', 'COURRIEL_EXPEDITEUR', 'TWILIO_ACCOUNT_SID']);
    expect(cs.find((c) => c.id === 'courriel')).toMatchObject({ nom: 'Resend', etat: 'pret', manquent: [] });
    expect(cs.find((c) => c.id === 'twilio')).toMatchObject({ etat: 'incomplet', manquent: ['TWILIO_AUTH_TOKEN', 'TWILIO_NUMERO'] });
  });

  it('une app qui vend : Stripe ouvert par vavi, prêt une fois relié', () => {
    const m = app({ fonctions: { ...lu(NOTES).fonctions, panier: true } });
    expect(comptes(m)[0]).toMatchObject({ id: 'stripe', etat: 'par_vavi', ecran: 'paiements' });
    expect(comptes(m, {}, [], true)[0]).toMatchObject({ id: 'stripe', etat: 'pret' });
  });
});

describe('les clés collées, relues avant d’écrire', () => {
  it('une forme fausse refuse tout, nommée ; un champ vide garde la valeur posée', () => {
    const brut = (v: Record<string, string>) => (n: string) => v[n] ?? '';
    expect(lireLesChamps(IA, brut({ ANTHROPIC_API_KEY: 'pk_live_123' }), new Set(), 'fr')).toEqual({ ok: false, raison: 'Clé API Anthropic : attendu une clé sk-ant-…' });
    expect(lireLesChamps(TELEPHONE, brut({ TWILIO_NUMERO: ' +33612345678 ' }), new Set(['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN']), 'fr'))
      .toEqual({ ok: true, valeurs: [{ secret: 'TWILIO_NUMERO', valeur: '+33612345678' }] });
    expect(lireLesChamps(COURRIEL.brevo, brut({}), new Set(), 'fr')).toMatchObject({ ok: false });
  });
});

/** Un service joué : chaque adresse lue rend ce que la table dit ; une adresse absente lève (le service muet). */
const joue = (rep: Record<string, [number, unknown]>, vus: string[] = []): Lecture => async (url, init) => {
  vus.push(`${init.method} ${url}`);
  const r = Object.entries(rep).find(([k]) => url.startsWith(k));
  if (!r) throw new Error('injoignable');
  return { ok: r[1][0] < 300, status: r[1][0], text: async () => JSON.stringify(r[1][1]) };
};
const valeurs = (v: Record<string, string>) => (n: string) => v[n] ?? null;

describe('essayer une clé dès qu’elle est collée, en lecture seule', () => {
  it('Anthropic : acceptée, refusée, ou muet (jamais « valide » faute de réponse) ; seulement des GET', async () => {
    const vus: string[] = [];
    expect((await essayerLesCles('ia', valeurs({ ANTHROPIC_API_KEY: 'sk-ant-x' }), joue({ 'https://api.anthropic.com/v1/models': [200, { data: [] }] }, vus), 'fr')).etat).toBe('valide');
    expect((await essayerLesCles('ia', valeurs({}), joue({ 'https://api.anthropic.com/': [401, {}] }), 'fr')).etat).toBe('refusee');
    expect((await essayerLesCles('ia', valeurs({}), joue({}), 'fr')).etat).toBe('injoignable');
    expect(vus.every((v) => v.startsWith('GET '))).toBe(true);
  });

  it('Resend : le domaine de l’adresse d’envoi vérifié, ou le pas qui reste ; une clé limitée à l’envoi est dite', async () => {
    const v = valeurs({ RESEND_API_KEY: 're_x', COURRIEL_EXPEDITEUR: 'Contact@Atelier.fr' });
    expect((await essayerLesCles('resend', v, joue({ 'https://api.resend.com/domains': [200, { data: [{ name: 'atelier.fr', status: 'verified' }] }] }), 'fr')).etat).toBe('valide');
    const non = await essayerLesCles('resend', v, joue({ 'https://api.resend.com/domains': [200, { data: [{ name: 'atelier.fr', status: 'pending' }] }] }), 'fr');
    expect(non).toMatchObject({ etat: 'a_finir' });
    expect(non.dit).toContain('contact@atelier.fr n’y est pas vérifiée');
    expect((await essayerLesCles('resend', v, joue({ 'https://api.resend.com/domains': [401, { name: 'restricted_api_key' }] }), 'fr')).etat).toBe('a_finir');
    expect((await essayerLesCles('resend', v, joue({ 'https://api.resend.com/domains': [401, { name: 'validation_error' }] }), 'fr')).etat).toBe('refusee');
  });

  it('Brevo : une adresse active, ou un domaine authentifié', async () => {
    const v = valeurs({ BREVO_API_KEY: 'xkeysib-x', COURRIEL_EXPEDITEUR: 'bonjour@atelier.fr' });
    expect((await essayerLesCles('brevo', v, joue({ 'https://api.brevo.com/v3/senders/domains': [200, { domains: [] }], 'https://api.brevo.com/v3/senders': [200, { senders: [{ email: 'bonjour@atelier.fr', active: true }] }] }), 'fr')).etat).toBe('valide');
    expect((await essayerLesCles('brevo', v, joue({ 'https://api.brevo.com/v3/senders/domains': [200, { domains: [{ domain_name: 'atelier.fr', authenticated: true }] }], 'https://api.brevo.com/v3/senders': [200, { senders: [] }] }), 'fr')).etat).toBe('valide');
    expect((await essayerLesCles('brevo', v, joue({ 'https://api.brevo.com/v3/senders/domains': [200, { domains: [] }], 'https://api.brevo.com/v3/senders': [200, { senders: [] }] }), 'fr')).etat).toBe('a_finir');
  });

  it('Twilio : le numéro doit être au compte ; un compte d’essai est dit', async () => {
    const v = valeurs({ TWILIO_ACCOUNT_SID: `AC${'a'.repeat(32)}`, TWILIO_AUTH_TOKEN: 'b'.repeat(32), TWILIO_NUMERO: '+33612345678' });
    const compte = (type: string) => [200, { type }] as [number, unknown];
    const base = `https://api.twilio.com/2010-04-01/Accounts/AC${'a'.repeat(32)}`;
    expect((await essayerLesCles('twilio', v, joue({ [`${base}/IncomingPhoneNumbers.json`]: [200, { incoming_phone_numbers: [{}] }], [`${base}.json`]: compte('Full') }), 'fr')).etat).toBe('valide');
    const essai = await essayerLesCles('twilio', v, joue({ [`${base}/IncomingPhoneNumbers.json`]: [200, { incoming_phone_numbers: [{}] }], [`${base}.json`]: compte('Trial') }), 'fr');
    expect(essai.etat).toBe('a_finir');
    expect(essai.dit).toContain('en essai');
    expect((await essayerLesCles('twilio', v, joue({ [`${base}/IncomingPhoneNumbers.json`]: [200, { incoming_phone_numbers: [] }], [`${base}.json`]: compte('Full') }), 'fr')).etat).toBe('a_finir');
    expect((await essayerLesCles('twilio', v, joue({ [`${base}.json`]: [401, {}] }), 'fr')).etat).toBe('refusee');
  });
});
