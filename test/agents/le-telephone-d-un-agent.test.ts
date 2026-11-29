/**
 * LE TÉLÉPHONE D'UN AGENT (29/11) — `ctx.telephone.appeler` : un appel depuis le numéro Twilio du PROPRIÉTAIRE, qui lit le
 * texte au décroché ; jamais pendant un essai ; le refus dit ce qui manque ; un plafond par jour.
 * Rougit sur le code d'avant : l'opération `appel` n'existait pas (« unknown request appel »).
 */
import { describe, expect, it } from 'vitest';
import { leTwiml, lireLAppel, passerLAppel, type Appel } from '@/lib/capacites/le-sms';
import { executer, nouveauxCompteurs } from '@/lib/agents/le-protocole';
import { lesBriquesReelles } from '@/lib/agents/les-briques';

const SID = `AC${'b'.repeat(32)}`;
const TWILIO = { TWILIO_ACCOUNT_SID: SID, TWILIO_AUTH_TOKEN: 'jeton', TWILIO_NUMERO: '+33100000000' };

const briques = (secrets: Record<string, string>, envoi: Appel, plafond = true) => lesBriquesReelles({
  base: {} as never, schema: 's', compte: 'c', cleIA: null, modele: 'm', plafondIA: async () => ({ lu: true, valeur: true }),
  connecteurs: () => ({}) as never, proprietaire: 'c', comptesQuiOntRelie: async () => ({ lu: true, valeur: [] }), projet: 'p', pieces: {} as never,
  secret: async (n) => ({ lu: true, valeur: secrets[n] ?? null }), plafondDEnvoi: async () => ({ lu: true, valeur: plafond }), envoi: envoi as never,
  opposition: { opposees: async () => ({ lu: true, valeur: new Set<string>() }), ajouter: async () => ({ lu: true, valeur: null }), retirer: async () => ({ lu: true, valeur: null }), lister: async () => ({ lu: true, valeur: [] }) }, cleDesLiens: Buffer.alloc(32, 7),
});

describe('le téléphone d’un agent', () => {
  it('relit l’appel : numéro réparé, langue réparée, texte borné', () => {
    expect(lireLAppel({ to: '+33 6 12-34.56.78', body: 'Votre commande est prête.' })).toEqual({ lu: true, valeur: { a: '+33612345678', texte: 'Votre commande est prête.', langue: 'fr-FR' } });
    expect(lireLAppel({ to: '+447700900123', body: 'Hello', langue: 'en_gb' })).toMatchObject({ lu: true, valeur: { langue: 'en-GB' } });
    expect(lireLAppel({ to: '0612345678', body: 'x' })).toMatchObject({ lu: false, pourquoi: expect.stringContaining('international') });
    expect(lireLAppel({ to: '+33612345678', body: 'x'.repeat(1001) })).toMatchObject({ lu: false, pourquoi: expect.stringContaining('1000') });
    expect(lireLAppel({ to: '+33612345678', body: 'x', langue: 'français' })).toMatchObject({ lu: false });
  });
  it('ce que Twilio lit au décroché, échappé', () => {
    expect(leTwiml({ a: '+33612345678', texte: 'Rendez-vous <demain> & "midi"', langue: 'fr-FR' }))
      .toBe('<Response><Say language="fr-FR">Rendez-vous &#60;demain&#62; &#38; &#34;midi&#34;</Say></Response>');
  });
  it('la requête de Twilio (Calls), depuis le numéro du propriétaire ; un refus rend son message', async () => {
    let vu = { url: '', body: '' };
    const ok: Appel = async (url, i) => { vu = { url, body: i.body }; return { ok: true, status: 201, text: async () => '{"sid":"CA9"}' }; };
    const o = { sid: SID, jeton: 'jeton', de: '+33100000000' };
    expect(await passerLAppel(ok, o, { a: '+33612345678', texte: 'Bonjour', langue: 'fr-FR' })).toEqual({ lu: true, valeur: { sid: 'CA9' } });
    expect(vu.url).toBe(`https://api.twilio.com/2010-04-01/Accounts/${SID}/Calls.json`);
    expect(Object.fromEntries(new URLSearchParams(vu.body))).toEqual({ To: '+33612345678', From: '+33100000000', Twiml: '<Response><Say language="fr-FR">Bonjour</Say></Response>' });
    const non: Appel = async () => ({ ok: false, status: 400, text: async () => 'unverified' });
    expect(await passerLAppel(non, o, { a: '+33612345678', texte: 'x', langue: 'fr-FR' })).toEqual({ lu: false, pourquoi: 'twilio 400 : unverified' });
  });
  it('par le protocole : en essai personne n’est appelé ; en vrai, l’appel part et s’écrit au journal', async () => {
    let appels = 0;
    const twilio: Appel = async () => { appels++; return { ok: true, status: 201, text: async () => '{"sid":"CA1"}' }; };
    const essai = nouveauxCompteurs(true);
    expect(await executer('appel', { a: '+33612345678', texte: 'Bonjour' }, briques(TWILIO, twilio), essai)).toMatchObject({ lu: true, valeur: { simule: true } });
    expect(appels).toBe(0);
    expect(essai.journal).toEqual(['appel → +33612345678 (fr-FR, 7 characters read) : not called (try)']);
    const vrai = nouveauxCompteurs();
    expect(await executer('appel', { a: '+33612345678', texte: 'Bonjour' }, briques(TWILIO, twilio), vrai)).toEqual({ lu: true, valeur: { envoye: true, id: 'CA1' } });
    expect(appels).toBe(1);
    expect(vrai.journal).toEqual(['appel → +33612345678 (fr-FR, 7 characters read) : called']);
  });
  it('sans les clés Twilio du propriétaire, ou au plafond du jour : refusé, dit', async () => {
    const twilio: Appel = async () => { throw new Error('jamais appelé'); };
    expect(await executer('appel', { a: '+33612345678', texte: 'x' }, briques({}, twilio), nouveauxCompteurs())).toMatchObject({ lu: false, pourquoi: expect.stringContaining('TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_NUMERO') });
    expect(await executer('appel', { a: '+33612345678', texte: 'x' }, briques(TWILIO, twilio, false), nouveauxCompteurs())).toMatchObject({ lu: false, pourquoi: expect.stringContaining('daily cap of calls') });
  });
});
