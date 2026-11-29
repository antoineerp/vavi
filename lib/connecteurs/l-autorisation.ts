/**
 * ============================================================================
 * LES COMPTES RELIÉS — un connecteur qu'on n'ouvre pas par une clé, mais par le compte de la personne (OAuth 2, 28/11)
 * ============================================================================
 *
 * CE QU'IL REMPLACE (règle 9) : un connecteur ne partait qu'avec une CLÉ FIXE (`l-acces.ts`). Gmail, Google Agenda,
 * Google Sheets n'en donnent pas : ils demandent l'accord du titulaire du compte, et un jeton d'accès qui expire en une
 * heure, renouvelé par un jeton de renouvellement. Google Drive avait été retiré des modèles « faute d'API à clé ».
 *
 * LA RÈGLE : un FOURNISSEUR se déclare (ses adresses) ; son CLIENT OAuth est celui du PROPRIÉTAIRE de l'app (décision
 * d'Antoine du 28/11 : la page d'accord porte le nom de son app, et c'est lui qui fait vérifier l'accès par le fournisseur),
 * collé dans la console et gardé comme un secret scellé du projet (`OAUTH_<FOURNISSEUR>`) ; un MODÈLE (Gmail…)
 * nomme son fournisseur, ses portées et sa base. Le propriétaire relie son compte dans la console ; ce qui revient de
 * Google est gardé dans le MÊME secret scellé que tout connecteur (`CONNECTEUR_<NOM>`), et l'appel le renouvelle quand il
 * expire (`appelerUnConnecteur`). Aucun cas particulier dans l'appel : il lit la déclaration. Chaque échange HTTP sort par
 * la porte (`la-sortie.ts`), vers l'hôte déclaré du fournisseur seul.
 *
 * FACEBOOK, INSTAGRAM, LINKEDIN (Antoine, 29/11 : des agents qui publient promotions et nouvelles) : deux fournisseurs de
 * plus, sans cas particulier dans l'appel. Ce qui les distingue se DÉCLARE : Meta ne donne pas de jeton de renouvellement
 * mais échange le jeton court contre un jeton de 60 jours (`echangeLong`) ; LinkedIn n'en donne qu'aux partenaires agréés ;
 * LinkedIn ne fait PKCE qu'activé à la demande (`pkce: false`, le secret du client suffit) et veut des en-têtes de version
 * (`entetes`). Un accès sans renouvellement qui expire se dit « à reconnecter », jamais une panne muette.
 */
import { createHash, randomBytes } from 'node:crypto';
import type { OptionsSortie, ReponseSortante, SortieRefusee } from './la-sortie';

type Issue<T> = { readonly ok: true; readonly valeur: T } | { readonly ok: false; readonly raison: string };

/** Le chemin où le fournisseur rend la personne après son accord : à déclarer dans le client OAuth de vavi. */
export const RETOUR_DE_LA_LIAISON = '/api/connecteurs/retour';

export type NomDeFournisseur = 'google' | 'meta' | 'linkedin';
export const FOURNISSEURS_CONNUS: readonly NomDeFournisseur[] = ['google', 'meta', 'linkedin'];

export interface Fournisseur {
  readonly nom: NomDeFournisseur;
  readonly libelle: string;
  readonly autoriser: string;
  readonly jeton: string;
  /** Où le propriétaire crée son client OAuth (dit dans la console). */
  readonly console: string;
  /** Portées demandées en plus de celles du modèle (savoir quel compte est relié). */
  readonly identite: readonly string[];
  /** Paramètres fixes de la page d'accord (Google : un jeton de renouvellement à chaque accord). */
  readonly parametres: Readonly<Record<string, string>>;
  /** PKCE (RFC 7636) envoyé ; `false` : le fournisseur ne le fait qu'activé à la demande (LinkedIn), le secret du client suffit. */
  readonly pkce: boolean;
  /** `true` : sans jeton de renouvellement, l'accord est refusé (Google le donne toujours avec `access_type=offline`). */
  readonly renouvellementExige: boolean;
  /** Meta : le jeton court (1 à 2 h) s'échange aussitôt contre un jeton de 60 jours (`fb_exchange_token`). */
  readonly echangeLong?: true;
  /** Où lire le nom du compte relié quand le fournisseur ne rend pas d'`id_token` (Meta). */
  readonly quiEstCe?: { readonly url: string; readonly champ: string };
  /** En-têtes fixes de chaque appel à son API (LinkedIn : la version de l'API). */
  readonly entetes?: Readonly<Record<string, string>>;
}

export const FOURNISSEURS: Readonly<Record<NomDeFournisseur, Fournisseur>> = {
  google: {
    nom: 'google', libelle: 'Google',
    autoriser: 'https://accounts.google.com/o/oauth2/v2/auth', jeton: 'https://oauth2.googleapis.com/token',
    console: 'https://console.cloud.google.com/apis/credentials',
    identite: ['openid', 'email'],
    parametres: { access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true' },
    pkce: true, renouvellementExige: true,
  },
  meta: {
    nom: 'meta', libelle: 'Meta (Facebook, Instagram)',
    autoriser: 'https://www.facebook.com/dialog/oauth', jeton: 'https://graph.facebook.com/oauth/access_token',
    console: 'https://developers.facebook.com/apps/',
    identite: [], parametres: {}, pkce: true, renouvellementExige: false, echangeLong: true,
    quiEstCe: { url: 'https://graph.facebook.com/me?fields=name', champ: 'name' },
  },
  linkedin: {
    nom: 'linkedin', libelle: 'LinkedIn',
    autoriser: 'https://www.linkedin.com/oauth/v2/authorization', jeton: 'https://www.linkedin.com/oauth/v2/accessToken',
    console: 'https://www.linkedin.com/developers/apps',
    identite: ['openid', 'email'], parametres: {}, pkce: false, renouvellementExige: false,
    // Une version de l'API vit au moins un an (septembre 2026) : à avancer avant septembre 2027.
    entetes: { 'LinkedIn-Version': '202609', 'X-Restli-Protocol-Version': '2.0.0' },
  },
};

export interface ModeleOAuth {
  readonly id: string;
  readonly nom: string;
  readonly nomDansLApp: string;
  readonly fournisseur: NomDeFournisseur;
  readonly portees: readonly string[];
  readonly baseUrl: string;
  readonly aide: { readonly fr: string; readonly en: string };
  /** Ce qu'un appel ne peut pas écrire (`laGardeDesEcritures`) : Meta Ads, rien ne se dépense sans le propriétaire. */
  readonly garde?: GardeDesEcritures;
}

/**
 * LA GARDE DES ÉCRITURES D'UN MODÈLE (29/11, Antoine : « des campagnes ciblées par des agents », oui à « créées en pause,
 * rien de dépensé avant que le propriétaire l'active ») : une valeur INTERDITE à toute clé qui nomme `cle` (dans la
 * requête, le corps JSON ou de formulaire, et ce qu'ils emboîtent, lots compris) ; sur les chemins de `creations`, la
 * valeur `exigee` dite explicitement. Une écriture qui l'enfreint est REFUSÉE avant de sortir, le geste dit.
 */
export interface GardeDesEcritures {
  readonly cle: RegExp;
  readonly interdite: string;
  readonly creations: RegExp;
  readonly exigee: string;
  readonly pourquoi: string;
}

/** PURE — toutes les paires (clé, valeur) d'un texte de requête, emboîtements compris (JSON, formulaire, multipart). */
function lesPaires(texte: string, profondeur = 0): [string, string][] {
  if (profondeur > 4 || !texte) return [];
  const paires: [string, string][] = [];
  const valeur = (k: string, v: unknown) => {
    if (typeof v === 'string') { paires.push([k, v]); paires.push(...lesPaires(v, profondeur + 1)); }
    else if (v && typeof v === 'object') for (const [k2, v2] of Object.entries(v as Record<string, unknown>)) valeur(Array.isArray(v) ? k : k2, v2);
    else if (v !== null && v !== undefined) paires.push([k, String(v)]);
  };
  const t = texte.trim();
  if (t.startsWith('{') || t.startsWith('[')) { try { valeur('', JSON.parse(t)); return paires; } catch { /* pas du JSON */ } }
  for (const m of t.matchAll(/name="([^"]*)"\r?\n(?:[^\r\n]+\r?\n)*\r?\n([^\r\n]*)/g)) paires.push([m[1]!, m[2]!]);
  if (/^[^\s=&]+=/.test(t)) for (const [k, v] of new URLSearchParams(t)) valeur(k, v);
  return paires;
}

export function laGardeDesEcritures(g: GardeDesEcritures, methode: string, chemin: string, corps: string | Uint8Array | undefined): Issue<true> {
  if (methode === 'GET') return { ok: true, valeur: true };
  const [route = '', requete = ''] = chemin.split('?');
  const texte = corps === undefined ? '' : typeof corps === 'string' ? corps : Buffer.from(corps).toString('latin1');
  const paires = [...lesPaires(requete), ...lesPaires(texte)].filter(([k]) => g.cle.test(k));
  if (paires.some(([, v]) => v.trim().toUpperCase() === g.interdite)) return { ok: false, raison: g.pourquoi };
  if (methode === 'POST' && g.creations.test(route) && !paires.some(([k, v]) => k === 'status' && v.trim().toUpperCase() === g.exigee)) {
    return { ok: false, raison: `${g.pourquoi} Envoie \`status: '${g.exigee}'\` à la création.` };
  }
  return { ok: true, valeur: true };
}

export const MODELES_OAUTH: readonly ModeleOAuth[] = [
  {
    id: 'gmail', nom: 'Gmail', nomDansLApp: 'gmail', fournisseur: 'google',
    portees: ['https://www.googleapis.com/auth/gmail.modify'], baseUrl: 'https://gmail.googleapis.com/gmail/v1/users/me',
    aide: { fr: 'Lire, classer (libellés), archiver et préparer des brouillons dans votre boîte Gmail (ex. « /messages?q=is:unread »).',
      en: 'Read, sort (labels), archive and draft in your Gmail inbox (e.g. “/messages?q=is:unread”).' },
  },
  {
    id: 'google-agenda', nom: 'Google Agenda', nomDansLApp: 'agenda', fournisseur: 'google',
    portees: ['https://www.googleapis.com/auth/calendar.events'], baseUrl: 'https://www.googleapis.com/calendar/v3',
    aide: { fr: 'Lire et créer les évènements de vos agendas (ex. « /calendars/primary/events »).', en: 'Read and create the events of your calendars (e.g. “/calendars/primary/events”).' },
  },
  {
    id: 'google-sheets', nom: 'Google Sheets', nomDansLApp: 'sheets', fournisseur: 'google',
    portees: ['https://www.googleapis.com/auth/spreadsheets'], baseUrl: 'https://sheets.googleapis.com/v4',
    aide: { fr: 'Lire et écrire dans vos feuilles de calcul (ex. « /spreadsheets/<id>/values/A1:D20 »).', en: 'Read and write your spreadsheets (e.g. “/spreadsheets/<id>/values/A1:D20”).' },
  },
  {
    id: 'facebook', nom: 'Pages Facebook', nomDansLApp: 'facebook', fournisseur: 'meta',
    portees: ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts'], baseUrl: 'https://graph.facebook.com',
    aide: { fr: 'Publier sur les pages Facebook que vous gérez (« /me/accounts » donne vos pages et leur jeton, puis « /<page>/feed »). Accès de 60 jours, à reconnecter ensuite.',
      en: 'Post on the Facebook pages you manage (“/me/accounts” gives your pages and their token, then “/<page>/feed”). 60-day access, to reconnect afterwards.' },
  },
  {
    id: 'instagram', nom: 'Instagram', nomDansLApp: 'instagram', fournisseur: 'meta',
    portees: ['instagram_basic', 'instagram_content_publish', 'pages_show_list', 'pages_read_engagement', 'business_management'], baseUrl: 'https://graph.facebook.com',
    aide: { fr: 'Publier une image avec sa légende sur votre compte Instagram professionnel relié à une page Facebook (« /<compte>/media » puis « /<compte>/media_publish »). Accès de 60 jours.',
      en: 'Post an image with its caption on your Instagram professional account linked to a Facebook page (“/<account>/media” then “/<account>/media_publish”). 60-day access.' },
  },
  {
    id: 'meta-ads', nom: 'Publicités Meta (Facebook, Instagram)', nomDansLApp: 'meta_ads', fournisseur: 'meta',
    portees: ['ads_management', 'ads_read', 'business_management', 'pages_show_list', 'pages_read_engagement'], baseUrl: 'https://graph.facebook.com',
    aide: { fr: 'Préparer des campagnes ciblées (pays, ville, âge, langue, centres d’intérêt, audiences de vos clients) sur votre compte publicitaire, à vos frais : « /me/adaccounts », puis « /act_<id>/campaigns », « /adsets » (cible, budget), « /ads » ; « /<campagne>/insights » donne clics, portée et coût. Tout est créé EN PAUSE : vous l’activez vous-même dans le Gestionnaire de publicités ; vavi refuse qu’un agent active une publicité. Accès de 60 jours.',
      en: 'Prepare targeted campaigns (country, city, age, language, interests, audiences of your customers) on your ad account, at your cost: “/me/adaccounts”, then “/act_<id>/campaigns”, “/adsets” (targeting, budget), “/ads”; “/<campaign>/insights” gives clicks, reach and cost. Everything is created PAUSED: you activate it yourself in Ads Manager; vavi refuses that an agent activates an ad. 60-day access.' },
    garde: { cle: /status/i, interdite: 'ACTIVE', exigee: 'PAUSED', creations: /\/act_\d+\/(campaigns|adsets|ads)\/?$/,
      pourquoi: 'Une publicité ne s’active jamais par un agent : elle se crée en pause (PAUSED), et son propriétaire l’active dans le Gestionnaire de publicités de Meta.' },
  },
  {
    id: 'linkedin', nom: 'LinkedIn', nomDansLApp: 'linkedin', fournisseur: 'linkedin',
    portees: ['w_member_social'], baseUrl: 'https://api.linkedin.com',
    aide: { fr: 'Publier en votre nom sur LinkedIn (« /v2/userinfo » donne votre identifiant, puis « /rest/posts »). La page d’une entreprise demande l’accord de LinkedIn. Accès de 60 jours.',
      en: 'Post on LinkedIn in your name (“/v2/userinfo” gives your id, then “/rest/posts”). A company page needs LinkedIn’s approval. 60-day access.' },
  },
  {
    id: 'search-console', nom: 'Google Search Console', nomDansLApp: 'search_console', fournisseur: 'google',
    portees: ['https://www.googleapis.com/auth/webmasters.readonly'], baseUrl: 'https://www.googleapis.com/webmasters/v3',
    aide: { fr: 'Lire comment Google montre votre site : « /sites » donne vos sites, puis « /sites/<adresse encodée>/searchAnalytics/query » en POST (recherches, clics, positions). Lecture seule.',
      en: 'Read how Google shows your site: “/sites” lists your sites, then POST “/sites/<encoded address>/searchAnalytics/query” (queries, clicks, positions). Read only.' },
  },
  {
    id: 'fiche-google', nom: 'Fiche d’établissement Google', nomDansLApp: 'fiche_google', fournisseur: 'google',
    portees: ['https://www.googleapis.com/auth/business.manage'], baseUrl: 'https://mybusiness.googleapis.com/v4',
    aide: { fr: 'Lire les avis de votre fiche Google et y répondre (« /accounts/<compte>/locations/<lieu>/reviews »), publier une actualité (« …/localPosts »). Google n’ouvre cette API qu’après une demande d’accès (formulaire « Business Profile API ») : sans son accord, la liaison échoue.',
      en: 'Read and answer the reviews of your Google profile (“/accounts/<account>/locations/<location>/reviews”), post an update (“…/localPosts”). Google opens this API only after an access request (“Business Profile API” form): without its approval, linking fails.' },
  },
];

/** Ce que le secret d'un connecteur relié garde, en plus de sa base. */
export interface AutorisationOAuth {
  readonly fournisseur: NomDeFournisseur;
  readonly portees: readonly string[];
  /** `null` : le fournisseur n'en donne pas (Meta, LinkedIn hors partenaires) ; l'accès expiré se reconnecte. */
  readonly renouvellement: string | null;
  readonly jeton: string;
  /** Fin de validité du jeton d'accès (ms). */
  readonly expire: number;
  /** Le compte relié (son courriel), pour que le propriétaire voie lequel. */
  readonly compte: string | null;
  /** Le fournisseur a retiré l'accord : le propriétaire relie à nouveau. */
  readonly perdue?: true;
}

const chaine = (x: unknown, max: number): string | null => (typeof x === 'string' && x.length > 0 && x.length <= max ? x : null);

/** PURE — l'autorisation gardée, relue ; chaque faute nommée. */
export function lireLAutorisation(brut: unknown): Issue<AutorisationOAuth> {
  const o = (brut && typeof brut === 'object' ? brut : {}) as Record<string, unknown>;
  const fournisseur = o.fournisseur as NomDeFournisseur;
  if (!FOURNISSEURS_CONNUS.includes(fournisseur)) return { ok: false, raison: 'le fournisseur du compte relié est inconnu' };
  const renouvellement = chaine(o.renouvellement, 4000), jeton = chaine(o.jeton, 8000);
  const portees = Array.isArray(o.portees) ? o.portees.filter((p): p is string => typeof p === 'string' && p.length <= 300).slice(0, 20) : [];
  if ((!renouvellement && FOURNISSEURS[fournisseur].renouvellementExige) || !jeton || portees.length === 0 || typeof o.expire !== 'number') return { ok: false, raison: 'l’accord du compte relié est incomplet : reliez-le à nouveau' };
  return { ok: true, valeur: { fournisseur, portees, renouvellement, jeton, expire: o.expire, compte: chaine(o.compte, 320), ...(o.perdue === true ? { perdue: true as const } : {}) } };
}

/**
 * `domaine` : le domaine à soi de l'app, quand le propriétaire y a déclaré l'URI de redirection (28/11) — Google ne valide
 * une app que si chaque domaine de ses URI est à son propriétaire, ce que `www.vavi.dev` n'est jamais. Sans lui, l'URI est
 * celle de la plateforme (le mode test suffit alors).
 */
export interface ClientOAuth { readonly id: string; readonly secret: string; readonly domaine?: string }

/** L'URI de redirection d'un client : sur le domaine de l'app s'il l'a déclaré, sinon sur la plateforme. PURE. */
export const laRedirection = (client: ClientOAuth, plateforme: string): string =>
  client.domaine ? `https://${client.domaine}${RETOUR_DE_LA_LIAISON}` : `${plateforme.replace(/\/$/, '')}${RETOUR_DE_LA_LIAISON}`;

const DOMAINE = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** Le secret du projet qui garde le client OAuth du propriétaire chez ce fournisseur. */
export const secretDuClient = (f: NomDeFournisseur): string => `OAUTH_${f.toUpperCase()}`;
export const PREFIXE_DU_CLIENT = 'OAUTH_';

/** PURE — un client collé dans la console, relu ; chaque faute nommée. */
export function lireLeClient(brut: unknown): Issue<ClientOAuth> {
  const o = (brut && typeof brut === 'object' ? brut : {}) as Record<string, unknown>;
  const id = typeof o.id === 'string' ? o.id.trim() : '', secret = typeof o.secret === 'string' ? o.secret.trim() : '';
  if (!/^[\w.-]{8,300}$/.test(id)) return { ok: false, raison: 'l’identifiant du client (Client ID) est celui que la console du fournisseur donne, sans espace' };
  if (!/^\S{8,300}$/.test(secret)) return { ok: false, raison: 'le secret du client (Client secret) est celui que la console du fournisseur donne, sans espace' };
  const domaine = typeof o.domaine === 'string' ? o.domaine.trim().toLowerCase() : '';
  if (domaine && !DOMAINE.test(domaine)) return { ok: false, raison: 'le domaine de l’URI de redirection est un nom de domaine, sans https:// ni chemin' };
  return { ok: true, valeur: domaine ? { id, secret, domaine } : { id, secret } };
}
export const enTexteDuClient = (c: ClientOAuth): string => JSON.stringify(c);
export function duTexteDuClient(texte: string | null): ClientOAuth | null {
  if (!texte) return null;
  try { const c = lireLeClient(JSON.parse(texte)); return c.ok ? c.valeur : null; } catch { return null; }
}

/** PKCE (RFC 7636) : le vérificateur gardé dans l'état scellé, son défi envoyé. */
export const unVerificateur = (): string => randomBytes(32).toString('base64url');
export const leDefi = (verificateur: string): string => createHash('sha256').update(verificateur).digest('base64url');

/** PURE — l'adresse de la page d'accord du fournisseur. */
export function adresseDAccord(m: ModeleOAuth, client: ClientOAuth, redirection: string, etat: string, verificateur: string): string {
  const f = FOURNISSEURS[m.fournisseur];
  const q = new URLSearchParams({
    client_id: client.id, redirect_uri: redirection, response_type: 'code', state: etat,
    scope: [...f.identite, ...m.portees].join(' '), ...(f.pkce ? { code_challenge: leDefi(verificateur), code_challenge_method: 'S256' } : {}), ...f.parametres,
  });
  return `${f.autoriser}?${q}`;
}

type Sortir = (url: string, o: OptionsSortie) => Promise<ReponseSortante | SortieRefusee>;

/** Ce que le point « jeton » du fournisseur rend, ou le motif. `perdue` : l'accord n'existe plus (invalid_grant). */
export type IssueDuJeton =
  | { readonly ok: true; readonly jeton: string; readonly expire: number; readonly renouvellement: string | null; readonly portees: readonly string[] | null; readonly compte: string | null }
  | { readonly ok: false; readonly perdue: boolean; readonly raison: string };

/** Le courriel d'un `id_token` reçu DIRECTEMENT du point « jeton » (OIDC § 3.1.3.7 : le canal TLS suffit). PURE. */
export function courrielDuJetonDIdentite(idToken: unknown): string | null {
  if (typeof idToken !== 'string') return null;
  try {
    const charge = JSON.parse(Buffer.from(idToken.split('.')[1] ?? '', 'base64url').toString('utf8')) as { email?: unknown };
    return chaine(charge.email, 320);
  } catch { return null; }
}

async function demanderUnJeton(f: Fournisseur, corps: Record<string, string>, sortir: Sortir, maintenant: number): Promise<IssueDuJeton> {
  const r = await sortir(f.jeton, {
    hotesAutorises: [new URL(f.jeton).hostname], methode: 'POST',
    entetes: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, corps: new URLSearchParams(corps).toString(),
  }).catch((e: unknown) => ({ ok: false as const, raison: 'injoignable' as const, detail: String((e as Error)?.message ?? e).slice(0, 160) }));
  if ('raison' in r) return { ok: false, perdue: false, raison: `${f.libelle} did not answer (${r.detail})` };
  let o: Record<string, unknown> = {};
  try { o = JSON.parse(r.corps) as Record<string, unknown>; } catch { /* dit ci-dessous */ }
  if (!r.ok || typeof o.access_token !== 'string') {
    const erreur = typeof o.error === 'string' ? o.error : `HTTP ${r.statut}`;
    return { ok: false, perdue: erreur === 'invalid_grant', raison: `${f.libelle}: ${erreur}${typeof o.error_description === 'string' ? ` (${o.error_description.slice(0, 160)})` : ''}` };
  }
  const duree = Number(o.expires_in);
  return {
    ok: true, jeton: o.access_token, expire: maintenant + (Number.isFinite(duree) && duree > 0 ? duree : 3600) * 1000,
    renouvellement: chaine(o.refresh_token, 4000), portees: typeof o.scope === 'string' ? o.scope.split(/[\s,]+/).filter(Boolean) : null,
    compte: courrielDuJetonDIdentite(o.id_token),
  };
}

/** Le code de la page d'accord échangé : l'autorisation à garder, ou le motif (portée décochée, aucun renouvellement). */
export async function echangerLeCode(o: {
  readonly modele: ModeleOAuth; readonly client: ClientOAuth; readonly code: string; readonly redirection: string; readonly verificateur: string;
  readonly sortir: Sortir; readonly maintenant?: number;
}): Promise<Issue<AutorisationOAuth>> {
  const f = FOURNISSEURS[o.modele.fournisseur];
  const maintenant = o.maintenant ?? Date.now();
  const premier = await demanderUnJeton(f, { grant_type: 'authorization_code', code: o.code, redirect_uri: o.redirection, client_id: o.client.id, client_secret: o.client.secret,
    ...(f.pkce ? { code_verifier: o.verificateur } : {}) }, o.sortir, maintenant);
  if (!premier.ok) return { ok: false, raison: premier.raison };
  // Meta : le jeton court s'échange aussitôt contre celui de 60 jours.
  const long = f.echangeLong
    ? await demanderUnJeton(f, { grant_type: 'fb_exchange_token', client_id: o.client.id, client_secret: o.client.secret, fb_exchange_token: premier.jeton }, o.sortir, maintenant)
    : premier;
  if (!long.ok) return { ok: false, raison: long.raison };
  const r = { ...long, compte: premier.compte ?? (f.quiEstCe ? await quiEstCe(f, long.jeton, o.sortir) : null) };
  if (!r.renouvellement && f.renouvellementExige) return { ok: false, raison: `${f.libelle} n’a pas donné d’accès durable : reliez à nouveau le compte` };
  const accordees = r.portees ?? o.modele.portees;
  const manquent = o.modele.portees.filter((p) => !accordees.includes(p));
  if (manquent.length > 0) return { ok: false, raison: `l’accès demandé n’a pas été coché sur la page de ${f.libelle} : reliez à nouveau et cochez-le` };
  return { ok: true, valeur: { fournisseur: f.nom, portees: o.modele.portees, renouvellement: r.renouvellement, jeton: r.jeton, expire: r.expire, compte: r.compte } };
}

/** Le nom du compte relié, lu chez le fournisseur ; `null` s'il ne répond pas (l'accord reste bon). */
async function quiEstCe(f: Fournisseur, jeton: string, sortir: Sortir): Promise<string | null> {
  if (!f.quiEstCe) return null;
  const r = await sortir(f.quiEstCe.url, { hotesAutorises: [new URL(f.quiEstCe.url).hostname], methode: 'GET', entetes: { accept: 'application/json', authorization: `Bearer ${jeton}` } }).catch(() => null);
  if (!r || 'raison' in r || !r.ok) return null;
  try { return chaine((JSON.parse(r.corps) as Record<string, unknown>)[f.quiEstCe.champ], 320); } catch { return null; }
}

/** Le jeton d'accès renouvelé ; `perdue` : le titulaire a retiré l'accord, ou il a expiré chez le fournisseur. */
export async function renouvelerLAutorisation(a: AutorisationOAuth, client: ClientOAuth, sortir: Sortir, maintenant = Date.now()): Promise<{ readonly ok: true; readonly valeur: AutorisationOAuth } | { readonly ok: false; readonly perdue: boolean; readonly raison: string }> {
  // Sans jeton de renouvellement (Meta, LinkedIn), l'accès expiré se reconnecte : le propriétaire clique « Reconnecter ».
  if (!a.renouvellement) return { ok: false, perdue: true, raison: `the ${FOURNISSEURS[a.fournisseur].libelle} access expired (about 60 days): connect the account again` };
  const r = await demanderUnJeton(FOURNISSEURS[a.fournisseur], { grant_type: 'refresh_token', refresh_token: a.renouvellement, client_id: client.id, client_secret: client.secret }, sortir, maintenant);
  if (!r.ok) return r;
  // Un fournisseur qui fait tourner le jeton de renouvellement en rend un neuf : il remplace l'ancien.
  return { ok: true, valeur: { ...a, jeton: r.jeton, expire: r.expire, renouvellement: r.renouvellement ?? a.renouvellement } };
}
