/**
 * RECEVOIR UN APPEL (Antoine, 29/11 : « enchaîne ») — le numéro Twilio du propriétaire répond : un agent au réveil `appel`
 * déclare l'accueil ; vavi décroche, transcrit, réveille l'agent avec le numéro et le texte ; le numéro se branche seul.
 * Rougit sur le code d'avant : le réveil `appel` n'existait pas (app.json refusé), aucune route ne répondait, rien ne
 * branchait le numéro, et `telephone` était une fonction « pas encore servie ».
 */
import { spawn } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { lireCeQueClaudeEnvoie } from '@/lib/backend/app/manifeste';
import { brancherLeNumero, laSignatureTwilio, leTwimlDAccueil, leTwimlDeFin, lireLeMessage, signatureValide, type AppelHttp } from '@/lib/capacites/le-telephone';
import { lancerUnAgent, type Lanceur } from '@/lib/agents/le-moteur';
import type { Briques } from '@/lib/agents/le-protocole';
import { FONCTIONS_PAS_ENCORE_SERVIES } from '@/squelette/les-types-des-tables';
import { DIRECTION } from '../aides/un-manifeste';

const SID = `AC${'b'.repeat(32)}`;
const OPERATEUR = { sid: SID, jeton: 'jeton-secret', de: '+33100000000' };
const URL_DU_MESSAGE = 'https://www.vavi.dev/api/telephone/ba1411bd-669f-43ef-9b21-435588d9396f/message';
const PARAMS = { CallSid: `CA${'a'.repeat(32)}`, From: '+33612345678', To: '+33100000000', AccountSid: SID, SpeechResult: 'Bonjour, rappelez-moi demain.', Confidence: '0.92' };

describe('le téléphone qui répond', () => {
  it('la signature de Twilio : la même que celle de sa bibliothèque officielle ; une autre, ou aucune, est refusée', () => {
    // Valeur rendue par `twilio.getExpectedTwilioSignature('jeton-secret', URL_DU_MESSAGE, PARAMS)` (paquet npm twilio 5).
    expect(laSignatureTwilio('jeton-secret', URL_DU_MESSAGE, PARAMS)).toBe('M8wROntLiBaB8HOKgRPNIWjiYD4=');
    expect(signatureValide('jeton-secret', URL_DU_MESSAGE, PARAMS, 'M8wROntLiBaB8HOKgRPNIWjiYD4=')).toBe(true);
    expect(signatureValide('autre-jeton', URL_DU_MESSAGE, PARAMS, 'M8wROntLiBaB8HOKgRPNIWjiYD4=')).toBe(false);
    expect(signatureValide('jeton-secret', URL_DU_MESSAGE, { ...PARAMS, From: '+33699999999' }, 'M8wROntLiBaB8HOKgRPNIWjiYD4=')).toBe(false);
    expect(signatureValide('jeton-secret', URL_DU_MESSAGE, PARAMS, null)).toBe(false);
  });

  it('décroche : l’accueil, échappé, puis l’écoute transcrite dans la langue déclarée ; après le message, la conclusion ou rien', () => {
    const a = leTwimlDAccueil({ accueil: 'Bonjour, vous êtes chez Dupont & fils : laissez un message.', langue: 'fr-FR' }, URL_DU_MESSAGE);
    expect(a).toContain('<Gather input="speech" language="fr-FR" speechTimeout="auto" actionOnEmptyResult="true" action="https://www.vavi.dev/api/telephone/');
    expect(a).toContain('<Say language="fr-FR">Vous parlez à un assistant automatique, une intelligence artificielle. Bonjour, vous êtes chez Dupont &#38; fils : laissez un message.</Say>');
    expect(leTwimlDeFin({ accueil: 'x', conclusion: 'Merci, à bientôt.', langue: 'en-GB' })).toContain('<Say language="en-GB">Merci, à bientôt.</Say><Hangup/>');
    expect(leTwimlDeFin(null)).toMatch(/<Response><Hangup\/><\/Response>$/);
  });

  it('INCIDENT 14/12 — chaque appel s’ouvre en disant que c’est une IA, dans la langue de l’accueil, l’anglais sinon', () => {
    expect(leTwimlDAccueil({ accueil: 'Hello.', langue: 'en-GB' }, URL_DU_MESSAGE)).toContain('<Say language="en-GB">You are speaking with an automated assistant, an artificial intelligence. Hello.</Say>');
    expect(leTwimlDAccueil({ accueil: 'Hej.', langue: 'sv-SE' }, URL_DU_MESSAGE)).toContain('>You are speaking with an automated assistant, an artificial intelligence. Hej.<');
    expect(leTwimlDAccueil({ accueil: 'Allô.' }, URL_DU_MESSAGE)).toContain('>Vous parlez à un assistant automatique, une intelligence artificielle. Allô.<');
  });

  it('le message relu : qui appelle, le texte, sa confiance ; un appel sans mot reste un appel', () => {
    expect(lireLeMessage(PARAMS)).toEqual({ lu: true, valeur: { numero: '+33612345678', transcription: 'Bonjour, rappelez-moi demain.', confiance: 0.92, appel: PARAMS.CallSid } });
    expect(lireLeMessage({ CallSid: PARAMS.CallSid, From: 'anonymous' })).toEqual({ lu: true, valeur: { numero: 'anonymous', transcription: '', confiance: null, appel: PARAMS.CallSid } });
    expect(lireLeMessage({ From: '+33612345678' })).toMatchObject({ lu: false });
  });

  it('branche le numéro du propriétaire sur l’app (VoiceUrl), une fois ; un numéro d’un autre compte est dit', async () => {
    const vus: { url: string; method: string; body?: string }[] = [];
    const twilio = (actuelle: string | null, trouve = true): AppelHttp => async (url, i) => {
      vus.push({ url, method: i.method, body: i.body });
      if (i.method === 'GET') return { ok: true, status: 200, text: async () => JSON.stringify({ incoming_phone_numbers: trouve ? [{ sid: 'PN1', voice_url: actuelle }] : [] }) };
      return { ok: true, status: 200, text: async () => '{}' };
    };
    const entrant = 'https://www.vavi.dev/api/telephone/p/entrant';
    expect(await brancherLeNumero(twilio('https://ailleurs.example/voix'), OPERATEUR, entrant)).toEqual({ lu: true, valeur: 'branche' });
    expect(vus[0]!.url).toBe(`https://api.twilio.com/2010-04-01/Accounts/${SID}/IncomingPhoneNumbers.json?PhoneNumber=%2B33100000000`);
    expect(vus[1]).toMatchObject({ url: `https://api.twilio.com/2010-04-01/Accounts/${SID}/IncomingPhoneNumbers/PN1.json`, method: 'POST' });
    expect(Object.fromEntries(new URLSearchParams(vus[1]!.body))).toEqual({ VoiceUrl: entrant, VoiceMethod: 'POST' });
    vus.length = 0;
    expect(await brancherLeNumero(twilio(entrant), OPERATEUR, entrant)).toEqual({ lu: true, valeur: 'deja' });
    expect(vus).toHaveLength(1);
    expect(await brancherLeNumero(twilio(null, false), OPERATEUR, entrant)).toMatchObject({ lu: false, pourquoi: expect.stringContaining('is not a number of this Twilio account') });
  });

  it('app.json : un agent au réveil `appel` (langue réparée) ; un seul par app ; la fonction telephone est servie', () => {
    const base = { version: 1, nature: 'app', nom: 'Cabinet', description: 'Une app.', langues: { principale: 'fr' }, direction: DIRECTION, organisations: 'une',
      roles: [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }], fonctions: { telephone: true },
      tables: [{ nom: 'message', libelle: 'Messages', appartenance: 'organisation', lecture: ['gerant'], ecriture: ['gerant'], champs: [{ nom: 'texte', libelle: 'Texte', type: 'texte' }] }] };
    const agent = (nom: string, reveil: unknown) => ({ nom, libelle: 'Répondeur', dit: 'Range chaque message laissé au téléphone.', reveil });
    const ok = lireCeQueClaudeEnvoie({ ...base, agents: [agent('repondeur', { type: 'appel', accueil: 'Bonjour, laissez votre message.', langue: 'en_gb' })] });
    if (!ok.ok) throw new Error(ok.erreurs.join(' | '));
    expect(ok.manifeste.agents[0]!.reveil).toEqual({ type: 'appel', accueil: 'Bonjour, laissez votre message.', langue: 'en-GB' });
    const deux = lireCeQueClaudeEnvoie({ ...base, agents: [agent('a', { type: 'appel', accueil: 'Bonjour, laissez votre message.' }), agent('b', { type: 'appel', accueil: 'Bonjour, laissez votre message.' })] });
    expect(deux.ok ? [] : deux.erreurs).toEqual(expect.arrayContaining([expect.stringContaining('un seul agent répond au téléphone')]));
    expect(FONCTIONS_PAS_ENCORE_SERVIES).not.toContain('telephone');
  });

  it('un appel feint (try_agent) donne le message à l’agent sans rien envoyer pour de vrai', async () => {
    const envois: unknown[] = [];
    const b = { courriel: async (e: unknown) => { envois.push(e); return { lu: true, valeur: { envoye: true, id: 'x' } }; } } as unknown as Briques;
    const direct: Lanceur = (dossier, commande) => spawn(process.execPath, [...commande], { cwd: dossier, stdio: ['pipe', 'pipe', 'pipe'] });
    const code = `"use strict";exports.default=async function(ctx){const d=ctx.declencheur;
      const r=await ctx.courriel.envoyer({a:'moi@exemple.fr',sujet:'Message de '+d.numero,texte:d.transcription});return d.type+':'+r.simule;};`;
    const r = await lancerUnAgent({ lanceur: direct, briques: b, code,
      declencheur: { type: 'appel', essai: true, numero: '+33600000000', transcription: 'Rappelez-moi.', confiance: null, recu_le: '2026-11-29T15:00:00Z' } });
    expect(r).toMatchObject({ ok: true, resultat: 'appel:true' });
    expect(envois).toEqual([]);
  }, 20_000);
});

describe('le réveil au téléphone, nommé autrement', () => {
  it('« telephone » ou « phone » se lit `appel`, et `message` son accueil, dit', () => {
    const base = { version: 1, nature: 'app', nom: 'Cabinet', description: 'Une app.', langues: { principale: 'fr' }, direction: DIRECTION, organisations: 'une',
      roles: [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }],
      tables: [{ nom: 'message', libelle: 'Messages', appartenance: 'organisation', lecture: ['gerant'], ecriture: ['gerant'], champs: [{ nom: 'texte', libelle: 'Texte', type: 'texte' }] }] };
    const r = lireCeQueClaudeEnvoie({ ...base, agents: [{ nom: 'repondeur', libelle: 'Répondeur', dit: 'Range chaque message laissé au téléphone.', reveil: { type: 'phone', message: 'Bonjour, laissez votre message.' } }] });
    if (!r.ok) throw new Error(r.erreurs.join(' | '));
    expect(r.manifeste.agents[0]!.reveil).toEqual({ type: 'appel', accueil: 'Bonjour, laissez votre message.' });
  });
});
