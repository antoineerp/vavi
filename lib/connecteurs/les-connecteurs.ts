// Repris de constructor-v13@32d18f3 : lib/capabilities/les-connecteurs.ts (la forme d'une déclaration, l'appel par le nom)
// et lib/capabilities/cibles-sortantes.ts (`urlDeLAppel` : le chemin relatif, jugé sur l'URL résolue). Dans vavi, un
// connecteur est UN secret du projet (`CONNECTEUR_<NOM>`), scellé comme les autres : son adresse, sa façon d'envoyer la
// clé, et la clé. Aucune table de plus ; la clé ne sort jamais, ni vers la console ni vers le navigateur.
/**
 * LES CONNECTEURS — le propriétaire branche un logiciel dans la console (un modèle, ou « autre logiciel ») ; l'app
 * l'appelle par son NOM (`capacites.connecteur.appeler('n8n', { chemin: '/devis' })`), jamais par une adresse : une URL
 * passée par la page serait un SSRF offert avec la clé du propriétaire en prime. L'appel sort par la porte (`la-sortie`),
 * vers l'hôte déclaré seul.
 */
import { randomBytes } from 'node:crypto';
import { isIP } from 'node:net';
import { ACCES_PAR_DEFAUT, entetesDeLAcces, lireLAcces, type AccesDeConnecteur } from './l-acces';
import { FOURNISSEURS, laGardeDesEcritures, lireLAutorisation, MODELES_OAUTH, type AutorisationOAuth } from './l-autorisation';
import type { OptionsSortie, ReponseSortante, SortieRefusee } from './la-sortie';

type Issue<T> = { readonly ok: true; readonly valeur: T } | { readonly ok: false; readonly raison: string };

/** Le nom que l'app emploie : court, en minuscules ; il donne le nom du secret. */
export const FORME_DU_NOM = /^[a-z][a-z0-9_]{1,40}$/;
export const PREFIXE_DU_SECRET = 'CONNECTEUR_';
export const secretDuConnecteur = (nom: string): string => `${PREFIXE_DU_SECRET}${nom.toUpperCase()}`;
/** Le nom d'un connecteur d'après son secret ; `null` : ce secret n'en est pas un. */
export const connecteurDuSecret = (secret: string): string | null => {
  if (!secret.startsWith(PREFIXE_DU_SECRET)) return null;
  const nom = secret.slice(PREFIXE_DU_SECRET.length).toLowerCase();
  return FORME_DU_NOM.test(nom) ? nom : null;
};

export interface Connecteur {
  readonly nom: string;
  readonly libelle: string | null;
  readonly baseUrl: string;
  readonly acces: AccesDeConnecteur;
  /** `''` : le service ne demande aucune clé (ou le connecteur est un compte relié). */
  readonly cle: string;
  /** Un compte relié par OAuth (`l-autorisation.ts`) : son jeton d'accès part en Bearer, renouvelé à l'appel. */
  readonly oauth?: AutorisationOAuth;
}

/** PURE — la forme d'une déclaration, chaque manque nommé. */
export function lireUnConnecteur(brut: unknown): Issue<Connecteur> {
  const o = (brut && typeof brut === 'object' ? brut : {}) as Record<string, unknown>;
  const nom = String(o.nom ?? '').toLowerCase().trim();
  const fautes: string[] = [];
  if (!FORME_DU_NOM.test(nom)) fautes.push('le nom est un identifiant court en minuscules (« gestion », « erp »), celui que l’app emploie');
  const baseUrl = String(o.baseUrl ?? '').trim();
  let url: URL | null = null;
  try { url = new URL(baseUrl); } catch { /* dit ci-dessous */ }
  if (!url || url.protocol !== 'https:') fautes.push('l’adresse est celle du service, en https://');
  else if (url.username || url.password) fautes.push('l’adresse ne porte aucun identifiant : la clé va dans son propre champ');
  else if (url.search || url.hash) fautes.push('l’adresse est une BASE, sans « ? » ni « # » : l’app y ajoute ses chemins');
  else if (isIP(url.hostname.replace(/^\[|\]$/g, '')) !== 0) fautes.push('une adresse IP écrite en clair est refusée : donnez un nom de domaine');
  else if (!/^https:\/\/[a-z0-9.-]+(:[0-9]+)?(\/[^\s]*)?$/.test(baseUrl.toLowerCase())) fautes.push('l’adresse contient un caractère refusé');
  const cle = String(o.cle ?? '').trim();
  if (cle.length > 4_000) fautes.push('la clé est trop longue');
  const libelle = typeof o.libelle === 'string' && o.libelle.trim() ? o.libelle.trim().slice(0, 120) : null;
  const acces = lireLAcces(o.acces);
  if (!acces.ok) fautes.push(acces.raison);
  const oauth = o.oauth === undefined || o.oauth === null ? null : lireLAutorisation(o.oauth);
  if (oauth && !oauth.ok) fautes.push(oauth.raison);
  if (fautes.length > 0) return { ok: false, raison: fautes.join(' ; ') };
  return { ok: true, valeur: { nom, libelle, baseUrl: baseUrl.replace(/\/+$/, ''), acces: acces.ok ? acces.valeur : ACCES_PAR_DEFAUT, cle, ...(oauth?.ok ? { oauth: oauth.valeur } : {}) } };
}

/** PURE — ce que le secret garde, scellé ; relu par `lireUnConnecteur`. */
export const enSecret = (c: Connecteur): string => JSON.stringify(c);
export function duSecret(texte: string): Issue<Connecteur> {
  try { return lireUnConnecteur(JSON.parse(texte)); } catch { return { ok: false, raison: 'la déclaration du connecteur est illisible : rebranchez-le dans la console' }; }
}

/**
 * PURE — l'URL finale d'un appel, ou le motif du refus. Jugée sur l'URL RÉSOLUE (même origine, sous le préfixe déclaré) :
 * une regex sur le chemin se contourne, la résolution qui servira à l'appel non.
 */
export function urlDeLAppel(c: Pick<Connecteur, 'nom' | 'baseUrl'>, chemin: string): Issue<string> {
  const brut = String(chemin || '').trim();
  if (/^[a-z][a-z0-9+.-]*:/i.test(brut) || brut.startsWith('//')) return { ok: false, raison: `le chemin est RELATIF au connecteur « ${c.nom} » : « ${brut.slice(0, 80)} » désigne une autre adresse` };
  // `new URL` ne décode pas `%2f` : `..%2f..%2fsecret` redeviendrait `../../secret` chez un serveur qui décode avant de router.
  if (/%2f|%5c/i.test(brut)) return { ok: false, raison: 'le chemin contient un séparateur encodé (%2F, %5C) : écrivez les segments avec « / »' };
  const base = c.baseUrl.endsWith('/') ? c.baseUrl : `${c.baseUrl}/`;
  let resolue: URL, racine: URL;
  try { racine = new URL(base); resolue = new URL(brut.replace(/^\/+/, ''), base); } catch { return { ok: false, raison: 'chemin illisible' }; }
  if (resolue.origin !== racine.origin || !resolue.pathname.startsWith(racine.pathname)) return { ok: false, raison: `le chemin sort du connecteur déclaré (${racine.origin}${racine.pathname})` };
  return { ok: true, valeur: resolue.toString() };
}

export interface DemandeDAppel {
  readonly chemin?: unknown; readonly methode?: unknown; readonly requete?: unknown;
  /** Le type d'un corps donné en texte (`application/xml`…) ; absent : un objet part en JSON, un texte en text/plain. */
  readonly type?: unknown;
  /**
   * Un fichier envoyé en formulaire (multipart/form-data), sous le champ `champ` (« file » par défaut) ; les champs texte de
   * `requete` partent avec lui (29/11 : une facture déposée chez une plateforme agréée, un document chez un logiciel).
   */
  readonly fichier?: { readonly champ: string; readonly nom: string; readonly type: string; readonly octets: Uint8Array } | null;
  /**
   * L'adresse déclarée elle-même, sans chemin (l'adresse d'un serveur MCP, `le-client-mcp.ts`, 30/11) ; et les seuls
   * en-têtes qu'un appelant pose en plus : ce qu'il accepte, la session et la version d'un serveur MCP.
   */
  readonly aLaBase?: boolean;
  readonly entetes?: Readonly<Partial<Record<(typeof ENTETES_D_UN_APPEL)[number], string>>>;
}
export const ENTETES_D_UN_APPEL = ['accept', 'mcp-session-id', 'mcp-protocol-version'] as const;

const TYPE_DE_CORPS = /^[a-z]+\/[a-z0-9.+-]+(?:;\s*[a-z-]+=[^;\r\n]{1,60})?$/i;
const CHAMP = /^[A-Za-z0-9_.[\]-]{1,60}$/;

/** PUR — le corps d'un appel et son type : JSON, un texte typé, ou un formulaire multipart qui porte un fichier ; ou le refus. */
export function leCorpsDeLAppel(d: Pick<DemandeDAppel, 'requete' | 'type' | 'fichier'>, frontiere: string): Issue<{ corps: string | Uint8Array; type: string } | null> {
  if (d.fichier) {
    const f = d.fichier;
    if (!CHAMP.test(f.champ)) return { ok: false, raison: 'le champ du fichier est un nom simple (« file »)' };
    const champs = d.requete === undefined || d.requete === null ? {} : d.requete;
    if (typeof champs !== 'object' || Array.isArray(champs)) return { ok: false, raison: 'avec un fichier, `requete` est un objet { champ: texte } envoyé avec lui' };
    const morceaux: Buffer[] = [];
    const ligne = (t: string) => morceaux.push(Buffer.from(t, 'utf8'));
    const propre = (t: string) => t.replace(/["\r\n]/g, '_');
    for (const [k, v] of Object.entries(champs as Record<string, unknown>)) {
      if (!CHAMP.test(k)) return { ok: false, raison: `le champ « ${k.slice(0, 40)} » n’est pas un nom simple` };
      ligne(`--${frontiere}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${typeof v === 'string' ? v : JSON.stringify(v)}\r\n`);
    }
    ligne(`--${frontiere}\r\nContent-Disposition: form-data; name="${f.champ}"; filename="${propre(f.nom)}"\r\nContent-Type: ${TYPE_DE_CORPS.test(f.type) ? f.type : 'application/octet-stream'}\r\n\r\n`);
    morceaux.push(Buffer.from(f.octets));
    ligne(`\r\n--${frontiere}--\r\n`);
    return { ok: true, valeur: { corps: new Uint8Array(Buffer.concat(morceaux)), type: `multipart/form-data; boundary=${frontiere}` } };
  }
  if (d.requete === undefined || d.requete === null) return { ok: true, valeur: null };
  if (typeof d.requete === 'string') {
    const type = d.type === undefined || d.type === null ? 'text/plain; charset=utf-8' : String(d.type);
    if (!TYPE_DE_CORPS.test(type)) return { ok: false, raison: `« ${type.slice(0, 60)} » n’est pas un type de contenu (« application/xml »)` };
    return { ok: true, valeur: { corps: d.requete, type } };
  }
  return { ok: true, valeur: { corps: JSON.stringify(d.requete), type: 'application/json' } };
}
export type IssueDeLAppel =
  | { readonly ok: true; readonly statut: number; readonly hote: string; readonly corps: string; readonly donnees?: unknown; readonly repondu: boolean; readonly entetes?: Readonly<Record<string, string>> }
  | { readonly ok: false; readonly statut: 400 | 409 | 502 | 503; readonly erreur: string; readonly detail: string; readonly connus?: readonly string[] };

export interface DependancesDeLAppel {
  /** Les noms des connecteurs branchés. */
  readonly noms: () => Promise<Issue<readonly string[]>>;
  /**
   * Le connecteur, ouvert ; `null` : il n'est pas branché ; `a_relier` : c'est un compte que chaque personne relie, et
   * celle pour qui l'on appelle ne l'a pas relié (`les-connecteurs-du-projet.ts`).
   */
  readonly lire: (nom: string) => Promise<Issue<Connecteur | null | 'a_relier'>>;
  readonly sortir: (url: string, o: OptionsSortie) => Promise<ReponseSortante | SortieRefusee>;
  /**
   * Un compte relié dont le jeton expire : le renouvelle ET garde le connecteur renouvelé (ou marqué `perdue`) dans son
   * secret. Absent : un compte relié ne se renouvelle pas (il échoue quand son jeton expire, et le dit).
   */
  readonly renouveler?: (c: Connecteur) => Promise<{ readonly ok: true; readonly valeur: Connecteur } | { readonly ok: false; readonly perdue: boolean; readonly raison: string }>;
  readonly maintenant?: () => number;
}

/** Un jeton à moins d'une minute de sa fin se renouvelle avant l'appel. */
export const MARGE_DU_JETON_MS = 60_000;
const aReconnecter = (nom: string): string => `the account behind « ${nom} » must be connected again: the owner clicks « Reconnect » in the vavi console (Connectors)`;

const METHODES = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);
export const MAX_CORPS = 200_000;
export const MAX_REQUETE = 100_000;
export const MAX_FICHIER = 15 * 1024 * 1024;

/** APPELLE le connecteur NOMMÉ, avec la clé du propriétaire, par la porte de sortie. `repondu` : le service a répondu 2xx. */
export async function appelerUnConnecteur(nomBrut: unknown, demande: DemandeDAppel, d: DependancesDeLAppel): Promise<IssueDeLAppel> {
  const nom = String(nomBrut ?? '').toLowerCase().trim();
  if (!FORME_DU_NOM.test(nom)) return { ok: false, statut: 400, erreur: 'connecteur requis', detail: 'nommez le connecteur à appeler (« n8n », « gestion »…)' };
  const c = await d.lire(nom);
  if (!c.ok) return { ok: false, statut: 503, erreur: 'connecteur illisible', detail: c.raison };
  if (c.valeur === 'a_relier') {
    return { ok: false, statut: 409, erreur: 'compte à relier',
      detail: `« ${nom} » is an account each person connects, and this person has not connected theirs: the app offers it (\`capacites.connecteur.relier('${nom}')\`)` };
  }
  if (!c.valeur) {
    const n = await d.noms();
    const connus = n.ok ? n.valeur : [];
    return { ok: false, statut: 400, erreur: 'connecteur inconnu', connus,
      detail: connus.length > 0 ? `« ${nom} » n’est pas branché. Connecteurs de cette app : ${connus.join(', ')}.`
        : 'Aucun logiciel n’est branché sur cette app : le propriétaire le branche dans la console vavi (Connecteurs).' };
  }
  let conn = c.valeur;
  if (conn.oauth?.perdue) return { ok: false, statut: 503, erreur: 'connecteur à reconnecter', detail: aReconnecter(nom) };
  const renouveler = async (): Promise<{ readonly ok: false; readonly statut: 503; readonly erreur: string; readonly detail: string } | null> => {
    if (!d.renouveler) return { ok: false, statut: 503, erreur: 'connecteur expiré', detail: `the access of « ${nom} » expired and this server cannot renew it` };
    const r = await d.renouveler(conn).catch((e: unknown) => ({ ok: false as const, perdue: false, raison: String((e as Error)?.message ?? e).slice(0, 160) }));
    if (!r.ok) return { ok: false, statut: 503, erreur: r.perdue ? 'connecteur à reconnecter' : 'connecteur non renouvelé', detail: r.perdue ? aReconnecter(nom) : r.raison };
    conn = r.valeur;
    return null;
  };
  const maintenant = d.maintenant ?? Date.now;
  if (conn.oauth && conn.oauth.expire - MARGE_DU_JETON_MS < maintenant()) {
    const refus = await renouveler();
    if (refus) return refus;
  }
  const u: Issue<string> = demande.aLaBase ? { ok: true, valeur: conn.baseUrl } : urlDeLAppel(conn, typeof demande.chemin === 'string' ? demande.chemin : '');
  if (!u.ok) return { ok: false, statut: 400, erreur: 'chemin refusé', detail: u.raison };
  const methode = METHODES.has(String(demande.methode ?? '').toUpperCase()) ? String(demande.methode).toUpperCase() : 'GET';
  const lu = leCorpsDeLAppel(demande, `vavi-${randomBytes(12).toString('hex')}`);
  if (!lu.ok) return { ok: false, statut: 400, erreur: 'requête refusée', detail: lu.raison };
  const corps = lu.valeur?.corps;
  // Ce que le modèle du connecteur interdit d'écrire (une publicité active) : refusé avant de sortir.
  const garde = MODELES_OAUTH.find((m) => m.nomDansLApp === conn.nom)?.garde;
  const g = garde ? laGardeDesEcritures(garde, methode, typeof demande.chemin === 'string' ? demande.chemin : '', corps) : null;
  if (g && !g.ok) return { ok: false, statut: 400, erreur: 'écriture refusée', detail: g.raison };
  // Un fichier a son propre plafond (celui d'une pièce jointe) ; un JSON ou un texte, le sien.
  const plafond = demande.fichier ? MAX_FICHIER : MAX_REQUETE;
  if (corps !== undefined && corps.length > plafond) return { ok: false, statut: 400, erreur: 'requête trop grosse', detail: demande.fichier ? `un fichier de ${MAX_FICHIER / 1024 / 1024} Mo au plus` : `au plus ${MAX_REQUETE} caractères envoyés` };
  // Les en-têtes que l'appelant pose en plus, pris dans la liste fermée seule, sans retour à la ligne.
  const enPlus: Record<string, string> = {};
  for (const n of ENTETES_D_UN_APPEL) { const v = demande.entetes?.[n]; if (typeof v === 'string' && v && !/[\r\n]/.test(v)) enPlus[n] = v.slice(0, 200); }
  // La question part ; jamais l'identité de qui la pose (ni cookie, ni jeton de l'app).
  const sortir = () => d.sortir(u.valeur, {
    hotesAutorises: [new URL(conn.baseUrl).hostname], methode,
    entetes: { 'content-type': lu.valeur?.type ?? 'application/json', accept: 'application/json', ...enPlus, ...(conn.oauth ? FOURNISSEURS[conn.oauth.fournisseur].entetes : {}), ...entetesDeLAcces(conn.oauth ? ACCES_PAR_DEFAUT : conn.acces, conn.oauth ? conn.oauth.jeton : conn.cle || null) },
    ...(methode !== 'GET' && corps !== undefined ? { corps } : {}),
  }).catch((x: unknown) => ({ ok: false as const, raison: 'injoignable' as const, detail: String((x as Error)?.message ?? x).slice(0, 160) }));
  let r = await sortir();
  // Un jeton refusé avant sa fin annoncée (retiré, tourné) : renouvelé une fois, l'appel rejoué une fois.
  if (conn.oauth && !('raison' in r) && r.statut === 401) {
    const refus = await renouveler();
    if (refus) return refus;
    r = await sortir();
  }
  if ('raison' in r) return { ok: false, statut: r.raison === 'injoignable' ? 502 : 400, erreur: 'appel refusé', detail: r.detail };
  const texte = r.corps.length > MAX_CORPS ? r.corps.slice(0, MAX_CORPS) : r.corps;
  let donnees: unknown;
  try { donnees = JSON.parse(texte); } catch { donnees = undefined; }
  return { ok: true, statut: r.statut, hote: r.hote, corps: texte, repondu: r.ok, ...(donnees !== undefined ? { donnees } : {}), ...(r.entetes ? { entetes: r.entetes } : {}) };
}
