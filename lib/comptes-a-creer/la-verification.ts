/**
 * ESSAYER UNE CLÉ DÈS QU'ELLE EST COLLÉE — un appel EN LECTURE SEULE au service, avec la clé du propriétaire : rien
 * n'est envoyé, rien n'est acheté, rien n'est écrit chez lui. Le service répond, et vavi dit ce qu'il a répondu :
 *   - `valide` : la clé est acceptée et ce que l'app utilisera est prêt (l'adresse d'envoi vérifiée, le numéro à lui) ;
 *   - `a_finir` : la clé est acceptée, mais il reste un pas chez le service, nommé (domaine non vérifié, numéro absent) ;
 *   - `refusee` : le service refuse la clé (fausse, révoquée, d'un autre compte) ;
 *   - `injoignable` : le service n'a pas répondu : rien n'est dit de la clé (jamais « valide » faute de mieux).
 * Remplace le silence d'avant (Antoine, 04/12) : une clé fausse ne se découvrait qu'au premier courriel qui ne partait pas.
 * Les adresses et les réponses sont celles des API publiques documentées de chaque service.
 */
import { COURRIEL, IA, TELEPHONE, type Langue } from './les-services';
import { EXPEDITEUR } from '@/lib/capacites/le-courriel';

export type EtatDeLaCle = 'valide' | 'a_finir' | 'refusee' | 'injoignable';
export interface Verdict { readonly etat: EtatDeLaCle; readonly dit: string }
export type Lecture = (url: string, init: { method: 'GET'; headers: Record<string, string> }) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

const T = {
  fr: {
    injoignable: (s: string) => `${s} n’a pas répondu : rien n’est dit de la clé, réessayez dans un moment.`,
    refusee: (s: string) => `${s} refuse cette clé : elle est fausse, révoquée ou d’un autre compte. Copiez-la de nouveau depuis la page des clés.`,
    valide: (s: string) => `${s} accepte la clé : c’est prêt.`,
    expediteur: (s: string, a: string) => `${s} accepte la clé et l’adresse ${a} est vérifiée : c’est prêt.`,
    expediteurNon: (s: string, a: string) => `${s} accepte la clé, mais l’adresse ${a} n’y est pas vérifiée : validez-la, ou son domaine, chez ${s}, sinon aucun courriel ne partira.`,
    sansAdresse: 'Il manque l’adresse d’envoi.',
    resendLimitee: (a: string) => `Resend accepte la clé (limitée à l’envoi) : vavi ne peut pas lire vos domaines avec elle. Vérifiez chez Resend que le domaine de ${a} est « Verified », ou collez une clé « Full access ».`,
    sendgridLimitee: (a: string) => `SendGrid accepte la clé, mais elle ne permet pas à vavi de lire vos expéditeurs : vérifiez chez SendGrid que ${a} (ou son domaine) est authentifié.`,
    numero: (n: string) => `Twilio accepte la clé et le numéro ${n} est bien à votre compte : c’est prêt.`,
    numeroNon: (n: string) => `Twilio accepte la clé, mais le numéro ${n} n’est pas dans ce compte : copiez le numéro acheté dans Phone Numbers → Active numbers.`,
    essai: 'Le compte Twilio est encore en essai : il n’écrit qu’aux numéros que vous avez vérifiés. Passez-le en payant (Upgrade) avant d’ouvrir l’app.',
  },
  en: {
    injoignable: (s: string) => `${s} did not answer: nothing is said about the key, try again in a moment.`,
    refusee: (s: string) => `${s} refuses this key: it is wrong, revoked or from another account. Copy it again from the keys page.`,
    valide: (s: string) => `${s} accepts the key: it is ready.`,
    expediteur: (s: string, a: string) => `${s} accepts the key and the address ${a} is verified: it is ready.`,
    expediteurNon: (s: string, a: string) => `${s} accepts the key, but the address ${a} is not verified there: validate it, or its domain, with ${s}, or no e-mail will leave.`,
    sansAdresse: 'The sender address is missing.',
    resendLimitee: (a: string) => `Resend accepts the key (sending only): vavi cannot read your domains with it. Check at Resend that the domain of ${a} is “Verified”, or paste a “Full access” key.`,
    sendgridLimitee: (a: string) => `SendGrid accepts the key, but it does not let vavi read your senders: check at SendGrid that ${a} (or its domain) is authenticated.`,
    numero: (n: string) => `Twilio accepts the key and the number ${n} belongs to your account: it is ready.`,
    numeroNon: (n: string) => `Twilio accepts the key, but the number ${n} is not in this account: copy the number you bought from Phone Numbers → Active numbers.`,
    essai: 'The Twilio account is still on trial: it only writes to numbers you verified. Upgrade it before opening the app.',
  },
} as const;

const json = (texte: string): unknown => { try { return JSON.parse(texte); } catch { return null; } };
const basique = (a: string, b: string) => `Basic ${Buffer.from(`${a}:${b}`).toString('base64')}`;
const domaineDe = (adresse: string) => adresse.split('@')[1]?.toLowerCase() ?? '';

/** Une lecture, sans jamais lever : `null` si le service n'a pas répondu. */
async function lire(l: Lecture, url: string, headers: Record<string, string>): Promise<{ status: number; corps: unknown } | null> {
  try {
    const r = await l(url, { method: 'GET', headers: { accept: 'application/json', ...headers } });
    return { status: r.status, corps: json(await r.text().catch(() => '')) };
  } catch { return null; }
}

/**
 * Essaie les clés d'un service. `valeur(nom)` : le secret posé, ouvert (jamais rendu, jamais écrit au journal).
 * `service` : `ia`, `twilio` ou un fournisseur de courriel (`brevo`, `mailjet`, `resend`, `sendgrid`).
 */
export async function essayerLesCles(service: string, valeur: (nom: string) => string | null, l: Lecture, langue: Langue): Promise<Verdict> {
  const t = T[langue];
  const refus = (s: string): Verdict => ({ etat: 'refusee', dit: t.refusee(s) });
  const muet = (s: string): Verdict => ({ etat: 'injoignable', dit: t.injoignable(s) });

  if (service === IA.id) {
    const r = await lire(l, 'https://api.anthropic.com/v1/models?limit=1', { 'x-api-key': valeur(IA.champs[0]!.secret) ?? '', 'anthropic-version': '2023-06-01' });
    if (!r || r.status >= 500 || r.status === 429) return muet('Anthropic');
    return r.status === 200 ? { etat: 'valide', dit: t.valide('Anthropic') } : refus('Anthropic');
  }

  if (service === TELEPHONE.id) {
    const [sid, jeton, numero] = TELEPHONE.champs.map((c) => valeur(c.secret) ?? '');
    const auth = { authorization: basique(sid!, jeton!) };
    const compte = await lire(l, `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid!)}.json`, auth);
    if (!compte || compte.status >= 500 || compte.status === 429) return muet('Twilio');
    if (compte.status !== 200) return refus('Twilio');
    const essai = (compte.corps as { type?: unknown } | null)?.type === 'Trial';
    if (!numero) return { etat: 'a_finir', dit: `${t.valide('Twilio')}${essai ? ` ${t.essai}` : ''}` };
    const n = await lire(l, `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid!)}/IncomingPhoneNumbers.json?PhoneNumber=${encodeURIComponent(numero)}`, auth);
    if (!n || n.status !== 200) return muet('Twilio');
    const liste = (n.corps as { incoming_phone_numbers?: unknown[] } | null)?.incoming_phone_numbers ?? [];
    if (liste.length === 0) return { etat: 'a_finir', dit: t.numeroNon(numero) };
    return essai ? { etat: 'a_finir', dit: `${t.numero(numero)} ${t.essai}` } : { etat: 'valide', dit: t.numero(numero) };
  }

  const fournisseur = (COURRIEL as Record<string, (typeof COURRIEL)[keyof typeof COURRIEL]>)[service];
  if (!fournisseur) return { etat: 'injoignable', dit: t.injoignable(service) };
  const nom = fournisseur.nom;
  const cle = valeur(fournisseur.champs[0]!.secret) ?? '';
  const adresse = (valeur(EXPEDITEUR) ?? '').trim().toLowerCase();
  const verdictDeLAdresse = (verifiee: boolean): Verdict => (!adresse ? { etat: 'a_finir', dit: `${t.valide(nom)} ${t.sansAdresse}` }
    : verifiee ? { etat: 'valide', dit: t.expediteur(nom, adresse) } : { etat: 'a_finir', dit: t.expediteurNon(nom, adresse) });

  if (service === 'brevo') {
    const r = await lire(l, 'https://api.brevo.com/v3/senders', { 'api-key': cle });
    if (!r || r.status >= 500 || r.status === 429) return muet(nom);
    if (r.status !== 200) return refus(nom);
    const senders = (r.corps as { senders?: { email?: unknown; active?: unknown }[] } | null)?.senders ?? [];
    // Un domaine authentifié chez Brevo rend actives ses adresses : l'expéditeur nommé, ou une adresse active du même domaine.
    const domaines = await lire(l, 'https://api.brevo.com/v3/senders/domains', { 'api-key': cle });
    const authentifies = ((domaines?.corps as { domains?: { domain_name?: unknown; name?: unknown; authenticated?: unknown }[] } | null)?.domains ?? [])
      .filter((d) => d.authenticated === true).map((d) => String(d.domain_name ?? d.name ?? '').toLowerCase());
    return verdictDeLAdresse(senders.some((s) => String(s.email ?? '').toLowerCase() === adresse && s.active === true) || authentifies.includes(domaineDe(adresse)));
  }

  if (service === 'mailjet') {
    const secret = valeur(fournisseur.champs[1]!.secret) ?? '';
    const r = await lire(l, 'https://api.mailjet.com/v3/REST/sender?Limit=1000', { authorization: basique(cle, secret) });
    if (!r || r.status >= 500 || r.status === 429) return muet(nom);
    if (r.status !== 200) return refus(nom);
    const data = (r.corps as { Data?: { Email?: unknown; Status?: unknown }[] } | null)?.Data ?? [];
    const actives = data.filter((s) => s.Status === 'Active').map((s) => String(s.Email ?? '').toLowerCase());
    return verdictDeLAdresse(actives.includes(adresse) || actives.includes(`*@${domaineDe(adresse)}`));
  }

  if (service === 'resend') {
    const r = await lire(l, 'https://api.resend.com/domains', { authorization: `Bearer ${cle}` });
    if (!r || r.status >= 500 || r.status === 429) return muet(nom);
    // Une clé « Sending access » est valide mais ne lit pas les domaines : Resend le dit par son nom d'erreur.
    if (r.status === 401 && (r.corps as { name?: unknown } | null)?.name === 'restricted_api_key') return { etat: 'a_finir', dit: T[langue].resendLimitee(adresse || '…') };
    if (r.status !== 200) return refus(nom);
    const data = (r.corps as { data?: { name?: unknown; status?: unknown }[] } | null)?.data ?? [];
    return verdictDeLAdresse(data.some((d) => String(d.name ?? '').toLowerCase() === domaineDe(adresse) && d.status === 'verified'));
  }

  // SendGrid : la clé d'abord (ses droits), puis les expéditeurs vérifiés et les domaines authentifiés, si elle peut les lire.
  const s = await lire(l, 'https://api.sendgrid.com/v3/scopes', { authorization: `Bearer ${cle}` });
  if (!s || s.status >= 500 || s.status === 429) return muet(nom);
  if (s.status !== 200) return refus(nom);
  const [expediteurs, domaines] = await Promise.all([
    lire(l, 'https://api.sendgrid.com/v3/verified_senders', { authorization: `Bearer ${cle}` }),
    lire(l, 'https://api.sendgrid.com/v3/whitelabel/domains', { authorization: `Bearer ${cle}` }),
  ]);
  if (expediteurs?.status !== 200 && domaines?.status !== 200) return { etat: 'a_finir', dit: T[langue].sendgridLimitee(adresse || '…') };
  const verifies = ((expediteurs?.corps as { results?: { from_email?: unknown; verified?: unknown }[] } | null)?.results ?? [])
    .filter((x) => x.verified === true).map((x) => String(x.from_email ?? '').toLowerCase());
  const valides = (Array.isArray(domaines?.corps) ? domaines!.corps as { domain?: unknown; valid?: unknown }[] : [])
    .filter((d) => d.valid === true).map((d) => String(d.domain ?? '').toLowerCase());
  return verdictDeLAdresse(verifies.includes(adresse) || valides.includes(domaineDe(adresse)));
}
