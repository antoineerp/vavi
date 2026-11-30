/**
 * LE PROTOCOLE D'UN AGENT — ce que le code d'un agent peut demander à la plateforme, ligne par ligne, depuis son bac à
 * sable (`le-moteur.ts`) : l'IA, lire, créer, modifier une ligne, appeler un logiciel branché (un connecteur de l'app, par
 * son nom : la plateforme sort, l'agent ne voit jamais ni clé ni jeton ; 28/11), lire ou appeler une adresse publique que
 * l'agent déclare (`agents[].internet`, sans clé ; 29/11), lire toute page publique (`web.lire`, 30/11), envoyer un courriel ou un SMS par le fournisseur du propriétaire, lire le fichier joint à une ligne (son texte, ou l'image donnée à l'IA ; 28/11), ranger un fichier qu'il a
 * fait (un PDF) dans une ligne et le joindre à un courriel (29/11), écrire au journal. Rien d'autre n'existe
 * pour lui : ni réseau, ni disque, ni secret. Chaque demande est relue ici avant d'atteindre une brique ; une forme fausse est un
 * refus dit à l'agent (son code lance alors une erreur lisible), jamais une exception du serveur. PUR.
 *
 * Neuf dans vavi (Antoine, 26/11, « Quatre briques, Claude écrit l'agent »).
 */
import { lireLEnvoi, PIECES_D_UN_COURRIEL, type Envoi, type FichierJoint } from '@/lib/capacites/le-courriel';
import { lireLAppel, lireLeSms, type AppelVocal, type Sms } from '@/lib/capacites/le-sms';
import { lireLaCible, OCTETS_D_UNE_PIECE, type CibleDUnePiece } from '@/lib/capacites/les-pieces-jointes';
import { IMAGES_PAR_APPEL } from '@/lib/capacites/l-ia';
import { lireLaFactureDUneApp, type FactureDUneApp } from '@/lib/vente/la-facture-d-une-app';
import { lireLaDemandeDeVoix, type DemandeDeVoix } from '@/lib/capacites/la-voix';
import { leFormat, PLANS_AU_PLUS, TEXTE_PAR_PLAN, type FormatDeVideo } from '@/lib/capacites/le-montage';
import { lireLaPreparation, type Preparation } from '@/lib/demarchage/la-file-a-valider';
import type { PageLue } from './la-page-lue';
import type { DemandeMcp, OutilMcp, ResultatMcp } from '@/lib/connecteurs/le-client-mcp';

export type Issue<T> = { readonly lu: true; readonly valeur: T } | { readonly lu: false; readonly pourquoi: string };

/** Ce que la plateforme branche derrière le protocole : la base sous les règles d'accès, l'IA du propriétaire. */
export interface Briques {
  ia(d: { readonly prompt: string; readonly system: string | null; readonly maxTokens: number; readonly schema: Readonly<Record<string, unknown>> | null;
    /** Les images jointes à des lignes, montrées au modèle (une photo de ticket, un bon scanné). */
    readonly images: readonly CibleDUnePiece[] }): Promise<Issue<unknown>>;
  lire(table: string, egal: Readonly<Record<string, unknown>>, limite: number): Promise<Issue<readonly unknown[]>>;
  creer(table: string, valeurs: Readonly<Record<string, unknown>>): Promise<Issue<string>>;
  modifier(table: string, id: string, valeurs: Readonly<Record<string, unknown>>): Promise<Issue<null>>;
  /** Un connecteur de l'app, appelé par son nom ; la réponse du service (même un 4xx), ou le refus de la plateforme. */
  connecteur(nom: string, d: DemandeAUnConnecteur): Promise<Issue<ReponseDUnConnecteur>>;
  /**
   * Par le fournisseur du propriétaire (jamais appelé pendant un essai : le protocole rend `simule`), avec ses pièces : le
   * fichier d'une ligne que ce compte voit, ou un fichier fait par l'agent (un PDF), en base64.
   */
  courriel(e: Envoi, pieces: readonly PieceDUnCourriel[], service: boolean): Promise<Issue<EnvoiFait>>;
  /** Un message rangé dans la file « À valider » de la console : le propriétaire le relit et l'envoie (29/11). */
  preparer(p: Preparation): Promise<Issue<string>>;
  /** Range un fichier fait par l'agent (un PDF) dans le champ `fichier` d'une ligne, sous les règles d'accès (29/11). */
  joindre(c: CibleDUnePiece, f: { readonly nom: string; readonly type: string; readonly octets: Uint8Array }): Promise<Issue<FichierJoindu>>;
  sms(s: Sms, service: boolean): Promise<Issue<EnvoiFait>>;
  /** Un appel téléphonique depuis le numéro Twilio du propriétaire, qui lit le texte au décroché (29/11). */
  appel(v: AppelVocal, service: boolean): Promise<Issue<EnvoiFait>>;
  /** Le fichier joint à une ligne que ce compte voit : son texte lu, ou `image` (à passer à l'IA). */
  fichier(c: CibleDUnePiece): Promise<Issue<FichierLu>>;
  /** Les comptes de l'app qui ont relié ce connecteur (leur boîte, leur agenda…), pour les traiter un à un (`pour`). */
  comptes(nom: string): Promise<Issue<readonly string[]>>;
  /**
   * Un serveur MCP branché comme connecteur (30/11) : ses outils, ou l'appel d'un outil ; pendant un essai, seul un outil
   * en lecture seule est appelé (`le-client-mcp.ts`).
   */
  mcp(nom: string, d: DemandeMcp, pour: string | null): Promise<Issue<readonly OutilMcp[] | ResultatMcp>>;
  /** Le XML Factur-X d'une facture que l'agent décrit, le vendeur lu d'app.json ; ou le refus qui nomme ce qui manque (29/11). */
  facture(f: FactureDUneApp, pdf: Uint8Array | null): Promise<Issue<FactureFaite>>;
  /** Une adresse publique que l'agent déclare (`agents[].internet`), sans clé, par la porte de sortie (29/11). */
  web(d: DemandeAuWeb): Promise<Issue<ReponseDUnConnecteur>>;
  /** N'importe quelle page publique, en GET, robots.txt suivi, une page par seconde par site (`la-page-lue.ts`, 30/11). */
  page(url: string): Promise<Issue<PageLue>>;
  /** Un texte dit par une voix libre qui tourne sur le serveur de vavi (`la-voix.ts`) : un MP3 (29/11). */
  voix(d: DemandeDeVoix): Promise<Issue<FichierFait>>;
  /** Des photos, un texte par photo et une voix, montés sur le serveur en MP4 (`le-montage.ts`, 29/11). */
  video(d: DemandeDeVideo): Promise<Issue<FichierFait>>;
}

/** Un fichier que la plateforme a fait pour l'agent (une voix, une vidéo), en base64 : il se range, se joint, s'envoie. */
export interface FichierFait { readonly nom: string; readonly type: string; readonly contenu: string; readonly secondes: number }
export interface DemandeDeVideo {
  readonly format: FormatDeVideo; readonly nom: string;
  /** Chaque plan : une image d'une ligne (son champ `image` ou `fichier`), ou les octets d'une image que l'agent a. */
  readonly plans: readonly { readonly image: CibleDUnePiece | Uint8Array; readonly texte: string | null; readonly secondes: number | null }[];
  /** La voix : un texte à dire, un fichier audio que l'agent a (un MP3 de `ctx.voix.dire`), ou aucune. */
  readonly voix: DemandeDeVoix | Uint8Array | null;
}

/** Le XML Factur-X ; avec le PDF de l'agent, la facture hybride (PDF/A-3 qui porte ce XML), en base64 (29/11). */
export interface FactureFaite { readonly numero: string; readonly xml: string; readonly pdf?: string }

export interface DemandeAuWeb {
  readonly url: string; readonly methode: DemandeAUnConnecteur['methode'];
  readonly entetes: Readonly<Record<string, string>>; readonly corps: string | null;
}
/**
 * Les en-têtes qu'un agent pose lui-même : ceux d'une lecture ou d'un envoi ordinaire. Jamais `authorization`, `cookie`
 * ni une clé : un service à clé est un connecteur (la clé reste chez vavi, l'agent ne la voit jamais).
 */
export const ENTETES_PERMIS = new Set(['accept', 'accept-language', 'content-type', 'if-none-match', 'if-modified-since']);

/** Un message préparé : il attend le propriétaire dans la console (« À valider »). */
export interface MessagePrepare { readonly a_valider: true; readonly id: string | null; readonly simule?: true }

export interface EnvoiFait {
  readonly envoye: boolean; readonly id: string | null;
  /** Les adresses de la liste d'opposition de l'app, à qui rien n'est parti (29/11). */
  readonly opposees?: readonly string[];
  /** Pendant un essai : rien n'est parti. */
  readonly simule?: true;
}
export type PieceDUnCourriel = { readonly ligne: CibleDUnePiece } | { readonly fichier: FichierJoint };
export interface FichierJoindu { readonly nom: string; readonly type: string | null; readonly taille: number; readonly simule?: true }
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;
const NOM_DE_FICHIER = /^[^\\/\u0000-\u001f]{1,120}$/;
/** Les octets d'un base64 (sans le décoder). PUR. */
const octetsDuBase64 = (b: string): number => Math.floor((b.length * 3) / 4) - (b.endsWith('==') ? 2 : b.endsWith('=') ? 1 : 0);
/** Un fichier fait par l'agent, relu : un nom, un type, un contenu base64 non vide. PUR. */
function lireUnFichierFait(x: unknown, max: number): Issue<FichierJoint> {
  const o = objet(x) ? x : {};
  const nom = typeof o.nom === 'string' ? o.nom.trim() : '';
  if (!NOM_DE_FICHIER.test(nom)) return refus('the file needs a `nom` (« devis-2026-014.pdf »), 120 characters at most, without « / »');
  const type = typeof o.type === 'string' && /^[a-z]+\/[a-z0-9.+-]+$/i.test(o.type) ? o.type.toLowerCase() : /\.pdf$/i.test(nom) ? 'application/pdf' : 'application/octet-stream';
  const contenu = typeof o.contenu === 'string' ? o.contenu.replace(/\s+/g, '') : '';
  if (!contenu || contenu.length % 4 !== 0 || !BASE64.test(contenu)) return refus('the file `contenu` is its bytes (a Uint8Array, an ArrayBuffer, or base64)');
  if (octetsDuBase64(contenu) > max) return refus(`the file weighs more than ${Math.round(max / 1024 / 1024)} MB`);
  return { lu: true, valeur: { nom, type, contenu } };
}

export interface FichierLu { readonly nom: string; readonly type: string | null; readonly nature: string; readonly texte: string | null; readonly image: boolean }

export interface DemandeAUnConnecteur {
  readonly chemin: string; readonly methode: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; readonly requete: unknown;
  /** Le type d'un corps texte (« application/xml ») ; un fichier envoyé en formulaire (29/11). */
  readonly type?: string | null;
  readonly fichier?: { readonly champ: string; readonly nom: string; readonly type: string; readonly octets: Uint8Array } | null;
  /** Le compte de l'app pour qui l'agent appelle (le compte qu'il a relié) ; absent : celui pour qui l'agent tourne. */
  readonly pour: string | null;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export interface ReponseDUnConnecteur { readonly ok: boolean; readonly statut: number; readonly donnees?: unknown; readonly corps: string; readonly simule?: true }
const METHODES = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);

export const BORNES = { operations: 500, journal: 200, ligneDuJournal: 500, limite: 1000, texte: 200_000, envois: 100 } as const;

/**
 * `essai` (`try_agent`, sur une copie de la base) : UNE règle pour tout geste qui sort de vavi (un connecteur, un courriel, un
 * SMS) — les lectures partent, une écriture est dite au journal et rend `simule`, jamais envoyée.
 */
export interface Compteurs { operations: number; ia: number; envois: number; readonly journal: string[]; readonly essai: boolean }
export const nouveauxCompteurs = (essai = false): Compteurs => ({ operations: 0, ia: 0, envois: 0, journal: [], essai });

/** Ce qu'un geste qui sort rend pendant un essai, sans être parti. */
export const SIMULE = { ok: true, statut: 0, corps: '', simule: true } as const;
/** Un courriel ou un SMS pendant un essai : la même règle, la forme d'un envoi. */
export const ENVOI_SIMULE: EnvoiFait = { envoye: false, id: null, simule: true };

const IDENTIFIANT = /^[a-z][a-z0-9_]{0,62}$/;
const objet = (x: unknown): x is Record<string, unknown> => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
const refus = (pourquoi: string): Issue<never> => ({ lu: false, pourquoi });

/** Une ligne du journal, bornée ; au-delà de la borne, la dernière ligne le dit. */
export function inscrire(c: Compteurs, texte: string): void {
  if (c.journal.length > BORNES.journal) return;
  c.journal.push(c.journal.length === BORNES.journal ? `(journal arrêté à ${BORNES.journal} lignes)` : texte.slice(0, BORNES.ligneDuJournal));
}

/** Une demande de l'agent, relue puis passée à sa brique. */
export async function executer(op: unknown, args: unknown, b: Briques, c: Compteurs): Promise<Issue<unknown>> {
  if (++c.operations > BORNES.operations) return refus(`an agent makes at most ${BORNES.operations} requests per run`);
  const a = objet(args) ? args : {};
  const table = typeof a.table === 'string' ? a.table : '';
  switch (op) {
    case 'journal':
      inscrire(c, String(a.texte ?? ''));
      return { lu: true, valeur: null };
    case 'ia': {
      const prompt = typeof a.prompt === 'string' ? a.prompt : '';
      if (!prompt.trim()) return refus('ia: the prompt is empty');
      const system = typeof a.system === 'string' && a.system.trim() ? a.system : null;
      if (prompt.length + (system?.length ?? 0) > BORNES.texte) return refus(`ia: at most ${BORNES.texte} characters`);
      const schema = a.schema === undefined || a.schema === null ? null : a.schema;
      if (schema !== null && (!objet(schema) || schema.type !== 'object' || !objet(schema.properties))) return refus('ia.donnee: the schema is a JSON Schema of an object ({ type: "object", properties: {…} })');
      const brutes = a.images === undefined || a.images === null ? [] : Array.isArray(a.images) ? a.images : null;
      if (!brutes || brutes.length > IMAGES_PAR_APPEL) return refus(`ia: \`images\` is a list of at most ${IMAGES_PAR_APPEL} { table, id, colonne } (a file field of a row)`);
      const images: CibleDUnePiece[] = [];
      for (const x of brutes) {
        const cible = lireLaCible(x);
        if (!cible.lu) return refus(`ia.images: ${cible.pourquoi}`);
        images.push(cible.valeur);
      }
      c.ia++;
      return b.ia({ prompt, system, maxTokens: Math.min(Math.max(Number(a.maxTokens) || 2048, 256), 8000), schema: schema as Record<string, unknown> | null, images });
    }
    case 'lire': {
      if (!IDENTIFIANT.test(table)) return refus('base.lire: name a table of app.json');
      if (a.egal !== undefined && !objet(a.egal)) return refus('base.lire: `egal` is an object { champ: valeur }');
      const limite = Math.min(Math.max(Math.trunc(Number(a.limite) || BORNES.limite), 1), BORNES.limite);
      return b.lire(table, (a.egal as Record<string, unknown> | undefined) ?? {}, limite);
    }
    case 'creer':
      if (!IDENTIFIANT.test(table)) return refus('base.creer: name a table of app.json');
      if (!objet(a.valeurs)) return refus('base.creer: the values are an object { champ: valeur }');
      return b.creer(table, a.valeurs);
    case 'modifier':
      if (!IDENTIFIANT.test(table)) return refus('base.modifier: name a table of app.json');
      if (typeof a.id !== 'string' || !a.id) return refus('base.modifier: give the id of the row');
      if (!objet(a.valeurs)) return refus('base.modifier: the values are an object { champ: valeur }');
      return b.modifier(table, a.id, a.valeurs);
    case 'connecteur': {
      const nom = typeof a.nom === 'string' ? a.nom.toLowerCase().trim() : '';
      if (!IDENTIFIANT.test(nom)) return refus('connecteur.appeler: name a connector of the app (« gmail », « n8n »…)');
      const chemin = typeof a.chemin === 'string' ? a.chemin : '';
      const methode = (typeof a.methode === 'string' ? a.methode.toUpperCase() : 'GET') as DemandeAUnConnecteur['methode'];
      if (!METHODES.has(methode)) return refus(`connecteur.appeler: the method is one of ${[...METHODES].join(', ')}`);
      const pour = a.pour === undefined || a.pour === null ? null : typeof a.pour === 'string' && UUID.test(a.pour) ? a.pour : '';
      if (pour === '') return refus('connecteur.appeler: `pour` is the id of an account of the app (from ctx.connecteur.comptes)');
      const type = a.type === undefined || a.type === null ? null : typeof a.type === 'string' ? a.type : '';
      if (type === '') return refus('connecteur.appeler: `type` is the content type of a text `requete` (« application/xml »)');
      let fichier: DemandeAUnConnecteur['fichier'] = null;
      if (a.fichier !== undefined && a.fichier !== null) {
        const f = lireUnFichierFait(a.fichier, OCTETS_D_UNE_PIECE);
        if (!f.lu) return refus(`connecteur.appeler: ${f.pourquoi}`);
        const champ = objet(a.fichier) && typeof a.fichier.champ === 'string' ? a.fichier.champ : 'file';
        fichier = { champ, nom: f.valeur.nom, type: f.valeur.type, octets: new Uint8Array(Buffer.from(f.valeur.contenu, 'base64')) };
      }
      const r = c.essai && methode !== 'GET' ? { lu: true as const, valeur: SIMULE } : await b.connecteur(nom, { chemin, methode, requete: a.requete ?? null, pour, type, fichier });
      // Chaque appel au journal : le propriétaire voit ce que son agent a demandé à ses logiciels.
      inscrire(c, `connecteur ${nom}${pour ? ` (for ${pour.slice(0, 8)})` : ''} ${methode} ${chemin.slice(0, 120)} → ${r.lu ? `${r.valeur.simule ? 'not sent (try)' : r.valeur.statut}` : r.pourquoi}`);
      return r;
    }
    case 'courriel':
    case 'sms': {
      if (++c.envois > BORNES.envois) return refus(`an agent sends at most ${BORNES.envois} emails, SMS or calls per run`);
      const lu = op === 'courriel' ? lireLEnvoi({ to: a.a, subject: a.sujet, text: a.texte }) : lireLeSms({ to: a.a, body: a.texte });
      if (!lu.lu) return refus(`${op}.envoyer: ${lu.pourquoi}`);
      const brutes = op === 'sms' || a.pieces === undefined || a.pieces === null ? [] : Array.isArray(a.pieces) ? a.pieces : null;
      if (!brutes || brutes.length > PIECES_D_UN_COURRIEL.nombre) return refus(`courriel.envoyer: \`pieces\` is a list of at most ${PIECES_D_UN_COURRIEL.nombre} files: { table, id, colonne } (the file of a row) or { nom, contenu } (a file the agent made)`);
      const pieces: PieceDUnCourriel[] = [];
      for (const x of brutes) {
        const ligne = objet(x) && 'table' in x ? lireLaCible(x) : null;
        if (ligne && !ligne.lu) return refus(`courriel.pieces: ${ligne.pourquoi}`);
        if (ligne?.lu) { pieces.push({ ligne: ligne.valeur }); continue; }
        const f = lireUnFichierFait(x, PIECES_D_UN_COURRIEL.octets);
        if (!f.lu) return refus(`courriel.pieces: ${f.pourquoi}`);
        pieces.push({ fichier: f.valeur });
      }
      // Un service rendu (une facture, une confirmation) : ni lien de désinscription ni liste d'opposition (`lib/demarchage`).
      const service = a.service === true;
      const r: Issue<EnvoiFait> = c.essai ? { lu: true, valeur: ENVOI_SIMULE } : op === 'courriel' ? await b.courriel(lu.valeur as Envoi, pieces, service) : await b.sms(lu.valeur as Sms, service);
      const qui = op === 'courriel' ? (lu.valeur as Envoi).a.join(', ') : (lu.valeur as Sms).a;
      // Chaque envoi au journal : le propriétaire voit à qui son agent a écrit.
      inscrire(c, `${op} → ${qui.slice(0, 200)}${pieces.length ? ` (${pieces.length} file${pieces.length > 1 ? 's' : ''})` : ''} : ${r.lu ? (r.valeur.simule ? 'not sent (try)' : 'sent') : r.pourquoi}`);
      return r;
    }
    case 'appel': {
      if (++c.envois > BORNES.envois) return refus(`an agent sends at most ${BORNES.envois} emails, SMS or calls per run`);
      const lu = lireLAppel({ to: a.a, body: a.texte, langue: a.langue });
      if (!lu.lu) return refus(`telephone.appeler: ${lu.pourquoi}`);
      const r: Issue<EnvoiFait> = c.essai ? { lu: true, valeur: ENVOI_SIMULE } : await b.appel(lu.valeur, a.service === true);
      inscrire(c, `appel → ${lu.valeur.a} (${lu.valeur.langue}, ${lu.valeur.texte.length} characters read) : ${r.lu ? (r.valeur.simule ? 'not called (try)' : 'called') : r.pourquoi}`);
      return r;
    }
    case 'preparer_courriel':
    case 'preparer_sms': {
      if (++c.envois > BORNES.envois) return refus(`an agent prepares or sends at most ${BORNES.envois} messages per run`);
      const canal = op === 'preparer_courriel' ? 'courriel' : 'sms';
      const p = lireLaPreparation(canal, a);
      if (!p.lu) return p;
      const r: Issue<MessagePrepare> = c.essai ? { lu: true, valeur: { a_valider: true, id: null, simule: true } } : await b.preparer(p.valeur).then((x) => (x.lu ? { lu: true as const, valeur: { a_valider: true as const, id: x.valeur } } : x));
      inscrire(c, `${canal} prepared for ${p.valeur.a.slice(0, 120)} : ${r.lu ? (r.valeur.simule ? 'not stored (try)' : 'waits in « À valider »') : r.pourquoi}`);
      return r;
    }
    case 'fichier': {
      const cible = lireLaCible(a);
      if (!cible.lu) return refus(`fichier.lire: ${cible.pourquoi}`);
      return b.fichier(cible.valeur);
    }
    case 'web': {
      let url: URL | null = null;
      try { url = typeof a.url === 'string' ? new URL(a.url) : null; } catch { url = null; }
      if (!url || url.protocol !== 'https:') return refus('web.appeler: give a full https:// address of a host the agent declares in app.json (`agents[].internet`)');
      const methode = (typeof a.methode === 'string' ? a.methode.toUpperCase() : 'GET') as DemandeAUnConnecteur['methode'];
      if (!METHODES.has(methode)) return refus(`web.appeler: the method is one of ${[...METHODES].join(', ')}`);
      if (a.entetes !== undefined && a.entetes !== null && !objet(a.entetes)) return refus('web.appeler: `entetes` is an object { nom: valeur }');
      const entetes: Record<string, string> = {};
      for (const [k, v] of Object.entries((a.entetes as Record<string, unknown> | null | undefined) ?? {})) {
        if (!ENTETES_PERMIS.has(k.toLowerCase())) return refus(`web.appeler: the header « ${k} » is not allowed (only ${[...ENTETES_PERMIS].join(', ')}); a service that needs a key is a connector, plugged in by the owner in the vavi console (Connectors)`);
        entetes[k.toLowerCase()] = String(v).slice(0, 500);
      }
      const requete = a.requete === undefined || a.requete === null ? null : a.requete;
      const corps = requete === null ? null : typeof requete === 'string' ? requete : JSON.stringify(requete);
      if (corps !== null && corps.length > BORNES.texte) return refus(`web.appeler: at most ${BORNES.texte} characters sent`);
      if (corps !== null && typeof requete !== 'string' && !entetes['content-type']) entetes['content-type'] = 'application/json';
      const r = c.essai && methode !== 'GET' ? { lu: true as const, valeur: SIMULE } : await b.web({ url: url.toString(), methode, entetes, corps: methode === 'GET' ? null : corps });
      // Chaque appel au journal : le propriétaire voit où son agent est allé.
      inscrire(c, `web ${methode} ${url.toString().slice(0, 160)} → ${r.lu ? `${r.valeur.simule ? 'not sent (try)' : r.valeur.statut}` : r.pourquoi}`);
      return r;
    }
    case 'page': {
      // Toute page publique, sans liste : une adresse http:// est RÉPARÉE en https:// (la porte ne sort qu'en https), dit au journal.
      let url: URL | null = null;
      try { url = typeof a.url === 'string' ? new URL(a.url.trim().replace(/^http:\/\//i, 'https://')) : null; } catch { url = null; }
      if (!url || url.protocol !== 'https:') return refus('web.lire: give the full address of a public page (« https://www.exemple.fr/contact »)');
      const r = await b.page(url.toString());
      inscrire(c, `web lire ${url.toString().slice(0, 160)} → ${r.lu ? `${r.valeur.statut}, ${r.valeur.courriels.length} email${r.valeur.courriels.length > 1 ? 's' : ''}` : r.pourquoi}`);
      return r;
    }
    case 'joindre': {
      const cible = lireLaCible(a);
      if (!cible.lu) return refus(`fichier.joindre: ${cible.pourquoi}`);
      const f = lireUnFichierFait(a.fichier, OCTETS_D_UNE_PIECE);
      if (!f.lu) return refus(`fichier.joindre: ${f.pourquoi}`);
      const taille = octetsDuBase64(f.valeur.contenu);
      // Pendant un essai, la ligne est celle d'une copie : rien n'est rangé, le fichier fait est seulement relu.
      const r: Issue<FichierJoindu> = c.essai ? { lu: true, valeur: { nom: f.valeur.nom, type: f.valeur.type, taille, simule: true } }
        : await b.joindre(cible.valeur, { nom: f.valeur.nom, type: f.valeur.type, octets: new Uint8Array(Buffer.from(f.valeur.contenu, 'base64')) });
      inscrire(c, `fichier ${f.valeur.nom} (${Math.ceil(taille / 1024)} KB) → ${cible.valeur.table} ${cible.valeur.id.slice(0, 8)} ${cible.valeur.colonne} : ${r.lu ? (r.valeur.simule ? 'not saved (try)' : 'saved') : r.pourquoi}`);
      return r;
    }
    case 'facture': {
      const f = lireLaFactureDUneApp(a.facture);
      if (!f.lu) return refus(`facture.electronique: ${f.pourquoi}`);
      let pdf: Uint8Array | null = null;
      if (a.pdf !== undefined && a.pdf !== null) {
        const p = lireUnFichierFait(objet(a.pdf) ? { nom: 'facture.pdf', ...a.pdf } : a.pdf, OCTETS_D_UNE_PIECE);
        if (!p.lu) return refus(`facture.electronique: pdf: ${p.pourquoi}`);
        pdf = new Uint8Array(Buffer.from(p.valeur.contenu, 'base64'));
      }
      const r = await b.facture(f.valeur, pdf);
      const fait = r.lu ? (r.valeur.pdf ? `Factur-X PDF/A-3 ready (${Math.round((r.valeur.pdf.length * 0.75) / 1024)} KB, XML inside)` : 'Factur-X XML ready') : r.pourquoi;
      inscrire(c, `facture ${f.valeur.numero} → ${fait}`);
      return r;
    }
    case 'voix': {
      const d = lireLaDemandeDeVoix(a);
      if (!d.lu) return d;
      const r = await b.voix(d.valeur);
      inscrire(c, `voix ${d.valeur.langue} ${d.valeur.timbre} (${d.valeur.texte.length} characters) → ${r.lu ? `${r.valeur.nom}, ${r.valeur.secondes} s` : r.pourquoi}`);
      return r;
    }
    case 'video': {
      const d = lireLaDemandeDeVideo(a);
      if (!d.lu) return d;
      const r = await b.video(d.valeur);
      inscrire(c, `video ${d.valeur.format}, ${d.valeur.plans.length} image${d.valeur.plans.length > 1 ? 's' : ''}${d.valeur.voix ? ', with a voice' : ''} → ${r.lu ? `${r.valeur.nom}, ${r.valeur.secondes} s, ${Math.ceil((r.valeur.contenu.length * 0.75) / 1024)} KB` : r.pourquoi}`);
      return r;
    }
    case 'mcp': {
      const nom = typeof a.nom === 'string' ? a.nom.toLowerCase().trim() : '';
      const quoi = a.outil === undefined ? 'connecteur.outils' : 'connecteur.outil';
      if (!IDENTIFIANT.test(nom)) return refus(`${quoi}: name a connector of the app, the MCP server the owner plugged in`);
      const pour = a.pour === undefined || a.pour === null ? null : typeof a.pour === 'string' && UUID.test(a.pour) ? a.pour : '';
      if (pour === '') return refus(`${quoi}: \`pour\` is the id of an account of the app (from ctx.connecteur.comptes)`);
      let d: DemandeMcp = { action: 'outils' };
      if (a.outil !== undefined) {
        if (typeof a.outil !== 'string' || !a.outil.trim()) return refus('connecteur.outil: name the tool (from ctx.connecteur.outils)');
        const args = a.arguments === undefined || a.arguments === null ? {} : a.arguments;
        if (!objet(args)) return refus('connecteur.outil: the arguments are an object, as the tool\'s schema says');
        if (JSON.stringify(args).length > BORNES.texte) return refus(`connecteur.outil: at most ${BORNES.texte} characters of arguments`);
        d = { action: 'appeler', outil: a.outil.trim(), arguments: args, essai: c.essai };
      }
      const r = await b.mcp(nom, d, pour);
      inscrire(c, `mcp ${nom}${pour ? ` (for ${pour.slice(0, 8)})` : ''} ${d.action === 'outils' ? 'tools' : d.outil} → ${!r.lu ? r.pourquoi : Array.isArray(r.valeur) ? `${r.valeur.length} tools` : (r.valeur as ResultatMcp).simule ? 'not called (try: the tool may write)' : (r.valeur as ResultatMcp).erreur ? 'tool error' : 'ok'}`);
      return r;
    }
    case 'comptes': {
      const nom = typeof a.nom === 'string' ? a.nom.toLowerCase().trim() : '';
      if (!IDENTIFIANT.test(nom)) return refus('connecteur.comptes: name a connector of the app (« gmail »…)');
      return b.comptes(nom);
    }
    default:
      return refus(`unknown request ${String(op)}`);
  }
}

/** PURE — la demande d'une vidéo, relue : le format réparé (« reel », « square »), chaque plan, la voix. */
export function lireLaDemandeDeVideo(a: Record<string, unknown>): Issue<DemandeDeVideo> {
  const format = leFormat(a.format);
  if (!format) return refus('video.monter: `format` is « vertical » (Reels, Stories), « carre » or « paysage »');
  const brutes = Array.isArray(a.plans) ? a.plans : null;
  if (!brutes || brutes.length === 0 || brutes.length > PLANS_AU_PLUS) return refus(`video.monter: \`plans\` is a list of 1 to ${PLANS_AU_PLUS} shots { image, texte, secondes }`);
  const plans: DemandeDeVideo['plans'][number][] = [];
  for (const [i, x] of brutes.entries()) {
    const p = objet(x) ? x : {};
    const ou = `video.plans[${i}]`;
    let image: CibleDUnePiece | Uint8Array;
    if (objet(p.image) && 'table' in p.image) {
      const cible = lireLaCible(p.image);
      if (!cible.lu) return refus(`${ou}.image: ${cible.pourquoi}`);
      image = cible.valeur;
    } else {
      const f = lireUnFichierFait(objet(p.image) ? { ...p.image, nom: 'image' } : p.image, OCTETS_D_UNE_PIECE);
      if (!f.lu) return refus(`${ou}.image: the image of a row { table, id, colonne }, or its bytes (${f.pourquoi})`);
      image = new Uint8Array(Buffer.from(f.valeur.contenu, 'base64'));
    }
    if (p.texte !== undefined && p.texte !== null && typeof p.texte !== 'string') return refus(`${ou}.texte: a text shown on the image`);
    const texte = typeof p.texte === 'string' && p.texte.trim() ? p.texte.replace(/\s+/g, ' ').trim() : null;
    if (texte && texte.length > TEXTE_PAR_PLAN) return refus(`${ou}.texte: ${TEXTE_PAR_PLAN} characters at most on one image; split it over two shots`);
    const s = p.secondes === undefined || p.secondes === null ? null : Number(p.secondes);
    plans.push({ image, texte, secondes: s !== null && Number.isFinite(s) ? Math.min(Math.max(s, 1), 20) : null });
  }
  let voix: DemandeDeVideo['voix'] = null;
  if (a.voix !== undefined && a.voix !== null) {
    if (objet(a.voix) && typeof a.voix.texte === 'string') {
      const v = lireLaDemandeDeVoix(a.voix);
      if (!v.lu) return refus(`video.voix: ${v.pourquoi.replace(/^voix\.dire: /, '')}`);
      voix = v.valeur;
    } else {
      const f = lireUnFichierFait(objet(a.voix) ? { ...a.voix, nom: 'voix.mp3' } : a.voix, OCTETS_D_UNE_PIECE);
      if (!f.lu) return refus(`video.voix: { texte, langue, voix } to say, or the audio file ctx.voix.dire returned (${f.pourquoi})`);
      voix = new Uint8Array(Buffer.from(f.valeur.contenu, 'base64'));
    }
  }
  const nom = typeof a.nom === 'string' && NOM_DE_FICHIER.test(a.nom.trim()) ? a.nom.trim().replace(/(\.mp4)?$/i, '.mp4') : 'video.mp4';
  return { lu: true, valeur: { format, plans, voix, nom } };
}
