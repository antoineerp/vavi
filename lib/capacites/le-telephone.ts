/**
 * RECEVOIR UN APPEL (Antoine, 29/11 : « enchaîne ») — le numéro Twilio du PROPRIÉTAIRE (`TWILIO_NUMERO`, ses clés) répond :
 * vavi décroche, dit l'accueil que l'agent au réveil `appel` déclare, écoute le message et le transcrit (la reconnaissance
 * vocale de Twilio, dans la langue déclarée), puis met l'agent en course avec le numéro et le texte. Chaque requête de
 * Twilio est signée (HMAC-SHA1 de son jeton) : une requête non signée, ou d'un autre compte, n'atteint rien.
 * CE QU'IL REMPLACE (interdit 9) : la fonction `telephone` et le déclencheur `appel` des automatisations se déclaraient,
 * mais aucune route ne répondait (`FONCTIONS_PAS_ENCORE_SERVIES`) et aucun moteur n'exécutait les automatisations.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Issue, Operateur } from './le-sms';

export const MESSAGE_AU_PLUS = 2000;
/** Les appels reçus mis en course, par jour et par app : au-delà, vavi décroche encore mais ne réveille plus l'agent. */
export const APPELS_RECUS_PAR_JOUR = 200;

export const lAdresseDeLEntrant = (plateforme: string, projet: string): string => `${plateforme}/api/telephone/${projet}/entrant`;
export const lAdresseDuMessage = (plateforme: string, projet: string): string => `${plateforme}/api/telephone/${projet}/message`;

/** PUR — la signature de Twilio : HMAC-SHA1 (jeton du compte) de l'adresse appelée suivie des paramètres triés, nom puis valeur, en base64. */
export function laSignatureTwilio(jeton: string, adresse: string, params: Readonly<Record<string, string>>): string {
  const texte = adresse + Object.keys(params).sort().map((k) => k + params[k]).join('');
  return createHmac('sha1', jeton).update(Buffer.from(texte, 'utf-8')).digest('base64');
}

export function signatureValide(jeton: string, adresse: string, params: Readonly<Record<string, string>>, recue: string | null): boolean {
  if (!recue) return false;
  const a = Buffer.from(laSignatureTwilio(jeton, adresse, params));
  const b = Buffer.from(recue);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Ce que l'agent déclare pour décrocher (app.json `reveil` de type `appel`). */
export interface Accueil { readonly accueil: string; readonly conclusion?: string; readonly langue?: string }

const enXml = (t: string): string => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const laLangue = (a: Accueil): string => enXml(a.langue ?? 'fr-FR');

/**
 * 14/12 (annuaire des connecteurs de Claude) — la voix qui décroche est une machine : chaque appel s'ouvre en le disant,
 * avant l'accueil déclaré, dans la langue de l'accueil (l'anglais pour une langue non connue). Aucun accueil ne l'ôte.
 */
const ANNONCE: Readonly<Record<string, string>> = {
  fr: 'Vous parlez à un assistant automatique, une intelligence artificielle.',
  en: 'You are speaking with an automated assistant, an artificial intelligence.',
  es: 'Está hablando con un asistente automático, una inteligencia artificial.',
  it: 'Sta parlando con un assistente automatico, un’intelligenza artificiale.',
  pt: 'Está a falar com um assistente automático, uma inteligência artificial.',
  de: 'Sie sprechen mit einem automatischen Assistenten, einer künstlichen Intelligenz.',
};
export const lAnnonceDeLIA = (langue: string | undefined): string => ANNONCE[(langue ?? 'fr').slice(0, 2).toLowerCase()] ?? ANNONCE.en!;

/** PUR — décrocher : dire que c'est une IA, puis l'accueil, écouter (la parole transcrite), puis rendre le message, même vide (un appel sans mot reste un appel). */
export const leTwimlDAccueil = (a: Accueil, action: string): string =>
  `<?xml version="1.0" encoding="UTF-8"?><Response><Gather input="speech" language="${laLangue(a)}" speechTimeout="auto" actionOnEmptyResult="true" action="${enXml(action)}" method="POST">`
  + `<Say language="${laLangue(a)}">${enXml(`${lAnnonceDeLIA(a.langue)} ${a.accueil}`)}</Say></Gather></Response>`;

/** PUR — après le message : la conclusion déclarée, puis raccrocher. */
export const leTwimlDeFin = (a: Accueil | null): string =>
  `<?xml version="1.0" encoding="UTF-8"?><Response>${a?.conclusion ? `<Say language="${laLangue(a)}">${enXml(a.conclusion)}</Say>` : ''}<Hangup/></Response>`;

/** PUR — un appel qu'on ne prend pas (aucun agent n'y répond, un compte qui ne va pas) : la ligne sonne occupée. */
export const leTwimlDeRefus = (): string => '<?xml version="1.0" encoding="UTF-8"?><Response><Reject reason="busy"/></Response>';

export interface MessageRecu { readonly numero: string; readonly transcription: string; readonly confiance: number | null; readonly appel: string }

/** PUR — le message que Twilio rend : qui appelle (un numéro masqué reste dit tel quel), le texte transcrit, sa confiance. */
export function lireLeMessage(p: Readonly<Record<string, string>>): Issue<MessageRecu> {
  const appel = (p.CallSid ?? '').trim();
  if (!/^CA[0-9a-f]{32}$/i.test(appel)) return { lu: false, pourquoi: 'no CallSid' };
  const numero = (p.From ?? '').trim().slice(0, 40) || 'inconnu';
  const transcription = (p.SpeechResult ?? '').trim().slice(0, MESSAGE_AU_PLUS);
  const c = Number(p.Confidence);
  return { lu: true, valeur: { numero, transcription, confiance: p.Confidence !== undefined && Number.isFinite(c) ? Math.min(Math.max(c, 0), 1) : null, appel } };
}

export type AppelHttp = (url: string, init: { method: 'GET' | 'POST'; headers: Record<string, string>; body?: string }) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

/**
 * Branche le numéro du propriétaire sur vavi : son adresse « un appel arrive » devient l'entrant de l'app (Twilio,
 * IncomingPhoneNumbers). Rend `deja` s'il l'était, ou le refus de Twilio dit tel quel.
 */
export async function brancherLeNumero(appel: AppelHttp, o: Operateur, entrant: string): Promise<Issue<'branche' | 'deja'>> {
  const auth = { Authorization: `Basic ${Buffer.from(`${o.sid}:${o.jeton}`).toString('base64')}` };
  const racine = `https://api.twilio.com/2010-04-01/Accounts/${o.sid}/IncomingPhoneNumbers`;
  try {
    const l = await appel(`${racine}.json?PhoneNumber=${encodeURIComponent(o.de)}`, { method: 'GET', headers: auth });
    const t = await l.text().catch(() => '');
    if (!l.ok) return { lu: false, pourquoi: `twilio ${l.status} : ${t.slice(0, 200)}` };
    const n = (JSON.parse(t) as { incoming_phone_numbers?: { sid?: string; voice_url?: string | null }[] }).incoming_phone_numbers?.[0];
    if (!n?.sid) return { lu: false, pourquoi: `${o.de} is not a number of this Twilio account (TWILIO_NUMERO): buy it or choose one in the Twilio console, Phone Numbers` };
    if (n.voice_url === entrant) return { lu: true, valeur: 'deja' };
    const m = await appel(`${racine}/${n.sid}.json`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ VoiceUrl: entrant, VoiceMethod: 'POST' }).toString() });
    if (!m.ok) return { lu: false, pourquoi: `twilio ${m.status} : ${(await m.text().catch(() => '')).slice(0, 200)}` };
    return { lu: true, valeur: 'branche' };
  } catch (x) {
    return { lu: false, pourquoi: `twilio injoignable (${String((x as Error)?.message ?? x).slice(0, 120)})` };
  }
}
