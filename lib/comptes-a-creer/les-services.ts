/**
 * LES SERVICES EXTÉRIEURS QU'UNE APP PEUT DEMANDER — pour chacun, où créer le compte, où trouver la clé, quels noms vavi
 * lit, et ce qu'il faut encore faire chez le service une fois la clé collée. PUR.
 *
 * Antoine, 04/12 : « avec les projets en cours j'ai dû créer plusieurs comptes à différents services ; un agent qui
 * simplifie et automatise au maximum ». Aucun de ces services ne laisse un robot ouvrir un compte (CAPTCHA, conditions à
 * accepter, identité) : vavi ne crée rien à la place de la personne (son choix du 04/12, « Seulement l'écran guidé »). Il
 * dit ce qui manque, ouvre la bonne page et ESSAIE la clé dès qu'elle est collée (`la-verification.ts`).
 *
 * Les noms des secrets sont ceux des capacités (`lib/capacites`), jamais recopiés : une seule source.
 */
import { SECRET_DE_L_IA } from '@/lib/capacites/l-ia';
import { EXPEDITEUR, ORDRE, SECRETS_DU_COURRIEL, type Fournisseur } from '@/lib/capacites/le-courriel';
import { SECRETS_DU_SMS } from '@/lib/capacites/le-sms';

export type Langue = 'fr' | 'en';
type Texte = Readonly<Record<Langue, string>>;

/** Un champ que la personne colle : le nom du secret, ce qu'il est, et sa forme quand elle est connue. */
export interface Champ { readonly secret: string; readonly libelle: Texte; readonly forme?: RegExp; readonly attendu?: Texte; readonly cache: boolean }

export interface Service {
  readonly id: string;
  readonly nom: string;
  readonly inscription: string;
  /** La page du service où la clé se trouve (ou se crée). */
  readonly cle: string;
  /** Les pas, dans l'ordre, chez le service : ce que vavi ne peut pas faire à la place de la personne. */
  readonly pas: Readonly<Record<Langue, readonly string[]>>;
  readonly champs: readonly Champ[];
  /** Ce que coûte le service à l'ouverture, dit tel quel. */
  readonly prix: Texte;
}

const adresse: Champ = { secret: EXPEDITEUR, cache: false, forme: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  libelle: { fr: 'Adresse d’envoi (vérifiée chez le service)', en: 'Sender address (verified with the service)' },
  attendu: { fr: 'une adresse de courriel, contact@votre-domaine.fr', en: 'an e-mail address, contact@your-domain.com' } };

/** Les fournisseurs de courriel, chacun avec ses champs ; l'adresse d'envoi est commune. */
export const COURRIEL: Readonly<Record<Fournisseur, Service>> = {
  brevo: { id: 'brevo', nom: 'Brevo', inscription: 'https://onboarding.brevo.com/account/register', cle: 'https://app.brevo.com/settings/keys/api',
    prix: { fr: 'gratuit jusqu’à 300 courriels par jour', en: 'free up to 300 e-mails a day' },
    pas: {
      fr: ['Créez le compte (entreprise française, interface en français).', 'Paramètres → Expéditeurs, domaines : ajoutez votre domaine et collez chez votre hébergeur DNS les lignes qu’il donne (sinon, validez au moins l’adresse d’envoi).', 'Paramètres → SMTP et API → Clés API : « Générer une clé », copiez-la (elle commence par xkeysib-).'],
      en: ['Create the account.', 'Settings → Senders, domains: add your domain and paste at your DNS host the records it gives (or at least validate the sender address).', 'Settings → SMTP & API → API keys: “Generate a new API key”, copy it (it starts with xkeysib-).'] },
    champs: [{ secret: SECRETS_DU_COURRIEL.brevo[0]!, cache: true, forme: /^xkeysib-/, libelle: { fr: 'Clé API Brevo', en: 'Brevo API key' }, attendu: { fr: 'une clé xkeysib-…', en: 'a key xkeysib-…' } }, adresse] },
  mailjet: { id: 'mailjet', nom: 'Mailjet', inscription: 'https://app.mailjet.com/signup', cle: 'https://app.mailjet.com/account/apikeys',
    prix: { fr: 'gratuit jusqu’à 200 courriels par jour', en: 'free up to 200 e-mails a day' },
    pas: {
      fr: ['Créez le compte.', 'Expéditeurs et domaines : ajoutez votre domaine (lignes DNS à coller) ou validez l’adresse d’envoi.', 'Paramètres du compte → Clés API : copiez la clé API et la clé secrète.'],
      en: ['Create the account.', 'Senders & domains: add your domain (DNS records to paste) or validate the sender address.', 'Account settings → API keys: copy the API key and the secret key.'] },
    champs: [
      { secret: SECRETS_DU_COURRIEL.mailjet[0]!, cache: true, libelle: { fr: 'Clé API Mailjet', en: 'Mailjet API key' } },
      { secret: SECRETS_DU_COURRIEL.mailjet[1]!, cache: true, libelle: { fr: 'Clé secrète Mailjet', en: 'Mailjet secret key' } }, adresse] },
  resend: { id: 'resend', nom: 'Resend', inscription: 'https://resend.com/signup', cle: 'https://resend.com/api-keys',
    prix: { fr: 'gratuit jusqu’à 100 courriels par jour', en: 'free up to 100 e-mails a day' },
    pas: {
      fr: ['Créez le compte.', 'Domains → Add domain : collez chez votre hébergeur DNS les lignes qu’il donne, attendez « Verified ».', 'API Keys → Create API key, accès « Full access » (vavi peut alors vérifier votre domaine) ; copiez-la (re_…).'],
      en: ['Create the account.', 'Domains → Add domain: paste at your DNS host the records it gives, wait for “Verified”.', 'API Keys → Create API key, “Full access” (so vavi can check your domain); copy it (re_…).'] },
    champs: [{ secret: SECRETS_DU_COURRIEL.resend[0]!, cache: true, forme: /^re_/, libelle: { fr: 'Clé API Resend', en: 'Resend API key' }, attendu: { fr: 'une clé re_…', en: 'a key re_…' } }, adresse] },
  sendgrid: { id: 'sendgrid', nom: 'SendGrid', inscription: 'https://signup.sendgrid.com/', cle: 'https://app.sendgrid.com/settings/api_keys',
    prix: { fr: 'essai gratuit, puis payant', en: 'free trial, then paid' },
    pas: {
      fr: ['Créez le compte.', 'Settings → Sender Authentication : authentifiez votre domaine ou vérifiez l’adresse d’envoi.', 'Settings → API Keys → Create API Key (« Full Access » ou au moins Mail Send) ; copiez-la (SG.…).'],
      en: ['Create the account.', 'Settings → Sender Authentication: authenticate your domain or verify the sender address.', 'Settings → API Keys → Create API Key (“Full Access” or at least Mail Send); copy it (SG.…).'] },
    champs: [{ secret: SECRETS_DU_COURRIEL.sendgrid[0]!, cache: true, forme: /^SG\./, libelle: { fr: 'Clé API SendGrid', en: 'SendGrid API key' }, attendu: { fr: 'une clé SG.…', en: 'a key SG.…' } }, adresse] },
};

export const IA: Service = { id: 'ia', nom: 'Anthropic (Claude)', inscription: 'https://platform.claude.com/', cle: 'https://platform.claude.com/settings/keys',
  prix: { fr: 'payé à l’usage, après un premier crédit acheté', en: 'pay as you go, after buying a first credit' },
  pas: {
    fr: ['Créez le compte de la Console Claude (ce n’est pas l’abonnement Claude.ai : la Console a sa propre facturation).', 'Billing : ajoutez un moyen de paiement et un premier crédit (quelques euros suffisent pour commencer).', 'Settings → API keys → Create key ; copiez-la tout de suite (sk-ant-…), elle ne se montre qu’une fois.'],
    en: ['Create the Claude Console account (this is not the Claude.ai subscription: the Console has its own billing).', 'Billing: add a payment method and a first credit (a few euros are enough to start).', 'Settings → API keys → Create key; copy it right away (sk-ant-…), it is shown only once.'] },
  champs: [{ secret: SECRET_DE_L_IA, cache: true, forme: /^sk-ant-/, libelle: { fr: 'Clé API Anthropic', en: 'Anthropic API key' }, attendu: { fr: 'une clé sk-ant-…', en: 'a key sk-ant-…' } }] };

const [SID, JETON, NUMERO] = SECRETS_DU_SMS;
export const TELEPHONE: Service = { id: 'twilio', nom: 'Twilio', inscription: 'https://www.twilio.com/try-twilio', cle: 'https://console.twilio.com/',
  prix: { fr: 'crédit d’essai offert, puis payé à l’usage ; un numéro français coûte quelques euros par mois', en: 'trial credit, then pay as you go; a phone number costs a few euros a month' },
  pas: {
    fr: ['Créez le compte et confirmez votre numéro de portable.', 'Passez le compte en payant (Upgrade) : en essai, Twilio n’écrit qu’aux numéros que vous avez vérifiés.', 'Phone Numbers → Buy a number : un numéro français demande une pièce d’identité et une adresse (dossier réglementaire, vérifié par Twilio en quelques jours).', 'Sur l’accueil de la console : copiez l’Account SID (AC…) et l’Auth Token.'],
    en: ['Create the account and confirm your mobile number.', 'Upgrade the account: on trial, Twilio only writes to numbers you verified.', 'Phone Numbers → Buy a number: many countries require an ID and an address (regulatory bundle, checked by Twilio within days).', 'On the console home: copy the Account SID (AC…) and the Auth Token.'] },
  champs: [
    { secret: SID, cache: false, forme: /^AC[0-9a-f]{32}$/i, libelle: { fr: 'Account SID', en: 'Account SID' }, attendu: { fr: 'AC suivi de 32 caractères', en: 'AC followed by 32 characters' } },
    { secret: JETON, cache: true, forme: /^[0-9a-f]{32}$/i, libelle: { fr: 'Auth Token', en: 'Auth Token' }, attendu: { fr: '32 caractères', en: '32 characters' } },
    { secret: NUMERO, cache: false, forme: /^\+[1-9]\d{6,14}$/, libelle: { fr: 'Numéro Twilio', en: 'Twilio number' }, attendu: { fr: 'au format international, +33…', en: 'in international format, +1…' } }] };

/** Le fournisseur de courriel conseillé quand aucun n'est posé : le premier de l'ordre des capacités. */
export const COURRIEL_CONSEILLE: Fournisseur = ORDRE[0]!;

/** Un service par son id ; `null` : inconnu. */
export function leService(id: string): Service | null {
  if (id === IA.id) return IA;
  if (id === TELEPHONE.id) return TELEPHONE;
  return (COURRIEL as Record<string, Service>)[id] ?? null;
}

/**
 * PURE — ce que la personne a collé, relu : chaque champ du service, la valeur sans espaces autour. Une forme connue et
 * fausse refuse AVANT d'écrire (une clé publiable à la place de la secrète, un numéro sans +33). Un champ vide garde la
 * valeur déjà posée (`deja`), pour remplacer une seule clé.
 */
export function lireLesChamps(s: Service, brut: (secret: string) => string, deja: ReadonlySet<string>, langue: Langue):
  { readonly ok: true; readonly valeurs: readonly { readonly secret: string; readonly valeur: string }[] } | { readonly ok: false; readonly raison: string } {
  const valeurs: { secret: string; valeur: string }[] = [];
  const fautes: string[] = [];
  for (const c of s.champs) {
    const v = brut(c.secret).trim();
    if (!v) { if (!deja.has(c.secret)) fautes.push(langue === 'fr' ? `${c.libelle.fr} manque` : `${c.libelle.en} is missing`); continue; }
    if (v.length > 4000) { fautes.push(`${c.libelle[langue]} : ${langue === 'fr' ? 'trop long' : 'too long'}`); continue; }
    if (c.forme && !c.forme.test(v)) { fautes.push(`${c.libelle[langue]} : ${langue === 'fr' ? 'attendu' : 'expected'} ${c.attendu?.[langue] ?? '…'}`); continue; }
    valeurs.push({ secret: c.secret, valeur: v });
  }
  return fautes.length ? { ok: false, raison: fautes.join(' ; ') } : { ok: true, valeurs };
}
