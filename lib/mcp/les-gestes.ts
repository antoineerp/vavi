/**
 * LES GESTES DES OUTILS — ce que chaque outil du serveur MCP fait, sur les projets du compte qui appelle.
 *
 * Chaque geste rend un FAIT (`{ ok: true, ... }`) ou un REFUS de la liste fermée (`lib/consignes/refus.ts`) qui dit ce qui
 * le lèverait. Aucun geste ne modifie un fichier de Claude (règle 4) : il l'écrit tel quel, ou il refuse. Les garde-fous
 * tenus ici sont ceux du cahier « Garde-fous de Claude dans vavi » (24/11) :
 *   - on n'écrit que sur un chantier ouvert, et sur la version lue (empreinte par fichier) : jamais par-dessus un autre ;
 *   - app.json ne s'écrit que par `configure_backend`, qui pose la base d'abord ; le figé ne s'écrit jamais ;
 *   - aucune clé secrète dans le code ni dans le build ; aucun paquet hors du gabarit ;
 *   - on ne publie que le build vert de l'arbre courant.
 * Les dépendances (base, magasin, build) sont passées : les essais jouent les gestes sans réseau.
 */
import { lesLignesChangees } from '@/lib/projets/les-notes-changees';
import { CE_QUE_DIT_CHAQUE_DEFAUT, laConsigneDeRangement, lesNotesARanger, RUBRIQUES_DES_NOTES } from './les-notes-a-ranger';
import { laFicheAilleurs } from './l-adresse';
import { LE_PLAN_PAS_A_PAS } from '@/lib/resultats/le-plan';
import { laConsoleDuProjet, laValidationGoogle, unReglage } from '@/lib/consignes/la-console';
import { lesComptesDeLApp } from '@/lib/comptes-a-creer/les-besoins';
import { FOURNISSEURS_CONNUS, RETOUR_DE_LA_LIAISON, secretDuClient } from '@/lib/connecteurs/l-autorisation';
import { lAdresseDeLApp } from '@/lib/publication/les-adresses-des-apps';
import { derive } from '@/squelette/poser';
import { lesFonctionsPasEncoreServies, ceQueClaudeEnFait } from '@/squelette/les-types-des-tables';
import { estFige, CHEMINS_MONTRES, POSES_PAR_UN_OUTIL } from '@/squelette/registre';
import { lireCeQueClaudeEnvoie, type Manifeste } from '@/lib/backend/app/manifeste';
import { lesPolicesRemplacees } from '@/lib/backend/fige/polices';
import { EXEMPLE_D_APP_JSON_TEXTE, EXEMPLE_DE_BOUTIQUE_TEXTE, LE_PANIER_EN_UNE_LIGNE } from '@/lib/backend/app/l-exemple-d-app-json';
import { poserLaBase, type AppelDeLaBase } from '@/lib/relais/poser-la-base';
import type { Projets, Projet } from '@/lib/projets/les-projets';
import { empreinteDuFichier } from '@/lib/projets/les-empreintes';
import { MINUTES_DU_VERROU } from '@/lib/projets/le-sql-des-projets';
import type { Construction } from '@/lib/atelier/construire';
import type { Magasin } from '@/lib/publication/le-magasin';
import type { PreRendu } from '@/lib/seo/le-pre-rendu';
import type { MouvementDeLaPage } from '@/lib/seo/le-mouvement';
import { publierLeDist, racineDuBuild } from '@/lib/publication/publier';
import { refuser, suiteDeRefus, paquetInconnu, uneErreurMasquee, BUILDS_ROUGES_AVANT_L_ARRET, ARRETER_APRES_LES_ROUGES, type Refus } from '@/lib/consignes';
import { estUnFichierDEnvironnement, unSecretDans } from './les-secrets';
import { connecteurDuSecret, PREFIXE_DU_SECRET } from '@/lib/connecteurs/les-connecteurs';
import { PREFIXE_DU_CALENDRIER } from '@/lib/calendriers/les-calendriers';
import { CHEMIN_DU_GABARIT, garderLeGabaritCourant, lArbreLu, laVersionFixee, leFichierDuGabarit } from '@/lib/projets/le-gabarit-du-projet';
import { leGabaritCourant } from '@/squelette/registre';
import { revenirA } from '@/lib/versions/revenir';
import type { LecturesDeLaVue } from './les-gestes-de-la-vue';
import { leGuideAvantLeProjet, leGuideDeDesign, lesEcartsDeLAccueil, type MesureVue } from '@/lib/design/le-guide';
import { ceQuiTrahitLaPage, leDessinDeLaPage, leLogoDeLaPage, type ReleveVu } from '@/lib/design/ce-qui-trahit-la-page';
import { lesLiensMorts } from '@/squelette/les-liens';
import { lesEcartsDeDroit } from '@/squelette/les-droits-des-pages';
import { lesPagesSansDescription } from '@/squelette/les-descriptions';
import { lOrdreDuMenu, lesPagesPubliques, lesPagesQuiManquent } from '@/squelette/le-nombre-de-pages';
import { lesTablesSansExemple } from '@/squelette/les-tables-sans-exemple';
import type { EcranDuParcours, Etape as EtapeDuParcours, Parcours, Photo } from '@/lib/parcours/le-parcours';
import { CHEMIN_DU_CAHIER, leBilan, lireLeCahier, type CahierLu } from '@/lib/parcours/le-cahier';
import { laCouverture, lesGestesDeclares, type GesteDeclare } from '@/lib/parcours/la-couverture';
import { APPAREILS, cleDuKit, laLocaleDApple, leZipDuKit, lesEtapesDuKit, relireLesFiches, type Appareil } from '@/lib/app-store/la-fiche';
import { jouerLaRecette, leDernierPassage } from './la-recette';
import { CHEMIN_DES_IMAGES, CleDeLaBanqueRefusee, QuotaDeLaBanqueAtteint, lireLesImages, poserLesImages, type Banque, type DemandeDImage } from '@/lib/images/la-banque';
import { REPRISES_MAX, reprendreLesImages } from '@/lib/images/la-reprise';
import { TAILLE_MAX_D_UNE_PHOTO } from '@/lib/images/la-photo-fournie';
import { CHEMIN_DU_REFERENCEMENT, avecLesPagesReglees } from '@/lib/contenus/le-contenu';
import { CHEMIN_DES_VIDEOS, TAILLE_MAX_D_UNE_VIDEO, VIDEOS_MAX, avecLeFichierDeLaVideo, avecLesVideosDeclarees, estUnMov, laCleDeLaVideo, leFichierDeLaVideo, leFormatDUneVideo, lireLesVideos } from '@/lib/images/la-video';
import { fetchSortantEnOctets, type Resolveur } from '@/lib/connecteurs/la-sortie';
import { OCTETS_D_UNE_PIECE, type CibleDUnePiece } from '@/lib/capacites/les-pieces-jointes';
import { leGenreDuFichier, leNomEtLeType } from '@/lib/capacites/le-fichier-d-une-adresse';
import { leManifesteStocke } from '@/lib/projets/l-arbre-d-un-projet';
import { FORMES_D_ACCES, lienDUnConnecteurACle } from '@/lib/connecteurs/l-acces';
import { cheminDeLAgent } from '@/lib/backend/app/les-agents';
import type { Course } from '@/lib/agents/le-moteur';
import { LE_PAS_A_PAS_DE_N8N, SECRET_DES_APPELS_ENTRANTS } from '@/lib/agents/l-appel-entrant';
import { CHEMIN_DES_PAQUETS, PAQUETS_MAX, lesPaquetsAjoutes, leFichierDesPaquets, verifierAuRegistre } from '@/lib/paquets/les-paquets';
import { lIndex } from '@/squelette/l-index';
import type { Branchements, Portee, ProjetPartageVu } from './la-portee';

export interface Contexte {
  readonly compte: string;
  readonly projets: Projets;
  /** La base de la plateforme sous la clé de service, pour poser la base d'un projet. */
  readonly base: AppelDeLaBase;
  /** `null` : le magasin des builds n'est pas configuré. */
  readonly magasin: Magasin | null;
  readonly construire: (arbre: ReadonlyMap<string, string>, base: string) => Promise<Construction>;
  /** Le pré-rendu des pages publiques d'un build vert (`lib/seo`) ; rend `null` sans navigateur sur ce serveur. */
  readonly preRendre: (projet: string, dist: ReadonlyMap<string, Buffer>, manifeste: Manifeste) => Promise<PreRendu | null>;
  /** Les captures de l'accueil d'un build vert, ordinateur et téléphone (`lib/seo/les-captures`), rendues à Claude ; absent : aucune. */
  readonly capturer?: (projet: string, dist: ReadonlyMap<string, Buffer>, manifeste: Manifeste, pages?: readonly string[]) => Promise<{ readonly captures: readonly { readonly ecran: string; readonly page?: string; readonly partie?: number; readonly de?: number; readonly coupee?: number; readonly jpeg: Buffer }[]; readonly manquees: readonly string[]; readonly mesure?: MesureVue; readonly releve?: ReleveVu;
    readonly mouvement?: readonly MouvementDeLaPage[]; readonly imagesDuMouvement?: readonly { readonly page: string; readonly effet: string; readonly jpeg: Buffer }[] } | null>;
  /** Lance un travail après la réponse de l'outil (le pré-rendu) ; absent, l'outil l'attend (essais). */
  readonly enArrierePlan?: (nom: string, travail: () => Promise<void>) => void;
  /** Les paquets du gabarit verrouillé. */
  readonly permis: readonly string[];
  /** L'adresse publique de la plateforme, sans barre finale. */
  readonly adresse: string;
  /** Le domaine des apps (`VAVI_DOMAINE_DES_APPS`) : l'aperçu y a son hôte ; absent, il est servi sous `/p/` de la console. */
  readonly domaineDesApps?: string | null;
  readonly scellerUnSecret: (projet: string, nom: string, valeur: string) => string;
  /** Le dernier refus rendu, par compte et projet : le même deux fois de suite dit d'arrêter. */
  readonly refusPrecedents: Map<string, Refus>;
  /** Les builds rouges de suite, par compte et projet ; absent : une mémoire du processus. */
  readonly buildsRouges?: Map<string, number>;
  /** Joue un parcours de visiteur sur le build vert d'empreinte donnée (`lib/parcours`) ; absent ou sans navigateur : la raison. */
  readonly jouer?: (projet: string, empreinte: string, manifeste: Manifeste, etapes: readonly EtapeDuParcours[], o: { readonly copie: boolean; readonly role: string | null; readonly ecran?: EcranDuParcours }) => Promise<Parcours | { readonly raison: string }>;
  /** Les chantiers où Claude a lu le guide de design (compte|projet|chantier) ; absent : une mémoire du processus. */
  readonly guidesLus?: Set<string>;
  /** L'abonnement du compte, tel que Claude le lit (l'offre, ce qu'elle publie, où la choisir) ; absent : non dit. */
  readonly abonnement?: () => Promise<Record<string, unknown> | null>;
  /** Ce que la vue de vavi dans Claude lit en plus (messages, visites, droit de publier) ; absent : « — ». */
  readonly vue?: LecturesDeLaVue;
  /** La banque de photos de la plateforme (`UNSPLASH_ACCESS_KEY`) ; absente : `search_images` le dit. */
  readonly banque?: Banque | null;
  /** L'appel au registre npm (`add_packages`) ; absent : `fetch`. Les essais passent un faux registre. */
  readonly registre?: typeof fetch;
  /** La sortie vers le web (`import_images`) et son résolveur DNS ; absents : `fetch` et le DNS du serveur. Les essais les passent. */
  readonly sortie?: typeof fetch;
  /** Fait tourner un agent du build vert d'empreinte donnée sur une copie de la base (`lib/agents`) ; absent : la raison. */
  readonly essayerUnAgent?: (projet: string, empreinte: string, manifeste: Manifeste, agent: string, entree: string) => Promise<Course | { readonly raison: string }>;
  /** Branche le numéro Twilio du propriétaire sur l'app (un agent au réveil `appel`) ; rend ce qui s'est passé. Absent : rien. */
  readonly brancherLeTelephone?: (projet: string) => Promise<string>;
  readonly resolveur?: Resolveur;
  /** Le nom lisible du site (`lib/domaines/les-noms`), posé s'il manque, tiré du nom du projet ; absent ou en panne : `null`. */
  readonly nommerLeSite?: (projet: string, nomDuProjet: string) => Promise<string | null>;
  /** Le seul projet que ce branchement ouvre (`la-portee.ts`, 06/12) ; absente, tous ceux du compte. `projets` est alors
   * déjà vu à travers elle (`dansLaPortee`). */
  readonly portee?: Portee;
  /** Les projets partagés avec ce compte, par invitation (22/12) : `list_projects` les montre au connecteur commun ; absent : aucun. */
  readonly partages?: () => Promise<readonly ProjetPartageVu[] | null>;
  /** Pour lier au branchement vide le projet que `create_project` crée. */
  readonly branchements?: Pick<Branchements, 'lier'>;
  /** Les lignes des apps (`attach_files`) ; absent : l'outil renvoie au dépôt dans la console. */
  readonly lignes?: LignesDuProjet;
}

/** Les lignes d'une app, pour `attach_files` : désigner une ligne par ses valeurs, y ranger un fichier sous la RLS du propriétaire. */
export interface LignesDuProjet {
  /** Les identifiants des lignes de `table` dont chaque champ nommé vaut la valeur donnée (au plus quelques-unes). */
  trouver(projet: string, table: string, egal: Readonly<Record<string, string>>): Promise<{ readonly lu: true; readonly valeur: readonly string[] } | { readonly lu: false; readonly pourquoi: string }>;
  /** `joindreUnePiece` : la base décide, le fichier va au seau privé sous le chemin de SA ligne. */
  joindre(projet: string, compte: string, cible: CibleDUnePiece, fichier: { readonly nom: string; readonly octets: Uint8Array; readonly type: string | null }):
    Promise<{ readonly lu: true; readonly valeur: { readonly nom: string; readonly taille: number } } | { readonly lu: false; readonly pourquoi: string }>;
}

export type Rendu = { readonly ok: true; readonly [champ: string]: unknown } | Refus;
const fait = (x: Record<string, unknown>): Rendu => ({ ok: true, ...x });
export const estUnRefus = (r: Rendu): r is Refus => (r as Refus).refuse === true;

/** Au-delà, la conversation est longue : l'outil le dit, et Claude propose « Reprendre » dans une nouvelle. */
export const GESTES_D_UNE_LONGUE_CONVERSATION = 40;
const LONGUE = 'This work session is getting long. Propose to the person to continue in a new conversation with the "Resume" prompt: vavi keeps the session notes.';
const MAX_ECRIT = 2_000_000;
const MAX_LU = 400_000;

const urlDeLApercu = (c: Contexte, id: string): string => lAdresseDeLApp(id, 'apercu', { console: c.adresse, domaine: c.domaineDesApps ?? null });
/** L'aperçu ouvert par la console, où le propriétaire entre dans son app déjà connecté (`/projets/<id>/entrer`) : le lien que
 * Claude donne à la personne (27/11, Antoine : l'adresse nue de l'aperçu l'arrêtait sur la porte de sa propre app). */
const urlDuProprietaire = (c: Contexte, id: string): string => `${c.adresse}/projets/${id}/entrer`;
const urlDuBrouillon = (c: Contexte, id: string, e: string): string => `${urlDeLApercu(c, id)}?brouillon=${e}`;

/* ── Ce que chaque geste vérifie d'abord ───────────────────────────────── */

type Etape<T> = { readonly ok: true; readonly valeur: T } | { readonly ok: false; readonly refus: Refus };
const passe = <T>(valeur: T): Etape<T> => ({ ok: true, valeur });
const bloque = <T = never>(refus: Refus): Etape<T> => ({ ok: false, refus });
/** Un projet hors du branchement lié (`la-portee.ts`) : refusé sans rien dire de lui (ni s'il existe, ni à qui il est). */
export const refuserHorsDuBranchement = (nomme: string): Refus =>
  refuser('hors_du_branchement', `The project « ${nomme.slice(0, 64)} » is outside this connection: it opens one project only. Nothing was read or written.`);

const panne = (pourquoi: string): Refus => refuser('base_illisible', `The project database did not answer (${pourquoi}).`);

async function leProjet(c: Contexte, id: string): Promise<Etape<Projet>> {
  const p = await c.projets.lire(c.compte, id);
  if (!p.lu) return bloque(panne(p.pourquoi));
  return p.valeur ? passe(p.valeur) : bloque(refuser('projet_inconnu', `No project "${id}" in this account.`));
}

async function leChantier(c: Contexte, id: string, chantier: string): Promise<Etape<Projet>> {
  const p = await leProjet(c, id);
  if (!p.ok) return p;
  const ouvert = p.valeur.chantier;
  if (!ouvert) return bloque(refuser('chantier_requis', 'No work session is open on this project.'));
  if (ouvert.id !== chantier) {
    return bloque(refuser('chantier_ouvert', `The open work session is "${ouvert.intention}" (opened ${ouvert.ouvertLe}, last change ${ouvert.dernierGesteLe}), not this one.`));
  }
  return p;
}

async function lesFichiers(c: Contexte, id: string): Promise<Etape<ReadonlyMap<string, string>>> {
  const f = await c.projets.fichiers(c.compte, id);
  return f.lu ? passe(f.valeur) : bloque(panne(f.pourquoi));
}

/** Un chemin que Claude peut écrire : relatif, dans le projet, hors du cadre ; sinon le refus qui le dit. */
export function cheminRefuse(chemin: string, pourSupprimer = false): Refus | null {
  const parts = chemin.split('/');
  if (chemin.startsWith('/') || chemin.includes('\\') || chemin.includes('\0') || parts.some((p) => p === '' || p === '.' || p === '..')
    || chemin.length > 300 || parts[0] === 'node_modules' || parts[0] === 'dist') {
    return refuser('chemin_refuse', `"${chemin}" is not a path inside the project.`, { fichier: chemin });
  }
  if (chemin === 'app.json') return refuser('fichier_du_cadre', 'app.json is written only by `configure_backend`, which also lays out the database.', { fichier: chemin });
  if ((POSES_PAR_UN_OUTIL as readonly string[]).includes(chemin)) return refuser('fichier_du_cadre', `${chemin} is written by a vavi tool (photos: \`search_images\`, packages: \`add_packages\`, Google titles and descriptions of pages: \`set_seo\`) or the console (section layouts: give a section \`section="name"\` and the owner sets its layout there), not by you.`, { fichier: chemin });
  if (estFige(chemin)) return refuser('fichier_du_cadre', `${chemin} belongs to the platform: it comes from the template or from app.json. Read it with \`read_files\`; write your own file next to it. To change the data, use \`configure_backend\`.`, { fichier: chemin });
  if (estUnFichierDEnvironnement(chemin)) return refuser('secret_dans_le_code', `${chemin} is an environment file: secrets are stored with \`set_secret\`, never in a file.`, { fichier: chemin });
  if (!pourSupprimer && !dansLePerimetre(chemin)) {
    return refuser('chemin_refuse', `"${chemin}" is outside src/ and public/: the build only takes your screens, code and assets from there (a configuration file at the root would run on the build server).`, { fichier: chemin, geste: 'Write this file under src/ (code, styles) or public/ (images, fonts, static files).' });
  }
  return null;
}

/** Ce que Claude écrit vit sous `src/` ou `public/` : la racine (configurations que Vite, PostCSS, Babel chargent et
 * exécutent d'eux-mêmes) appartient au gabarit. Vague 0, audit du 24/11 : un `postcss.config.cjs` posé à la racine
 * s'exécutait au build. */
export const dansLePerimetre = (chemin: string): boolean => /^(src|public)\/./.test(chemin);

/** Ce qu'un texte ne doit pas porter : une clé secrète, une erreur de types masquée, un paquet ni du gabarit ni ajouté
 * par `add_packages`. */
function texteRefuse(permis: readonly string[], chemin: string, texte: string, avant?: string): Refus | null {
  const secret = unSecretDans(texte);
  if (secret) return refuser('secret_dans_le_code', `${chemin} contains what looks like a secret (${secret.sorte}).`, { fichier: chemin, ligne: secret.ligne });
  const masquee = uneErreurMasquee(chemin, texte, avant);
  if (masquee) return masquee;
  return /\.(tsx?|jsx?|mjs)$/.test(chemin) ? paquetInconnu(chemin, texte, permis) : null;
}

const BUILDS_ROUGES = new Map<string, number>();
const GUIDES_LUS = new Set<string>();
const cleDuGuide = (c: Contexte, projet: string, chantier: string | undefined) => `${c.compte}|${projet}|${chantier ?? ''}`;
/** Le guide de design est exigé avant d'écrire des écrans (choix d'Antoine du 26/11) : sans refus, la réponse le redit
 * tant qu'il n'est pas lu sur ce chantier. */
const DESIGN_GUIDE = 'You wrote screens without reading the design guide in this work session: call `get_design_guide` now, and follow it for these screens and the next ones.';
/** Compte les builds rouges de suite d'un projet ; un vert remet à zéro. Rend le nombre de rouges de suite. */
function compterLeBuild(c: Contexte, projet: string, vert: boolean): number {
  const m = c.buildsRouges ?? BUILDS_ROUGES;
  const cle = `${c.compte}|${projet}`;
  if (vert) { m.delete(cle); return 0; }
  const n = (m.get(cle) ?? 0) + 1;
  m.set(cle, n);
  if (m.size > 10_000) m.delete(m.keys().next().value!);
  return n;
}

/** Les paquets qu'une page de CE projet peut importer : ceux du gabarit, plus ceux qu'`add_packages` a vérifiés. */
const lesPermisDuProjet = (c: Contexte, fichiers: ReadonlyMap<string, string>): readonly string[] =>
  [...c.permis, ...Object.keys(lesPaquetsAjoutes(fichiers.get(CHEMIN_DES_PAQUETS)))];

/** Ce que l'outil dit de plus quand il reçoit app.json : ce qu'il a ajusté, ce que vavi ne sert pas encore. */
interface Recu { readonly manifeste: Manifeste; readonly dit: Record<string, unknown> }

/**
 * app.json tel que Claude l'envoie. Ce que la lecture du manifeste sait ajuster sans rien perdre du sens (un lien en
 * double, un exemple qui ne nomme rien, une transition que la base tient déjà) est ajusté et DIT (`adjusted`) : app.json
 * est de toute façon réécrit par vavi depuis le manifeste lu (`derive`), et Claude ne refait pas un tour pour écrire ce que
 * vavi sait déjà (décision d'Antoine : réparer plutôt que refuser ; 25/11 : « une modification ne doit jamais être
 * refusée »). Seul ce qui n'a pas de sens est refusé, chaque écart dit.
 */
/** Ce que Claude a envoyé veut vendre : une boutique, un panier, une `vente` (son exemple est alors celui d'une boutique). */
const laVente = (json: unknown): boolean => {
  const j = (json && typeof json === 'object' ? json : {}) as { nature?: unknown; fonctions?: { panier?: unknown }; vente?: unknown };
  return j.nature === 'boutique' || j.fonctions?.panier === true || j.vente !== undefined;
};

function leManifesteEnvoye(brut: unknown, avant?: string): Etape<Recu> {
  let json = brut;
  if (typeof brut === 'string') {
    try { json = JSON.parse(brut); } catch (e) { return bloque(refuser('app_json_refuse', `app.json is not valid JSON: ${(e as Error).message}.`, { fichier: 'app.json' })); }
  }
  // Les polices retirées (23/12) : remplacées si l'app ne les portait pas déjà, et dit avec le reste.
  let enPlace: unknown;
  try { enPlace = avant === undefined ? undefined : JSON.parse(avant); } catch { enPlace = undefined; }
  const polices = lesPolicesRemplacees(json, enPlace);
  const lu = lireCeQueClaudeEnvoie(polices.valeur);
  const r = { ...lu, repare: [...polices.repare, ...lu.repare] };
  // La forme attendue, entière, avec le refus : Claude corrige d'après elle, sans lire un autre projet (essai du 25/11).
  if (!r.ok) return bloque(refuser('app_json_refuse', `app.json does not hold: ${r.erreurs.slice(0, 20).join(' | ')}`, { fichier: 'app.json',
    geste: `Fix app.json at the places given in \`fait\`, then send it whole again. A complete valid app.json, to follow for its shape (never read another project of the person for it): ${
      laVente(json) ? `${EXEMPLE_DE_BOUTIQUE_TEXTE} ${LE_PANIER_EN_UNE_LIGNE}` : EXEMPLE_D_APP_JSON_TEXTE}` }));
  const pasEncore = lesFonctionsPasEncoreServies(r.manifeste);
  return passe({ manifeste: r.manifeste, dit: {
    ...(r.repare.length ? { adjusted: `vavi adjusted app.json (nothing else to do): ${r.repare.join(' | ')}` } : {}),
    ...(pasEncore.length ? { not_available_yet: ceQueClaudeEnFait(pasEncore) } : {}),
  } });
}

/* ── Les gestes ────────────────────────────────────────────────────────── */

const vueDuProjet = (c: Contexte, p: Projet) => ({
  id: p.id, name: p.nom, version: p.version, modified_at: p.modifieLe,
  preview_url: p.apercuEmpreinte ? urlDeLApercu(c, p.id) : null, owner_url: p.apercuEmpreinte ? urlDuProprietaire(c, p.id) : null,
  work_session: p.chantier ? { id: p.chantier.id, intention: p.chantier.intention, opened_at: p.chantier.ouvertLe, last_change_at: p.chantier.dernierGesteLe } : null,
});

export async function listerLesProjets(c: Contexte): Promise<Rendu> {
  const l = await c.projets.lister(c.compte);
  if (!l.lu) return panne(l.pourquoi);
  // L'offre est celle du compte : un invité (22/12) ne lit pas celle du propriétaire.
  const plan = c.abonnement && !c.portee?.invite ? await c.abonnement() : null;
  // Les projets qu'un autre compte a partagés avec celui-ci (22/12) : ouverts à son Claude si le propriétaire l'a coché.
  const partages = c.partages ? await c.partages() : null;
  const ouverts = (partages ?? []).filter((x) => x.claude);
  const fermes = (partages ?? []).filter((x) => !x.claude);
  return fait({ projects: l.valeur.map((p) => vueDuProjet(c, p)), ...(plan ? { plan } : {}),
    ...(partages?.length ? { shared_with_you: [
      ...ouverts.map((x) => ({ id: x.id, name: x.nom, you_can: 'change it and put it online, like your own: use its id with every tool' })),
      ...fermes.map((x) => ({ name: x.nom, you_can: 'nothing from Claude: its owner has not ticked “The whole console and their own Claude” for this person (vavi console, Manage content › Invite). Tell the person, in their language, to ask the owner.' })),
    ] } : {}),
    ...(c.portee && c.portee.projet === null && partages?.some((x) => x.claude) ? { this_connection: 'opens only the new project Claude will create, not the projects shared with the person. To work on a shared project, the person removes this vavi connector in Claude and adds vavi again, choosing “All my projects” or that project on the vavi page that opens.' } : {}) });
}

/** Les branchements liés qui créent leur projet en ce moment : deux `create_project` à la fois n'en créent qu'un. */
const CREATIONS_EN_COURS = new Set<string>();

export async function creerUnProjet(c: Contexte, a: { app_json: unknown; new_anyway?: boolean }): Promise<Rendu> {
  const recu = leManifesteEnvoye(a.app_json);
  if (!recu.ok) return recu.refus;
  const m = recu.valeur.manifeste;
  // Un branchement lié (06/12) n'a qu'un projet : il le crée s'il est encore vide, jamais un deuxième.
  if (c.portee && c.portee.projet !== null) {
    return refuser('hors_du_branchement', `This connection is bound to the project ${c.portee.projet}: no other project can be created from it. Nothing was created.`);
  }
  if (c.portee && !c.branchements) return panne('the binding of this connection cannot be written');
  if (c.portee && CREATIONS_EN_COURS.has(c.portee.attache)) return refuser('hors_du_branchement', 'This connection is already creating its project. Nothing was created.');
  // Un projet du même nom : l'outil le dit lui-même (Antoine, 26/11 : Claude parcourait les autres projets du compte pour
  // savoir s'il en existait un, puis s'en inspirait). Ce qu'il remplace : la consigne « regarde s'il existe déjà ».
  // Un branchement lié ne compare pas : il ne voit aucun autre projet, et le nom d'un autre client ne lui est jamais dit.
  if (!a.new_anyway && !c.portee) {
    const l = await c.projets.lister(c.compte);
    const meme = l.lu ? l.valeur.find((p) => p.nom.trim().toLowerCase() === m.nom.trim().toLowerCase()) : undefined;
    if (meme) return refuser('projet_du_meme_nom', `A project named « ${meme.nom} » already exists (${meme.id}). Nothing was created.`);
  }
  if (c.portee) CREATIONS_EN_COURS.add(c.portee.attache);
  let p: Awaited<ReturnType<Projets['creer']>>;
  try {
    p = await c.projets.creer(c.compte, m.nom, derive('app.json', m));
    if (p.lu && c.portee) {
      const l = await c.branchements!.lier(c.portee.attache, p.valeur.id);
      if (!l.lu || !l.valeur) return panne(`the project ${p.valeur.id} was created but could not be bound to this connection${l.lu ? '' : `: ${l.pourquoi}`}`);
    }
  } finally { if (c.portee) CREATIONS_EN_COURS.delete(c.portee.attache); }
  if (!p.lu) return panne(p.pourquoi);
  const pose = await poserLaBase(c.base, p.valeur.id, m, c.compte);
  if (pose.posee) await c.projets.marquerLaBase(c.compte, p.valeur.id, m.nom);
  await c.nommerLeSite?.(p.valeur.id, m.nom).catch(() => null);
  return fait({
    project: p.valeur.id, name: m.nom, version: 1, ...recu.valeur.dit,
    database: pose.posee ? 'laid out from app.json' : `not laid out: ${pose.motif}. Send app.json again with \`configure_backend\`.`,
    next: `Call \`get_project_state\` now (it shows the person the live preview), then open a work session with \`ouvrir_chantier\`, then read with \`read_files\` the platform files you build on: ${CHEMINS_MONTRES.join(', ')}.`,
  });
}

/**
 * Ce que Claude fait d'un chantier qu'il trouve ouvert (INCIDENT 25/11, Cap Équipage : Claude demandait à la personne s'il
 * pouvait reprendre « la session de l'autre conversation », alors que le projet est le sien et que ce chantier dormait
 * depuis une heure). Un chantier est celui de la personne : il se reprend sans question, ses notes avec lui. PURE.
 */
export function commentContinuer(dernierGesteLe: string, maintenant: number): string {
  const minutes = Math.max(0, Math.round((maintenant - Date.parse(dernierGesteLe)) / 60_000));
  return minutes >= MINUTES_DU_VERROU
    ? `Idle for ${minutes} min, so released: call \`ouvrir_chantier\` with \`resume: true\` to continue it with its notes, or with a new intention. Nothing to ask the person.`
    : `Last change ${minutes} min ago, perhaps from another conversation of the same person. If the person asks you to work on this project here, call \`ouvrir_chantier\` with \`resume: true\`; ask them only if their request contradicts its intention.`;
}

/**
 * Les notes durables du projet, telles que Claude les lit (Antoine, 26/11) : leur texte et leur empreinte, à rendre à
 * `write_notes`. Illisibles (migration pas posée, panne) : dit, jamais une note vide inventée.
 */
async function lesNotesMontrees(c: Contexte, projet: string, fichiers?: ReadonlySet<string>): Promise<Record<string, unknown> | string> {
  const n = await c.projets.notes(c.compte, projet);
  if (!n.lu) return `could not be read: ${n.pourquoi}`;
  return { text: n.valeur, fingerprint: n.valeur === null ? 'none' : empreinteDuFichier(n.valeur), ...lesNotesARangerMontrees(n.valeur, fichiers) };
}

/**
 * Ce qui reste à ranger dans des notes (Antoine, 11/12) : les faits ligne par ligne, la consigne, et le modèle des rubriques
 * tant qu'elles n'y sont pas toutes (avant le 11/12, il ne se donnait qu'à des notes vides : les anciennes notes restaient
 * sans rubriques). Rien quand tout est rangé.
 */
function lesNotesARangerMontrees(texte: string | null, fichiers?: ReadonlySet<string>): Record<string, unknown> {
  const titres = new Set((texte ?? '').split('\n').map((l) => /^#{1,6}\s*(.+)$/.exec(l.trim())?.[1]?.trim().toLowerCase()).filter(Boolean));
  const modele = RUBRIQUES_DES_NOTES.every((r) => titres.has(r.toLowerCase())) ? {} : { template: MODELE_DES_NOTES };
  const n = lesNotesARanger(texte, new Date().toISOString().slice(0, 10), fichiers);
  const consigne = laConsigneDeRangement(n);
  if (!n || !consigne) return modele;
  const why = [...new Set(n.to_tidy.map((x) => x.why))];
  return { ...modele, to_tidy: n.to_tidy, ...(n.too_long ? { too_long: true } : {}), language_hint: n.language_hint,
    why_means: Object.fromEntries([...why, ...(n.too_long ? ['too_long' as const] : []), 'language' as const].map((k) => [k, CE_QUE_DIT_CHAQUE_DEFAUT[k]])),
    tidy: consigne };
}

/**
 * LA MÉMOIRE DU PROJET (Antoine, 06/12 : « la mémoire dans les projets de la console est très succincte ») : les notes
 * rangées par rubrique, et ce que la personne a demandé, version après version, tiré de l'historique du projet lui-même.
 * Tout reste sur CE projet : rien ne se lit d'un autre, ni d'un compte, ni de la mémoire de Claude.
 */
export const MODELE_DES_NOTES = [
  '## Client', '- who the site is for, their trade, audience, languages, contact person', '',
  '## Brand', '- colours, fonts, logo, tone of voice, words to use or avoid', '',
  '## Decisions', '- 2026-12-06: a lasting choice of the person, and why (also what they refused)', '- 2026-12-08: a newer choice; the older line it contradicts is deleted, never quoted (the console keeps every previous version)', '',
  '## Requests', '- 2026-12-06: what the person asked, in their words; done / still to do', '- 2026-12-08: still to do: a page or feature not finished yet (removed once done)',
].join('\n');

/** Les dernières demandes de la personne : le « pourquoi » de chaque version, daté, la plus récente d'abord. */
async function lesDernieresDemandes(c: Contexte, projet: string): Promise<readonly string[] | string> {
  const v = await c.projets.versions(c.compte, projet, 15);
  if (!v.lu) return `could not be read: ${v.pourquoi}`;
  return v.valeur.map((x) => `${x.creeLe.slice(0, 10)} v${x.numero}: ${x.pourquoi}`);
}

/**
 * Écrire les notes durables : le texte entier, remplacé seulement s'il est encore celui lu (une autre conversation a pu
 * les changer : refusé, les actuelles rendues, rien de perdu).
 */
export async function ecrireLesNotes(c: Contexte, a: { project: string; notes: string; read_fingerprint: string }): Promise<Rendu> {
  const p = await leProjet(c, a.project);
  if (!p.ok) return p.refus;
  const avant = await c.projets.notes(c.compte, a.project);
  if (!avant.lu) return panne(avant.pourquoi);
  const lue = avant.valeur === null ? 'none' : empreinteDuFichier(avant.valeur);
  if (a.read_fingerprint !== lue) return refuser('conflit', `The project notes changed since you read them. Current notes (fingerprint ${lue}): ${JSON.stringify(avant.valeur)}`, { geste: 'Merge your change into the current notes, then call `write_notes` again with their fingerprint.' });
  const texte = a.notes.trim() || null;
  const w = await c.projets.ecrireLesNotes(c.compte, a.project, texte, avant.valeur);
  if (!w.lu) return panne(w.pourquoi);
  if (!w.valeur.ecrites) { const x = w.valeur.actuelles; return refuser('conflit', `The project notes changed while you wrote them. Current notes (fingerprint ${x === null ? 'none' : empreinteDuFichier(x)}): ${JSON.stringify(x)}`, { geste: 'Merge your change into the current notes, then call `write_notes` again with their fingerprint.' }); }
  const ch = lesLignesChangees(avant.valeur, texte);
  const fichiers = await c.projets.fichiers(c.compte, a.project);
  return fait({ notes: { text: texte, fingerprint: texte === null ? 'none' : empreinteDuFichier(texte), ...lesNotesARangerMontrees(texte, fichiers.lu ? new Set(fichiers.valeur.keys()) : undefined) },
    changed: { removed: ch.retirees, added: ch.ajoutees },
    ...(ch.retirees.length ? { next: 'Tell the person, in their language, which lines you removed and why (done, or replaced by a newer decision). The console keeps every previous version of the notes, and the person can go back to one.' } : {}) });
}

/**
 * Les modes d'emploi de la console, par leur nom : ce qu'ils servent, en une ligne. Le pas à pas ne se rend qu'à la
 * demande (`get_project_state` avec `how_to`). Ce qu'il remplace (29/11, « Direction commerciale ») : les cinq pas à pas
 * rendus à chaque lecture de l'état, près de trois mille mots que Claude relisait à chaque projet, quel qu'il soit.
 */
export const MODES_D_EMPLOI = {
  google_client: 'connect a Google account (Gmail, Calendar, Sheets, Search Console, business profile) through the owner\'s own Google client',
  meta_client: 'connect Facebook pages, Instagram and Meta ads through the owner\'s own Meta app',
  linkedin_client: 'post on LinkedIn in the owner\'s name through their own LinkedIn app',
  google_verification: 'open a Google connection beyond the test users: Google\'s verification, step by step',
  key_connector: 'plug in ANY software with a key (an API or an MCP server) that has no ready-made model: a link to the Connectors screen with everything filled in except the key',
  n8n: 'connect the owner\'s OWN automation tool (n8n, Make, Zapier) to the app, both ways: the tool wakes an agent (reveil `webhook`), the app calls the tool (connector n8n)',
  marketing_plan: 'be the marketing and sales director of the app: the interview, src/plan.json, the agents that do the work',
  one_project_per_client: 'keep each client apart (a freelance, an agency): a vavi connector that opens one project only, and how to keep Claude\'s own memory apart on the Claude side',
} as const;
export type ModeDEmploi = keyof typeof MODES_D_EMPLOI;

function lePasAPas(c: Contexte, nom: ModeDEmploi, projet: string): readonly string[] {
  const retour = `${c.adresse}${RETOUR_DE_LA_LIAISON}`;
  switch (nom) {
    case 'google_client': return unReglage('client_google', retour);
    case 'meta_client': return unReglage('client_meta', retour);
    case 'linkedin_client': return unReglage('client_linkedin', retour);
    // Sortir du mode test et faire valider par Google (28/11) : le propriétaire clique, Claude prépare les textes.
    case 'google_verification': return laValidationGoogle(null, RETOUR_DE_LA_LIAISON);
    // Être le directeur marketing et commercial de l'app (29/11) : l'entretien, src/plan.json, les agents qui le font.
    case 'marketing_plan': return LE_PLAN_PAS_A_PAS;
    // Brancher le n8n (Make, Zapier) du propriétaire, dans les deux sens (01/12) : vavi n'héberge aucun n8n.
    case 'n8n': return LE_PAS_A_PAS_DE_N8N;
    // Un branchement par client (Antoine, 06/12) : vavi tient la séparation des projets ; la mémoire de Claude, il ne la tient pas.
    case 'one_project_per_client': return [
      `1. In the vavi console, « Mes projets » (${c.adresse}/projets), section « Un branchement par client »: the person picks the client's project, or « Un nouveau client » for a project you will create, then clicks « Créer le branchement », then « Ajouter à Claude »: Claude's window to add a connector opens, its name and address filled in. Each client gets its own connector address; that connector opens that one project only, and vavi's server refuses every other project (list, read, write, create).`,
      '2. Then, on the Claude side, which vavi does NOT control (say so plainly, never promise more): one Claude Project per client (each Claude Project keeps its own memory); in each conversation, turn on only that client\'s vavi connector in the connectors menu and turn the others off.',
      '3. For a full wall, in Claude\'s Settings › Capabilities the person may turn off memory and the search of past chats, or work in an incognito chat. The free Claude plan allows one custom connector only.',
      '4. The memory of each vavi project stays on that project: `write_notes` (Client, Brand, Decisions, Requests), shown in its console.',
    ];
    // N'importe quel logiciel à clé (03/12) : le lien pré-rempli, la clé collée par la personne dans l'écran.
    case 'key_connector': return [
      `1. Give the person this link, with your values (URL-encoded): ${lienDUnConnecteurACle(c.adresse, projet, { nom: 'NAME', libelle: 'LABEL', adresse: 'https://BASE', forme: 'bearer', entete: 'HEADER' })} (replace NAME: lowercase, LABEL, https://BASE, HEADER) — cle_forme is one of ${FORMES_D_ACCES.join(', ')} (bearer = Authorization: Bearer); cle_entete only for entete and entete-et-bearer. For an MCP server, cle_adresse is its MCP address (often ending in /mcp).`,
      '2. It opens the Connectors screen on the form « N’importe quel logiciel avec une clé (API ou serveur MCP) » (English: « Any software with a key »), first under « Brancher un logiciel », everything filled in except the key. Tell the person where to find the key on the service’s site.',
      '3. The person pastes the key in « Clé (secrète) » and clicks « Brancher ». Never ask for the key in the conversation.',
      '4. Once they say it is done, `get_project_state` lists the name in `connectors`; the app calls it by that name (`capacites.connecteur.appeler`, or in an agent `ctx.connecteur.appeler`, `ctx.connecteur.outils` / `outil` for an MCP server).',
    ];
  }
}

export async function lEtatDuProjet(c: Contexte, a: { project: string; how_to?: ModeDEmploi }): Promise<Rendu> {
  const p = await leProjet(c, a.project);
  if (!p.ok) return p.refus;
  const f = await lesFichiers(c, a.project);
  if (!f.ok) return f.refus;
  const arbre = await lArbreLu(f.valeur, c.magasin);
  const build = arbre.lu ? await c.projets.leBuild(c.compte, a.project, arbre.empreinte) : null;
  const ch = p.valeur.chantier;
  const index = lIndex(f.valeur, (x) => arbre.lu && arbre.fige.has(x));
  const plan = c.abonnement ? await c.abonnement() : null;
  // Les connecteurs branchés par la personne, par leur nom seul (ce que la page passe à `capacites.connecteur.appeler`).
  const secrets = await c.projets.nomsDesSecrets(c.compte, a.project);
  const connecteurs = secrets.lu ? secrets.valeur.map(connecteurDuSecret).filter((n): n is string => n !== null) : null;
  return fait({
    ...vueDuProjet(c, p.valeur),
    ...(plan ? { plan } : {}),
    connectors: connecteurs ?? 'unknown',
    // Les calendriers extérieurs (Airbnb, Booking…) branchés dans la console : leur nombre seul, leur adresse est un secret.
    outside_calendars: secrets.lu ? secrets.valeur.filter((n) => n.startsWith(PREFIXE_DU_CALENDRIER)).length : 'unknown',
    // Les comptes que l'app demande ailleurs (Antoine, 04/12) : la personne les ouvre et colle ses clés dans « Services
    // extérieurs », où vavi les essaie ; Claude l'y envoie, jamais une clé dans la conversation.
    outside_accounts: arbre.lu && secrets.lu ? lesComptesDeLApp({ manifeste: arbre.manifeste, fichiers: f.valeur, secrets: new Set(secrets.valeur), stripeRelie: null, langue: 'en' })
      .map((x) => ({ service: x.nom, state: x.etat === 'par_vavi' ? 'see Payments' : x.etat, used_by: x.pour, ...(x.manquent.length ? { missing: x.manquent } : {}) })) : 'unknown',
    // La console (Antoine, 28/11) : chaque écran, son adresse pour ce projet, ce qu'il permet ; les réglages que la personne
    // fait elle-même, pas à pas, pour l'y guider.
    console: {
      screens: laConsoleDuProjet(c.adresse, a.project),
      oauth_clients: secrets.lu ? FOURNISSEURS_CONNUS.filter((x) => secrets.valeur.includes(secretDuClient(x))) : 'unknown',
      how_to: a.how_to ? { [a.how_to]: lePasAPas(c, a.how_to, a.project) }
        : { ...MODES_D_EMPLOI, read: 'the steps of one: `get_project_state` with `how_to` set to its name' },
    },
    work_session: ch ? { id: ch.id, intention: ch.intention, opened_at: ch.ouvertLe, last_change_at: ch.dernierGesteLe, changes: ch.gestes, done: ch.fait, remaining: ch.reste,
      how_to_continue: commentContinuer(ch.dernierGesteLe, Date.now()) } : null,
    project_notes: await lesNotesMontrees(c, a.project, new Set(f.valeur.keys())),
    recent_requests: await lesDernieresDemandes(c, a.project),
    acceptance: await laRecetteMontree(c, a.project, lireLeCahier(f.valeur.get(CHEMIN_DU_CAHIER), arbre.lu ? arbre.manifeste.roles.map((r) => r.nom) : []), arbre.lu ? arbre.empreinte : null,
      arbre.lu ? lesGestesDeclares(arbre.manifeste, f.valeur) : []),
    database_laid_out_at: p.valeur.basePoseeLe,
    // L'INDEX (Antoine, 26/11) : les pages et, pour chaque fichier, ceux de Claude qui l'importent : ce qu'un changement touche.
    pages: index.pages,
    your_files: [...f.valeur].filter(([chemin]) => chemin !== 'app.json').map(([chemin, t]) => ({ path: chemin, fingerprint: empreinteDuFichier(t), size: t.length,
      ...(index.utilisePar.has(chemin) ? { used_by: index.utilisePar.get(chemin) } : {}) })),
    app_json: f.valeur.has('app.json') ? { fingerprint: empreinteDuFichier(f.valeur.get('app.json')!) } : null,
    platform_files: { read_first: CHEMINS_MONTRES, all: arbre.lu ? [...arbre.fige.keys()] : [] },
    ...(arbre.repli ? { template: arbre.repli } : {}),
    current_build: !arbre.lu ? `app.json does not hold: ${arbre.erreurs.join(' | ')}`
      : !build || !build.lu ? 'unknown' : !build.valeur ? 'not built yet: run `build_preview`'
        : build.valeur.vert ? { green: true, draft_url: urlDuBrouillon(c, a.project, arbre.empreinte), published: p.valeur.apercuEmpreinte === arbre.empreinte }
          : { green: false, errors: build.valeur.ecarts },
  });
}

/** Le dernier passage de la recette, tel que Claude le lit : ce qui casse, où, pourquoi ; ou ce qu'il faut écrire. */
async function laRecetteMontree(c: Contexte, projet: string, cahier: CahierLu, empreinte: string | null, declares: readonly GesteDeclare[]): Promise<Record<string, unknown> | string> {
  // Sans cahier, vavi rejoue quand même la recette de base (chaque page s'ouvre pour qui elle est faite, Antoine 08/12) ;
  // le cahier de Claude y ajoute les parcours de la demande.
  const aEcrire = !cahier.lu && cahier.absent
    ? { book: `none yet: vavi only checks that each page opens for whom it is made. Add ${CHEMIN_DU_CAHIER}, { "journeys": [ { "name", "as_role"?, "on_copy"?, "steps": [ the steps of try_journey ] } ] }, with the main journeys of the request (book, buy, send); vavi replays it with the base after every green build and shows it to the person` }
    : !cahier.lu ? { book_does_not_hold: cahier.erreurs, next_for_the_book: `Fix ${CHEMIN_DU_CAHIER} as said, then build again.` } : {};
  const p = c.magasin ? await leDernierPassage(c.magasin, projet).catch(() => undefined) : undefined;
  if (p === undefined) return { played: 'unknown: the storage did not answer', ...aEcrire };
  if (!p) return { played: 'not yet: build the preview', ...aEcrire };
  if (p.etat === 'en_cours') return { played: 'being played now: read the project state again in a minute', ...aEcrire };
  if (p.etat === 'injoue') return { played: false, why: p.raison ?? 'unknown', ...aEcrire };
  const b = leBilan(p);
  // CE QUE LA RECETTE COUVRE (08/12) : chaque geste déclaré, fait ou non par un parcours, lu aux requêtes réussies.
  const couverture = laCouverture(declares, p.parcours);
  const pas = couverture.filter((g) => g.etat !== 'teste');
  return { played_at: p.le,
    ...(couverture.length ? { coverage: { tested: couverture.filter((g) => g.etat === 'teste').map((g) => g.cle),
      ...(pas.length ? { not_tested: pas.map((g) => ({ action: g.cle, does_it: g.qui.length ? g.qui.join(', ') : 'anyone', ...(g.etat === 'casse' ? { only_in_broken_journeys: g.par } : { never_played: true }) })),
        next: `Each action the app declares is tested when a journey that passes really does it (vavi reads the successful request, not the journey's name). Add to ${CHEMIN_DU_CAHIER} a journey that does each untested one to the end, with \`on_copy: true\` or \`as_role\` so it is written on a copy (fill the form, send, see the thanks; add to cart, pay). Never a refusal.` } : {}) } } : {}), on_current_version: p.empreinte === empreinte, passed: `${b.passent} of ${b.total} journeys`,
    ...(cahier.lu && cahier.repare.length ? { book_read_as: cahier.repare } : {}),
    ...(b.casses.length ? { broken: p.parcours.filter((x) => !x.ok && !x.injoue).map((x) => ({ journey: x.nom, ...(x.socle ? { by: 'vavi (each page opens)' } : {}), ...(x.arret ? { step: x.arret.n, what: x.arret.etape, why: x.arret.pourquoi, at: x.arret.adresse } : {}) })),
      next: 'Fix what breaks each journey (or a journey of the book itself if the request changed), build again: vavi replays the recette.' } : {}),
    ...aEcrire };
}

export async function lireDesFichiers(c: Contexte, a: { project: string; paths: readonly string[] }): Promise<Rendu> {
  const p = await leProjet(c, a.project);
  if (!p.ok) return p.refus;
  const f = await lesFichiers(c, a.project);
  if (!f.ok) return f.refus;
  const arbre = await lArbreLu(f.valeur, c.magasin);
  const index = lIndex(f.valeur, (x) => arbre.lu && arbre.fige.has(x));
  let lus = 0;
  const files = a.paths.map((chemin) => {
    const platform = estFige(chemin) && chemin !== 'app.json';
    // Ce qu'un outil pose pour l'app (ses photos, son référencement) se lit tel qu'il est posé, sinon le fichier vide du cadre.
    const pose = (POSES_PAR_UN_OUTIL as readonly string[]).includes(chemin) ? f.valeur.get(chemin) : undefined;
    const texte = platform ? (pose ?? (arbre.lu ? arbre.fige.get(chemin) : undefined)) : f.valeur.get(chemin);
    if (texte === undefined) return { path: chemin, missing: true };
    if (lus + texte.length > MAX_LU) return { path: chemin, not_sent: 'too much text in one call: read this file in another call' };
    lus += texte.length;
    const par = index.utilisePar.get(chemin);
    return { path: chemin, fingerprint: empreinteDuFichier(texte), ...(platform ? { platform: true } : {}), ...(par ? { used_by: par } : {}), content: texte };
  });
  return fait({ version: p.valeur.version, files });
}

export async function ouvrirUnChantier(c: Contexte, a: { project: string; intention: string; resume?: boolean }): Promise<Rendu> {
  const p = await leProjet(c, a.project);
  if (!p.ok) return p.refus;
  // L'invité avec son Claude (20/12) : le chantier porte son adresse ; le propriétaire voit qui a fait quoi.
  const auteur = c.portee?.invite?.courriel ?? null;
  const o = await c.projets.ouvrirChantier(c.compte, a.project, a.intention, Boolean(a.resume), auteur);
  if (!o.lu) return panne(o.pourquoi);
  if (!o.valeur.ouvert) {
    const x = o.valeur.autre;
    const quelquUnDAutre = (x.auteur ?? null) !== auteur;
    return quelquUnDAutre
      ? refuser('chantier_ouvert', `Someone else is working on this project right now: "${x.intention}", ${x.auteur ? `by ${x.auteur}, invited by the owner` : 'by the owner of the project'} (opened ${x.ouvertLe}, last change ${x.dernierGesteLe}). It frees itself after 30 minutes without a change.`,
        { geste: 'Tell the person who is working on it and wait; take it over (`ouvrir_chantier` with `resume: true`) only if the person says the other one has finished.' })
      : refuser('chantier_ouvert', `A work session is already open: "${x.intention}" (opened ${x.ouvertLe}, last change ${x.dernierGesteLe}). Call again with \`resume: true\` to continue it here, or abandon it with \`abandonner_chantier\`.`);
  }
  const montee = await monterLeGabarit(c, a.project, o.valeur.chantier);
  const ch = (await leProjet(c, a.project));
  const note = ch.ok && ch.valeur.chantier ? { done: ch.valeur.chantier.fait, remaining: ch.valeur.chantier.reste } : null;
  return fait({ work_session: o.valeur.chantier, resumed: o.valeur.repris, version: montee?.version ?? p.valeur.version, ...(o.valeur.repris ? { notes: note } : {}),
    project_notes: await lesNotesMontrees(c, a.project),
    ...(auteur ? { invited: 'The person was invited to this project by its owner. The project notes hold the owner’s decisions: follow them, and note any new decision with `write_notes`. Every version you make shows the person’s address in the owner’s history.' } : {}),
    ...(montee ? { template: 'vavi updated the platform files of this project to the current template: run `build_preview` before `publish`, even if you change nothing else.' } : {}) });
}

/**
 * À l'ouverture d'un chantier, le projet passe au gabarit du jour (Antoine, 25/11 : « Gabarit fixé par projet ») : la
 * version est gardée au magasin, puis fixée dans `vavi-gabarit.json`, en une version du chantier (un abandon la ramène).
 * Sans magasin, rien n'est fixé : le projet suit le gabarit du jour, comme avant. Rien n'est refusé pour autant.
 */
async function monterLeGabarit(c: Contexte, id: string, chantier: string): Promise<{ version: number } | null> {
  if (!c.magasin) return null;
  const f = await c.projets.fichiers(c.compte, id);
  if (!f.lu || laVersionFixee(f.valeur) === leGabaritCourant().empreinte) return null;
  try {
    const version = await garderLeGabaritCourant(c.magasin);
    const avant = f.valeur.get(CHEMIN_DU_GABARIT);
    const r = await c.projets.appliquer(c.compte, id, { chantier, attendus: { [CHEMIN_DU_GABARIT]: avant === undefined ? null : empreinteDuFichier(avant) },
      ecrits: new Map([[CHEMIN_DU_GABARIT, leFichierDuGabarit(version)]]), supprimes: [], pourquoi: `gabarit de la plateforme : version ${version.slice(0, 12)}` });
    return r.lu && r.valeur.applique ? { version: r.valeur.version } : null;
  } catch (e) {
    console.error(`[gabarit] ${id.slice(0, 8)} non fixé : ${(e as Error).message}`);
    return null;
  }
}

/** Ramène l'arbre stocké à `cible` en une version (rollback, abandon), par `lib/versions` ; traduit en refus de Claude. */
async function ramener(c: Contexte, id: string, chantier: string, cible: ReadonlyMap<string, string>, pourquoi: string): Promise<Etape<{ version: number; base: string | null }>> {
  const r = await revenirA(c, id, chantier, cible, pourquoi);
  if (!r.revenu) {
    return bloque(r.pourquoi === 'panne' ? panne(r.detail) : r.pourquoi === 'conflit' ? refuser('conflit', 'The project changed while going back.', { fichiers: r.fichiers })
      : refuser('chantier_requis', 'The work session was closed.'));
  }
  const base = r.base === null ? null : r.base.posee ? 'laid out again from the restored app.json; the data stays' : `not laid out again: ${r.base.motif}`;
  return passe({ version: r.version, base });
}

export async function abandonnerLeChantier(c: Contexte, a: { project: string; work_session: string }): Promise<Rendu> {
  const p = await leChantier(c, a.project, a.work_session);
  if (!p.ok) return p.refus;
  const ch = p.valeur.chantier!;
  const depart = await c.projets.arbreA(c.compte, a.project, ch.versionDeDepart);
  if (!depart.lu) return panne(depart.pourquoi);
  const r = await ramener(c, a.project, ch.id, depart.valeur, `abandon : ${ch.intention}`);
  if (!r.ok) return r.refus;
  const ferme = await c.projets.fermerChantier(c.compte, a.project, ch.id, 'abandonne');
  if (!ferme.lu) return panne(ferme.pourquoi);
  return fait({ abandoned: ch.intention, back_to_version: ch.versionDeDepart, version: r.valeur.version, database: r.valeur.base });
}

export async function revenirAUneVersion(c: Contexte, a: { project: string; work_session: string; version: number; why: string }): Promise<Rendu> {
  const p = await leChantier(c, a.project, a.work_session);
  if (!p.ok) return p.refus;
  const cible = await c.projets.arbreA(c.compte, a.project, a.version);
  if (!cible.lu) return refuser('projet_inconnu', `Version ${a.version} cannot be read (${cible.pourquoi}). Call \`history\` for the versions of this project.`);
  const r = await ramener(c, a.project, a.work_session, cible.valeur, `retour à la version ${a.version} : ${a.why}`);
  if (!r.ok) return r.refus;
  return fait({ restored: a.version, version: r.valeur.version, database: r.valeur.base, next: 'Run `build_preview` and show the person the preview.' });
}

export async function lHistorique(c: Contexte, a: { project: string; limit?: number }): Promise<Rendu> {
  const v = await c.projets.versions(c.compte, a.project, Math.min(Math.max(a.limit ?? 20, 1), 100));
  if (!v.lu) return v.pourquoi === 'projet inconnu' ? refuser('projet_inconnu', `No project "${a.project}" in this account.`) : panne(v.pourquoi);
  return fait({ versions: v.valeur.map((x) => ({ version: x.numero, why: x.pourquoi, at: x.creeLe, written: x.ecrits, deleted: x.supprimes, ...(x.auteur ? { by: `${x.auteur} (invited)` } : {}) })) });
}

export interface Changement {
  readonly path: string;
  readonly read_fingerprint?: string;
  readonly content?: string;
  readonly replace?: readonly { readonly passage: string; readonly by: string }[];
  readonly delete?: boolean;
}

/** Le nouveau texte d'un fichier : le contenu donné, ou chaque passage remplacé, cité une fois exactement. PURE. */
export function leNouveauTexte(chemin: string, actuel: string | undefined, ch: Changement): { texte: string } | Refus {
  if (ch.content !== undefined) return { texte: ch.content };
  if (actuel === undefined) return refuser('passage_introuvable', `${chemin} does not exist: send its whole \`content\` to create it.`, { fichier: chemin });
  let texte = actuel;
  for (const r of ch.replace ?? []) {
    const premier = texte.indexOf(r.passage);
    if (premier < 0) return refuser('passage_introuvable', `This passage is not in ${chemin}: "${r.passage.slice(0, 120)}".`, { fichier: chemin });
    if (texte.indexOf(r.passage, premier + 1) >= 0) return refuser('passage_ambigu', `This passage appears more than once in ${chemin}: "${r.passage.slice(0, 120)}".`, { fichier: chemin, ligne: texte.slice(0, premier).split('\n').length });
    texte = texte.slice(0, premier) + r.by + texte.slice(premier + r.passage.length);
  }
  return { texte };
}

export async function appliquerDesChangements(c: Contexte, a: { project: string; work_session: string; why: string; changes: readonly Changement[]; remaining?: string; build?: boolean }): Promise<Rendu> {
  const p = await leChantier(c, a.project, a.work_session);
  if (!p.ok) return p.refus;
  const f = await lesFichiers(c, a.project);
  if (!f.ok) return f.refus;
  const ecrits = new Map<string, string>();
  const supprimes: string[] = [];
  const attendus: Record<string, string | null> = {};
  let taille = 0;
  const permis = lesPermisDuProjet(c, f.valeur);
  for (const ch of a.changes) {
    const formes = [ch.content !== undefined, (ch.replace?.length ?? 0) > 0, ch.delete === true].filter(Boolean).length;
    if (formes !== 1) return refuser('chemin_refuse', `${ch.path}: give exactly one of \`content\`, \`replace\` or \`delete\`.`, { fichier: ch.path, geste: 'Send each change with exactly one of `content`, `replace` or `delete`.' });
    if (ecrits.has(ch.path) || supprimes.includes(ch.path)) return refuser('chemin_refuse', `${ch.path} appears twice in this call.`, { fichier: ch.path, geste: 'Send one change per file.' });
    const refus = cheminRefuse(ch.path, ch.delete === true);
    if (refus) return refus;
    const actuel = f.valeur.get(ch.path);
    if (actuel !== undefined && ch.read_fingerprint !== empreinteDuFichier(actuel)) {
      return refuser('conflit', ch.read_fingerprint ? `${ch.path} changed since you read it.` : `${ch.path} already exists: give the \`read_fingerprint\` that \`read_files\` returned for it.`, { fichier: ch.path, fichiers: [ch.path] });
    }
    if (actuel === undefined && ch.read_fingerprint) return refuser('conflit', `${ch.path} no longer exists.`, { fichier: ch.path, fichiers: [ch.path] });
    attendus[ch.path] = actuel === undefined ? null : ch.read_fingerprint!;
    if (ch.delete) {
      if (actuel === undefined) return refuser('chemin_refuse', `${ch.path} does not exist: there is nothing to delete.`, { fichier: ch.path });
      supprimes.push(ch.path);
      continue;
    }
    const nouveau = leNouveauTexte(ch.path, actuel, ch);
    if ('refuse' in nouveau) return nouveau;
    const interdit = texteRefuse(permis, ch.path, nouveau.texte, actuel);
    if (interdit) return interdit;
    taille += nouveau.texte.length;
    if (taille > MAX_ECRIT) return refuser('chemin_refuse', 'This call writes more than 2 MB of text.', { geste: 'Send the changes in several calls.' });
    ecrits.set(ch.path, nouveau.texte);
  }
  const r = await c.projets.appliquer(c.compte, a.project, { chantier: a.work_session, attendus, ecrits, supprimes, pourquoi: a.why });
  if (!r.lu) return panne(r.pourquoi);
  if (!r.valeur.applique) {
    return 'conflit' in r.valeur ? refuser('conflit', `Someone changed the project since you read it (now version ${r.valeur.version}).`, { fichiers: r.valeur.conflit })
      : refuser('chantier_requis', 'The work session was closed.');
  }
  if (a.remaining !== undefined) await c.projets.noterLeReste(c.compte, a.project, a.work_session, a.remaining);
  const gestes = p.valeur.chantier!.gestes + 1;
  // Chaque changement se construit dans la même réponse (Antoine, 25/11, « comme Lovable » ; audit : « Thème astral »,
  // 8 versions écrites, aucun build). Un build rouge ne défait rien : les fichiers sont écrits, Claude corrige au tour.
  const build = a.build === false ? null : await leBuildDuChangement(c, a.project);
  return fait({
    version: r.valeur.version,
    written: [...ecrits].map(([chemin, t]) => ({ path: chemin, fingerprint: empreinteDuFichier(t) })),
    deleted: supprimes,
    ...(build ? { build } : { next: 'Not built (`build: false`): the next `apply_changes` builds, or run `build_preview`.' }),
    ...(gestes >= GESTES_D_UNE_LONGUE_CONVERSATION ? { long_conversation: LONGUE } : {}),
    ...([...ecrits.keys()].some((ch) => /^src\/.*\.tsx$/.test(ch)) && !(c.guidesLus ?? GUIDES_LUS).has(cleDuGuide(c, a.project, a.work_session)) ? { design_guide: DESIGN_GUIDE } : {}),
  });
}

/** Ce que montre chaque image d'un build, dans l'ordre des images : la page, l'écran, la tranche. PURE. */
/**
 * LE MOUVEMENT DIT À CLAUDE (Antoine, 08/12, « tout le travail d'une vraie agence design ») : chaque effet de studio joué
 * ou non en défilant, les blocs restés vides, les images prises en plein mouvement (après les captures) ; sans aucun effet
 * sur une face publique d'une direction qui bouge, le rappel du geste signature. Jamais un refus. PUR.
 */
export function leMouvementDit(m: Manifeste, mouvement: readonly MouvementDeLaPage[] | undefined, images: readonly { readonly page: string; readonly effet: string }[] | undefined, vu: boolean, publique: boolean): Record<string, unknown> | null {
  if (!vu) return null;
  const pages = mouvement ?? [];
  const casses = pages.flatMap((p) => p.effets.filter((e) => !e.joue).map((e) => `${p.page}: « ${e.nom} » did not move while scrolling`));
  const vides = pages.flatMap((p) => p.restesVides.map((t) => `${p.page}: a block with \`apparait\` stayed invisible in the middle of the screen (« ${t} »)`));
  const aucun = !pages.some((p) => p.effets.length > 0);
  const bouge = (m.direction.mouvement ?? 'vivant') !== 'immobile';
  if (!pages.length && !(aucun && bouge && publique)) return null;
  return {
    ...(pages.length ? { seen_while_scrolling: pages.map((p) => ({ page: p.page, effects: p.effets.map((e) => `${e.nom}: ${e.joue ? 'plays' : 'DOES NOT MOVE'}`), reveal_blocks: p.apparait })) } : {}),
    ...(images?.length ? { images_after_the_screens: images.map((x, i) => `${i + 1}. ${x.page}, « ${x.effet} » caught in motion, halfway through its scroll`) } : {}),
    ...(casses.length || vides.length ? { to_fix: [...casses, ...vides] } : {}),
    next: aucun && bouge && publique
      ? `No studio effect on these pages yet: give the site the signature gesture of its direction (\`intention.gesteSignature\`), drawn from its subject and its genre: an effect written for this site (marked \`data-effet\`) or one of \`@/briques/effets\` (rule \`les-effets-de-studio\`), where it serves the story. Never a refusal.`
      : 'Look at the images in motion as an art director: does each effect serve what it shows, at the right place, without hiding a text to read? Fix what does not move or stays empty. Never a refusal.',
  };
}

export function lesVuesDites(captures: readonly { readonly ecran: string; readonly page?: string; readonly partie?: number; readonly de?: number; readonly coupee?: number }[]): string[] {
  return captures.map((x, i) => `${i + 1}. ${x.page ?? '/'} on ${x.ecran === 'bureau' ? 'a desktop screen (1280 wide)' : 'a phone (390 wide)'}${x.de && x.de > 1 ? `, part ${x.partie} of ${x.de}` : ''}${x.coupee ? ` (the page goes on for ${x.coupee} more pixels, not shown)` : ''}`);
}

/** Le build d'après un changement, rendu dans la réponse de `apply_changes` : vert (l'aperçu) ou ses erreurs, à corriger. */
async function leBuildDuChangement(c: Contexte, id: string): Promise<Record<string, unknown>> {
  const b = await construireLApercu(c, { project: id });
  if (!estUnRefus(b)) {
    const { ok: _ok, project: _p, ...vert } = b as Record<string, unknown>;
    return vert;
  }
  return { green: false, code: b.code, errors: b.fait, ...(b.fichier ? { file: b.fichier } : {}), ...(b.ligne ? { line: b.ligne } : {}), next: b.geste, ...(b.arreter ? { stop: b.arreter } : {}) };
}

export async function configurerLeBackend(c: Contexte, a: { project: string; work_session: string; app_json: unknown; read_fingerprint: string; why: string }): Promise<Rendu> {
  const p = await leChantier(c, a.project, a.work_session);
  if (!p.ok) return p.refus;
  const f = await lesFichiers(c, a.project);
  if (!f.ok) return f.refus;
  const actuel = f.valeur.get('app.json');
  if (actuel !== undefined && a.read_fingerprint !== empreinteDuFichier(actuel)) {
    return refuser('conflit', 'app.json changed since you read it.', { fichier: 'app.json', fichiers: ['app.json'] });
  }
  const recu = leManifesteEnvoye(a.app_json, actuel);
  if (!recu.ok) return recu.refus;
  const m = recu.valeur.manifeste;
  // La base d'abord : une déclaration que la base refuse n'entre pas dans le projet.
  const pose = await poserLaBase(c.base, a.project, m, c.compte);
  if (!pose.posee) {
    return pose.motif.startsWith('create_app_schema') ? panne(pose.motif)
      : refuser('app_json_refuse', `The database refused this declaration: ${pose.motif}`, { fichier: 'app.json' });
  }
  const texte = derive('app.json', m);
  const r = await c.projets.appliquer(c.compte, a.project, { chantier: a.work_session, attendus: { 'app.json': actuel === undefined ? null : a.read_fingerprint },
    ecrits: new Map([['app.json', texte]]), supprimes: [], pourquoi: a.why });
  if (!r.lu) return panne(r.pourquoi);
  if (!r.valeur.applique) return 'conflit' in r.valeur ? refuser('conflit', 'app.json changed while the database was laid out.', { fichiers: r.valeur.conflit }) : refuser('chantier_requis', 'The work session was closed.');
  await c.projets.marquerLaBase(c.compte, a.project, m.nom);
  return fait({
    ...recu.valeur.dit,
    version: r.valeur.version, app_json: { fingerprint: empreinteDuFichier(texte) }, database: `laid out (${pose.groupes} steps); the access rules come from app.json`,
    next: 'The types of the tables changed: read src/donnees/types.ts again with `read_files` before using them.',
    ...(onSInscrit(m) ? { tell_the_person: CE_QU_IL_FAUT_DIRE_DE_L_INSCRIPTION } : {}),
  });
}

/**
 * Une app où l'on s'inscrit seul (un rôle obtenu par inscription ou par paiement) : par défaut, l'inscrit confirme son
 * adresse avant d'entrer ; la personne le règle dans la console. Antoine, 27/11 : bloqué à l'entrée de sa propre app
 * (« ce courriel n'est pas encore confirmé ») sans savoir que le réglage existe ; Claude doit le lui dire.
 */
export const onSInscrit = (m: Pick<Manifeste, 'roles'>): boolean => m.roles.some((r) => r.obtenu === 'inscription' || r.obtenu === 'paiement');
export const CE_QU_IL_FAUT_DIRE_DE_L_INSCRIPTION = 'Tell the person, in their language, once: people who sign up to this app confirm their e-mail address with a link before entering (the default). They can switch e-mail validation off or on in the vavi console, Settings > Functions ("Réglages > Fonctions"), for this project.';

/**
 * Le guide de design de l'app (`lib/design/le-guide`) : ce que les pages doivent être et les règles qui la concernent, en
 * mots seuls. INCIDENT 25/11 (essai « Thème astral ») : le guide joignait des captures (des sites de marque, un projet
 * généré par constructor), que Claude.ai montrait à la personne en vignettes ; Claude conçoit seul (Antoine, 25/11 15h30).
 */
export async function leGuideDuDesign(c: Contexte, a: { project?: string; nature?: Manifeste['nature'] }): Promise<Rendu> {
  // Avant le projet (26/11) : comment écrire la direction d'app.json, et le langage qu'elle servira.
  if (!a.project) return fait(leGuideAvantLeProjet(a.nature));
  const p = await leProjet(c, a.project);
  if (!p.ok) return p.refus;
  const f = await lesFichiers(c, a.project);
  if (!f.ok) return f.refus;
  const arbre = await lArbreLu(f.valeur, c.magasin);
  if (!arbre.lu) return refuser('app_json_refuse', `app.json does not hold: ${arbre.erreurs.join(' | ')}`, { fichier: 'app.json' });
  const g = leGuideDeDesign(arbre.manifeste);
  (c.guidesLus ?? GUIDES_LUS).add(cleDuGuide(c, a.project, p.valeur.chantier?.id));
  return fait({ ...(g.direction ? { your_direction: g.direction } : {}), guide: g.guide, visual_language: g.langage, rules: g.regles.map((r) => r.texte) });
}

/**
 * Des photos réelles pour l'app : la banque de la plateforme cherche chaque sujet, la photo retenue est posée sous son nom
 * dans `src/images.json` (que Claude n'écrit pas), en une version ; une page la montre par `<Photo nom="…" />`.
 */
export async function chercherDesImages(c: Contexte, a: { project: string; work_session: string; images: readonly { name: string; subject: string; alt: string; replace?: boolean }[] }): Promise<Rendu> {
  const p = await leChantier(c, a.project, a.work_session);
  if (!p.ok) return p.refus;
  if (!c.banque) return refuser('plateforme_en_panne', 'No photo bank is plugged into this vavi server yet.', { geste: 'Write the pages without photos for now (a drawing, a colour block), and tell the person photos will come.' });
  const f = await lesFichiers(c, a.project);
  if (!f.ok) return f.refus;
  const actuel = f.valeur.get(CHEMIN_DES_IMAGES);
  const demandes: DemandeDImage[] = a.images.map((x) => ({ nom: x.name, sujet: x.subject, alt: x.alt, ...(x.replace ? { remplacer: true } : {}) }));
  const r = await poserLesImages(actuel, demandes, c.banque).catch((e: unknown) => ({ erreur: String((e as Error)?.message ?? e).slice(0, 200), cle: e instanceof CleDeLaBanqueRefusee, quota: e instanceof QuotaDeLaBanqueAtteint }));
  if ('erreur' in r && r.quota) return refuser('plateforme_en_panne', 'The photo bank has served all of this hour\'s searches for vavi.', { geste: 'Write the pages now with the photos already set, or a drawing or a colour block where a photo is missing, and call `search_images` again in an hour for the missing ones. Tell the person photos are coming, nothing for them to do.' });
  // Une clé refusée ne se lève pas en réessayant (Antoine, 26/11 : deux 401 de suite, Claude relancé pour rien).
  if ('erreur' in r && r.cle) return refuser('plateforme_en_panne', 'The photo bank refuses this vavi server\'s key: trying again will not help.', { geste: 'Do not call `search_images` again in this conversation. Write the pages without photos (a drawing, a colour block), and tell the person that vavi\'s photo bank is being repaired on vavi\'s side, nothing for them to do.' });
  if ('erreur' in r) return refuser('plateforme_en_panne', `The photo bank did not answer (${r.erreur}).`, { geste: 'Try again in a moment, or write the page without photos.' });
  if (r.texte === null) return fait({ images: r.dits, written: false });
  const w = await c.projets.appliquer(c.compte, a.project, { chantier: a.work_session, attendus: { [CHEMIN_DES_IMAGES]: actuel === undefined ? null : empreinteDuFichier(actuel) },
    ecrits: new Map([[CHEMIN_DES_IMAGES, r.texte]]), supprimes: [], pourquoi: 'photos chosen for the pages' });
  if (!w.lu) return panne(w.pourquoi);
  if (!w.valeur.applique) return 'conflit' in w.valeur ? refuser('conflit', 'The photos changed while they were searched.', { fichiers: w.valeur.conflit }) : refuser('chantier_requis', 'The work session was closed.');
  // Claude VOIT chaque photo posée (28/11) : une vignette par nom, dans l'ordre de `shown_below`.
  const banque = c.banque;
  const vignettes = banque.vignette ? await Promise.all(r.posees.map(async (x) => ({ nom: x.nom, jpeg: await banque.vignette!(x.source).catch(() => null) }))) : [];
  const montrees = vignettes.filter((x): x is { nom: string; jpeg: Buffer } => x.jpeg !== null);
  return fait({ version: w.valeur.version, images: r.dits,
    ...(montrees.length ? { shown_below: montrees.map((x) => x.nom), look: 'Each photo set, in this order. Keep a photo only if it shows the subject of its page and shares the light and colour of the others (all warm, all cool, or all black and white); otherwise call `search_images` again for that name with `replace: true`, in other concrete words if needed.' } : {}),
    next: 'Show each set photo with `<Photo nom="…" />` from `@/briques/Photo` (a name not set does not compile), then run `build_preview`.',
    ...(montrees.length ? { _images: montrees.map((x) => ({ data: x.jpeg.toString('base64'), mimeType: 'image/jpeg' })) } : {}) });
}

/**
 * Les images d'un site que la personne nomme, reprises sous SA déclaration de droits (Antoine, 26/11) : chacune lue par la
 * porte de sortie (https, aucune adresse interne, chaque redirection revalidée), gardée au magasin, posée dans
 * `src/images.json` avec la déclaration, la date et l'adresse d'origine, en une version.
 */
export async function reprendreDesImages(c: Contexte, a: { project: string; work_session: string; rights: string; images: readonly { name: string; url: string; alt: string; credit?: string }[] }): Promise<Rendu> {
  const p = await leChantier(c, a.project, a.work_session);
  if (!p.ok) return p.refus;
  const magasin = c.magasin;
  if (!magasin) return refuser('plateforme_en_panne', 'The storage of the photos is not configured on this vavi server.', { geste: 'Use `search_images`, or write the page without these photos for now.' });
  const f = await lesFichiers(c, a.project);
  if (!f.ok) return f.refus;
  const actuel = f.valeur.get(CHEMIN_DES_IMAGES);
  const r = await reprendreLesImages(actuel, a.images.slice(0, REPRISES_MAX).map((x) => ({ nom: x.name, url: x.url, alt: x.alt, credit: x.credit })),
    { declaration: a.rights.trim(), le: new Date().toISOString() }, {
      projet: a.project, adresse: c.adresse,
      lire: async (url) => {
        const s = await fetchSortantEnOctets(url, { hotesAutorises: [], toutHotePublic: true, tailleMaxOctets: TAILLE_MAX_D_UNE_PHOTO, transport: c.sortie, resolveur: c.resolveur })
          .catch((e: unknown) => `the site did not answer: ${String((e as Error)?.message ?? e).slice(0, 120)}`);
        if (typeof s === 'string') return s;
        if ('raison' in s) return `refused by vavi's gate: ${s.detail}`;
        return s.ok ? { octets: s.octets, coupe: s.coupe } : `the site answered ${s.statut}`;
      },
      garder: (cle, octets, format) => magasin.poser(cle, Buffer.from(octets), { type: format.type, cache: 'public, max-age=31536000, immutable' }),
    });
  if (r.texte === null) return fait({ images: r.dits, written: false, next: 'No image was taken: read the reasons, give the direct image addresses, or use `search_images`.' });
  const w = await c.projets.appliquer(c.compte, a.project, { chantier: a.work_session, attendus: { [CHEMIN_DES_IMAGES]: actuel === undefined ? null : empreinteDuFichier(actuel) },
    ecrits: new Map([[CHEMIN_DES_IMAGES, r.texte]]), supprimes: [], pourquoi: `images taken from ${[...new Set(a.images.map((x) => { try { return new URL(x.url).hostname; } catch { return '?'; } }))].join(', ')}, rights declared by the person: "${a.rights.trim().slice(0, 200)}"` });
  if (!w.lu) return panne(w.pourquoi);
  if (!w.valeur.applique) return 'conflit' in w.valeur ? refuser('conflit', 'The photos changed while they were taken.', { fichiers: w.valeur.conflit }) : refuser('chantier_requis', 'The work session was closed.');
  return fait({ version: w.valeur.version, images: r.dits, next: 'Show each set image with `<Photo nom="…" />` from `@/briques/Photo`, then run `build_preview`. vavi keeps the person\'s declaration with each image; it does not judge the rights.' });
}

/**
 * Les vidéos de l'app (Antoine, 04/12) : déclarées dans `src/videos.json` ; celles qui ont une adresse sont lues par la porte
 * de sortie, reconnues (MP4, WebM), gardées au magasin sous leur empreinte, avec la déclaration de droits de la personne ; les
 * autres attendent le fichier que le propriétaire dépose dans « Gérer le contenu ». En une version.
 */
export async function poserDesVideos(c: Contexte, a: { project: string; work_session: string; rights?: string; videos: readonly { name: string; alt: string; poster?: string; url?: string }[] }): Promise<Rendu> {
  const p = await leChantier(c, a.project, a.work_session);
  if (!p.ok) return p.refus;
  const avecAdresse = a.videos.filter((x) => x.url);
  const droits = (a.rights ?? '').trim();
  const magasin = c.magasin;
  const f = await lesFichiers(c, a.project);
  if (!f.ok) return f.refus;
  const actuel = f.valeur.get(CHEMIN_DES_VIDEOS);
  const declarees = a.videos.slice(0, VIDEOS_MAX);
  const d = avecLesVideosDeclarees(actuel, declarees.map((x) => ({ nom: x.name, alt: x.alt, affiche: x.poster })), new Set(Object.keys(lireLesImages(f.valeur.get(CHEMIN_DES_IMAGES)))));
  let texte = d.texte;
  const dits = [...d.dits];
  for (const x of declarees.filter((v) => v.url)) {
    // Réparé, jamais refusé (D2) : la vidéo est déclarée, son fichier attend ce qui manque.
    if (droits.length < 10) { dits.push(`${x.name}: file not taken (no declaration of rights: ask the person whether it is theirs, then call again with their words in \`rights\`); it waits for the owner's file.`); continue; }
    if (!magasin) { dits.push(`${x.name}: file not taken (the storage of the videos is not configured on this vavi server); it waits for the owner's file.`); continue; }
    const s = await fetchSortantEnOctets(x.url!, { hotesAutorises: [], toutHotePublic: true, tailleMaxOctets: TAILLE_MAX_D_UNE_VIDEO, delaiMs: 120_000, transport: c.sortie, resolveur: c.resolveur })
      .catch((e: unknown) => `the site did not answer: ${String((e as Error)?.message ?? e).slice(0, 120)}`);
    const raison = typeof s === 'string' ? s : 'raison' in s ? `refused by vavi's gate: ${s.detail}` : !s.ok ? `the site answered ${s.statut}` : s.coupe ? `larger than ${TAILLE_MAX_D_UNE_VIDEO / 1024 / 1024} MB` : null;
    if (raison || typeof s === 'string' || 'raison' in s) { dits.push(`${x.name}: file not taken (${raison}); it waits for the owner's file.`); continue; }
    const format = leFormatDUneVideo(s.octets);
    if (!format) { dits.push(`${x.name}: file not taken (${estUnMov(s.octets) ? 'a QuickTime .mov, which only Safari plays: the person exports it as MP4' : 'not an MP4 or WebM video: give the direct address of the file, read in <video src> or <source src>'}); it waits for the owner's file.`); continue; }
    const fichier = leFichierDeLaVideo(s.octets, format);
    try { await magasin.poser(laCleDeLaVideo(a.project, fichier), Buffer.from(s.octets), { type: format.type, cache: 'public, max-age=31536000, immutable' }); } catch { dits.push(`${x.name}: file not taken (vavi could not store it; try again in a moment).`); continue; }
    const r = avecLeFichierDeLaVideo(texte, x.name, { source: `${c.adresse}/videos/${a.project}/${fichier}`, type: format.type, reprise: { depuis: x.url!, droits, le: new Date().toISOString() } });
    if (r.ok) { texte = r.texte; dits.push(`${x.name}: file set (${Math.round(s.octets.length / 1024 / 1024 * 10) / 10} MB).`); }
  }
  const sansFichier = Object.entries(lireLesVideos(texte)).filter(([n, v]) => declarees.some((x) => x.name === n) && !v.source).map(([n]) => n);
  if (texte === actuel) return fait({ videos: dits, written: false, next: 'Nothing changed.' });
  const w = await c.projets.appliquer(c.compte, a.project, { chantier: a.work_session, attendus: { [CHEMIN_DES_VIDEOS]: actuel === undefined ? null : empreinteDuFichier(actuel) },
    ecrits: new Map([[CHEMIN_DES_VIDEOS, texte]]), supprimes: [], pourquoi: `videos declared: ${declarees.map((x) => x.name).join(', ')}${avecAdresse.length ? `, rights declared by the person: "${droits.slice(0, 200)}"` : ''}` });
  if (!w.lu) return panne(w.pourquoi);
  if (!w.valeur.applique) return 'conflit' in w.valeur ? refuser('conflit', 'The videos changed meanwhile.', { fichiers: w.valeur.conflit }) : refuser('chantier_requis', 'The work session was closed.');
  return fait({ version: w.valeur.version, videos: dits,
    ...(sansFichier.length ? { waiting_for_a_file: sansFichier, tell_the_person: 'Say in their words that the page shows the waiting photo until they drop their video file in the console, « Gérer le contenu » › Vidéos (MP4, 60 MB at most).' } : {}),
    next: 'Show each video with `<Video nom="…" />` (an opening video: `<Video nom="…" ouverture className="…" />`) from `@/briques/Video`, then run `build_preview`.' });
}

/**
 * Le titre et la description dans Google de pages du site (`src/referencement.json`), que Claude règle quand la personne
 * le demande (INCIDENT 14/12, La Beauté du Geste : Claude répondait « je n'y ai pas accès en écriture » et renvoyait à la
 * console ; Antoine : ne pas brider Claude). Le même fichier que l'écran Référencement : ce que l'outil ne nomme pas
 * garde le choix du propriétaire. Réparé, jamais refusé (D2) ; une page inconnue est dite.
 */
export async function reglerLeReferencement(c: Contexte, a: { project: string; work_session: string; pages: readonly { address: string; title?: string; description?: string; hidden?: boolean }[] }): Promise<Rendu> {
  const p = await leChantier(c, a.project, a.work_session);
  if (!p.ok) return p.refus;
  const f = await lesFichiers(c, a.project);
  if (!f.ok) return f.refus;
  const actuel = f.valeur.get(CHEMIN_DU_REFERENCEMENT);
  const r = avecLesPagesReglees(actuel, a.pages.map((x) => ({ adresse: x.address, titre: x.title, description: x.description, cachee: x.hidden })));
  if (!r.ok) return panne(`src/referencement.json does not read: ${r.detail}`);
  const publiques = new Set(lesPagesPubliques(new Map([...f.valeur].filter(([ch]) => !estFige(ch)))));
  const inconnues = a.pages.map((x) => (x.address.startsWith('/') ? x.address : `/${x.address}`).replace(/(.)\/+$/, '$1')).filter((x) => !publiques.has(x));
  const dits = [...r.dits, ...inconnues.map((x) => `${x}: not a public page of the app (yet); its choice is kept for when it exists`)];
  if (r.texte === actuel) return fait({ written: false, said: dits, next: 'Nothing changed.' });
  const w = await c.projets.appliquer(c.compte, a.project, { chantier: a.work_session, attendus: { [CHEMIN_DU_REFERENCEMENT]: actuel === undefined ? null : empreinteDuFichier(actuel) },
    ecrits: new Map([[CHEMIN_DU_REFERENCEMENT, r.texte]]), supprimes: [], pourquoi: `titres et descriptions Google : ${a.pages.map((x) => x.address).join(', ')}` });
  if (!w.lu) return panne(w.pourquoi);
  if (!w.valeur.applique) return 'conflit' in w.valeur ? refuser('conflit', 'The search settings changed meanwhile (the owner in the console): call again.', { fichiers: w.valeur.conflit }) : refuser('chantier_requis', 'The work session was closed.');
  return fait({ version: w.valeur.version, written: true, pages: JSON.parse(r.texte).pages, ...(dits.length ? { said: dits } : {}),
    next: 'Run `build_preview`: the preview carries them; they reach Google once the person presses « Publier ». The owner sees and changes them in the console, Search (SEO).' });
}

/**
 * Un fichier rangé dans le champ `fichier` ou `image` d'une ligne (INCIDENT 09/12, OneBotBike : Claude renvoyait la personne
 * déposer les manuels PDF elle-même, « vavi ne me laisse pas déposer de fichier » ; Antoine : « vavi ne doit pas empêcher de
 * déposer des fichiers »). Avec une adresse : lu par la porte de sortie (https, aucune adresse interne), reconnu à ses octets,
 * rangé sous la déclaration de la personne par le chemin des pièces jointes (la base décide). Sans adresse (un fichier joint
 * à la conversation, que Claude ne peut pas transmettre) : le lien de la console où la personne le dépose. Réparé, jamais
 * refusé (D2) : chaque fichier dit ce qui lui est arrivé.
 */
export async function deposerDesFichiers(c: Contexte, a: { project: string; rights?: string; files: readonly { table: string; column: string; row?: string; where?: Readonly<Record<string, string>>; url?: string; name?: string }[] }): Promise<Rendu> {
  const p = await leProjet(c, a.project);
  if (!p.ok) return p.refus;
  const f = await lesFichiers(c, a.project);
  if (!f.ok) return f.refus;
  const m = leManifesteStocke(f.valeur.get('app.json'));
  if (!m.lu) return refuser('app_json_refuse', `app.json does not hold: ${m.erreurs.join(' | ')}`, { fichier: 'app.json' });
  if (!p.valeur.basePoseeLe) return refuser('app_json_refuse', 'The database of this app is not laid out yet.', { fichier: 'app.json', geste: 'Declare the table and its `fichier` field with `configure_backend` first.' });
  const droits = (a.rights ?? '').trim();
  const mo = OCTETS_D_UNE_PIECE / 1024 / 1024;
  const versLaConsole = (table: string, ligne?: string): string => `${c.adresse}/projets/${a.project}/donnees?${new URLSearchParams({ table, ...(ligne ? { ligne } : {}) })}`;
  const dits: Record<string, unknown>[] = [];
  for (const x of a.files.slice(0, 8)) {
    const dit = (etat: string, plus: Record<string, unknown> = {}) => dits.push({ table: x.table, column: x.column, ...(x.url ? { url: x.url } : {}), result: etat, ...plus });
    const t = m.manifeste.tables.find((y) => y.nom === x.table);
    const champ = t?.champs.find((y) => y.nom === x.column);
    if (!t || !champ || (champ.type !== 'fichier' && champ.type !== 'image')) {
      const permis = m.manifeste.tables.flatMap((y) => y.champs.filter((z) => z.type === 'fichier' || z.type === 'image').map((z) => `${y.nom}.${z.nom}`));
      dit(`not taken: ${!t ? `no table « ${x.table} »` : `« ${x.table}.${x.column} » is not a \`fichier\` or \`image\` field`}`, { file_fields: permis,
        next: permis.length ? 'Name one of `file_fields`.' : 'Add a field of type `fichier` (or `image`) to the table with `configure_backend`, then call again.' });
      continue;
    }
    let ligne = x.row && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x.row) ? x.row.toLowerCase() : null;
    if (!ligne && x.where && Object.keys(x.where).length && c.lignes) {
      const r = await c.lignes.trouver(a.project, x.table, x.where);
      if (!r.lu) { dit(`not taken: the rows could not be read (${r.pourquoi})`); continue; }
      if (r.valeur.length !== 1) {
        dit(`not taken: ${r.valeur.length === 0 ? 'no row' : `${r.valeur.length} rows`} of « ${x.table} » match ${JSON.stringify(x.where)}`, { next: 'Name the row by other values that only it has (an exact value of one of its fields), or give `row`.', console: versLaConsole(x.table) });
        continue;
      }
      ligne = r.valeur[0]!;
    }
    if (!ligne) { dit('not taken: name the row with `row` (its id) or `where` (exact values of its fields)', { console: versLaConsole(x.table) }); continue; }
    const depot = versLaConsole(x.table, ligne);
    if (!x.url) { dit('waiting for the person', { drop_here: depot, tell_the_person: `A file attached in this conversation does not reach vavi: give them this link, where they choose the file on their computer and press « Enregistrer » (${mo} MB at most).` }); continue; }
    if (droits.length < 10) { dit('not taken: no declaration of rights (ask the person whether the file is theirs or that they may publish it, then call again with their words in `rights`)', { drop_here: depot }); continue; }
    if (!c.lignes) { dit('not taken: this vavi server cannot store files of rows yet', { drop_here: depot }); continue; }
    const s = await fetchSortantEnOctets(x.url, { hotesAutorises: [], toutHotePublic: true, tailleMaxOctets: OCTETS_D_UNE_PIECE, delaiMs: 120_000, transport: c.sortie, resolveur: c.resolveur })
      .catch((e: unknown) => `the site did not answer: ${String((e as Error)?.message ?? e).slice(0, 120)}`);
    const raison = typeof s === 'string' ? s : 'raison' in s ? `refused by vavi's gate: ${s.detail}` : !s.ok ? `the site answered ${s.statut}` : s.coupe ? `larger than ${mo} MB` : null;
    if (raison || typeof s === 'string' || 'raison' in s) { dit(`not taken (${raison})`, { drop_here: depot }); continue; }
    const genre = leGenreDuFichier(s.octets);
    if (genre === null || genre === 'page_web') { dit(`not taken (${genre === null ? 'the file is empty' : 'the address gives a web page, not the file: give the direct address of the file itself, the one its « download » link points to'})`, { drop_here: depot }); continue; }
    if (champ.type === 'image' && !genre.image) { dit('not taken (an `image` field takes a JPEG, PNG or WebP image)', { drop_here: depot }); continue; }
    const nt = leNomEtLeType(x.url, genre, x.name);
    const j = await c.lignes.joindre(a.project, c.compte, { table: x.table, id: ligne, colonne: x.column }, { nom: nt.nom, octets: s.octets, type: nt.type });
    if (!j.lu) { dit(`not taken (${j.pourquoi})`, { drop_here: depot }); continue; }
    console.info(`[MCP] ${a.project.slice(0, 8)} fichier rangé dans ${x.table}.${x.column} (${s.octets.length} octets, droits : « ${droits.slice(0, 80)} »)`);
    dit('file set', { name: j.valeur.nom, size_mb: Math.round(j.valeur.taille / 1024 / 1024 * 10) / 10, row: ligne, see: depot });
  }
  return fait({ files: dits, next: 'The file is in the row now, in the preview and on the published site alike: nothing to publish for it. The page that shows the row reads its field `{ nom, taille }` and downloads it with `recevoirDeLaPlateforme(\'pieces/<projet>\', { geste: \'ouvrir\', table, id, colonne })`; a visitor opens it when everyone may read the table. Tell the person, in their words, what was set and what still waits for them.' });
}

/**
 * Des paquets npm pour l'app (décision d'Antoine du 25/11 : « Ouverts, vérifiés au build ») : chacun vérifié au registre
 * (existe, version exacte, non déprécié, sans script d'installation, de taille bornée), puis posé dans
 * `vavi-paquets.json` (que Claude n'écrit pas), en une version ; le build l'installe sans scripts, hors du bac à sable.
 * Remplace le refus `paquet_inconnu` de tout paquet hors du gabarit.
 */
export async function ajouterDesPaquets(c: Contexte, a: { project: string; work_session: string; packages: readonly { name: string; version?: string }[] }): Promise<Rendu> {
  const p = await leChantier(c, a.project, a.work_session);
  if (!p.ok) return p.refus;
  const f = await lesFichiers(c, a.project);
  if (!f.ok) return f.refus;
  const actuel = f.valeur.get(CHEMIN_DES_PAQUETS);
  const deja = lesPaquetsAjoutes(actuel);
  const v = await verifierAuRegistre(a.packages, c.permis, c.registre ?? fetch);
  if (!v.lu) return refuser('paquet_inconnu', v.pourquoi, { geste: 'Choose another package (pure JavaScript, maintained), or another exact version, and call `add_packages` again; or build that part yourself.' });
  const tous = { ...deja, ...v.valeur };
  if (Object.keys(tous).length > PAQUETS_MAX) return refuser('paquet_inconnu', `An app holds at most ${PAQUETS_MAX} added packages (it would have ${Object.keys(tous).length}).`, { geste: 'Build the smaller parts yourself instead of adding a package for each.' });
  const dejaDansLeGabarit = a.packages.map((x) => x.name.trim().toLowerCase()).filter((n) => c.permis.includes(n));
  const dit = { added: v.valeur, ...(dejaDansLeGabarit.length ? { already_in_the_template: dejaDansLeGabarit } : {}) };
  const texte = leFichierDesPaquets(tous);
  if (texte === actuel || Object.keys(v.valeur).length === 0) return fait({ ...dit, written: false, next: 'Import them in your pages, then run `build_preview`.' });
  const w = await c.projets.appliquer(c.compte, a.project, { chantier: a.work_session, attendus: { [CHEMIN_DES_PAQUETS]: actuel === undefined ? null : empreinteDuFichier(actuel) },
    ecrits: new Map([[CHEMIN_DES_PAQUETS, texte]]), supprimes: [], pourquoi: `packages added: ${Object.entries(v.valeur).map(([n, x]) => `${n}@${x}`).join(', ')}` });
  if (!w.lu) return panne(w.pourquoi);
  if (!w.valeur.applique) return 'conflit' in w.valeur ? refuser('conflit', 'The packages changed while they were checked.', { fichiers: w.valeur.conflit }) : refuser('chantier_requis', 'The work session was closed.');
  return fait({ version: w.valeur.version, ...dit, next: 'Import them in your pages (their types come with them, or write a small `declare module` in src/), then run `build_preview`. The build installs them without install scripts.' });
}

export async function poserUnSecret(c: Contexte, a: { project: string; name: string; value: string }): Promise<Rendu> {
  const p = await leProjet(c, a.project);
  if (!p.ok) return p.refus;
  // Un connecteur (son adresse, sa clé) ne se branche que dans la console, par la personne : jamais une adresse choisie ici.
  if (a.name.startsWith(PREFIXE_DU_SECRET)) {
    return refuser('confirmation_requise', `A connector is plugged in by the person in the vavi console: ${c.adresse}/projets/${a.project}/connecteurs. The page then calls \`capacites.connecteur.appeler('<name>', { chemin })\`.`);
  }
  // Un calendrier extérieur (Airbnb, Booking…) se branche dans la console : vavi le relit lui-même.
  if (a.name.startsWith(PREFIXE_DU_CALENDRIER)) {
    return refuser('confirmation_requise', `An outside calendar (Airbnb, Booking…) is plugged in by the person in the vavi console: ${c.adresse}/projets/${a.project}/calendriers. vavi reads it every 15 minutes and before each payment; nothing to write in the app.`);
  }
  // La clé des appels entrants (01/12) : vavi la crée dans la console, elle ne passe jamais par la conversation.
  if (a.name === SECRET_DES_APPELS_ENTRANTS) {
    return refuser('confirmation_requise', `The incoming key of the app is made by vavi when the person presses « Créer la clé » in the console: ${c.adresse}/projets/${a.project}/agents. Never ask for it in the conversation.`);
  }
  const r = await c.projets.poserUnSecret(c.compte, a.project, a.name, c.scellerUnSecret(a.project, a.name, a.value));
  if (!r.lu) return panne(r.pourquoi);
  // Une clé Twilio posée dans une app dont un agent répond au téléphone : le numéro se branche dès que les trois y sont.
  let telephone: string | null = null;
  if (c.brancherLeTelephone && a.name.startsWith('TWILIO_')) {
    const f = await c.projets.fichiers(c.compte, a.project);
    const agents = (() => { try { return (JSON.parse(f.lu ? f.valeur.get('app.json') ?? '{}' : '{}') as { agents?: { reveil?: { type?: string } }[] }).agents ?? []; } catch { return []; } })();
    if (Array.isArray(agents) && agents.some((x) => x?.reveil?.type === 'appel')) telephone = await c.brancherLeTelephone(a.project);
  }
  // La valeur n'est jamais répétée : ni ici, ni au journal.
  return fait({ stored: a.name, note: 'The value is stored encrypted and is never shown again. The app reaches it only through its capabilities, on the server.', ...(telephone ? { phone: telephone } : {}) });
}

const ligneDe = (fait: string): number | undefined => { const m = /ligne (\d+)/.exec(fait); return m ? Number(m[1]) : undefined; };
const TEXTES_DU_DIST = /\.(js|mjs|css|html|json|txt|map)$/;

export async function construireLApercu(c: Contexte, a: { project: string; pages?: readonly string[] }): Promise<Rendu> {
  const p = await leProjet(c, a.project);
  if (!p.ok) return p.refus;
  if (!c.magasin) return refuser('plateforme_en_panne', 'The storage of the builds is not configured on this vavi server.');
  const f = await lesFichiers(c, a.project);
  if (!f.ok) return f.refus;
  const arbre = await lArbreLu(f.valeur, c.magasin);
  if (!arbre.lu) return refuser('app_json_refuse', `app.json does not hold: ${arbre.erreurs.join(' | ')}`, { fichier: 'app.json' });
  // Un fichier hors de src/ et public/, écrit avant la vague 0, n'entre jamais dans un build : Claude le retire.
  const dehors = [...f.valeur.keys()].filter((ch) => ch !== 'app.json' && !estFige(ch) && !dansLePerimetre(ch));
  if (dehors.length) {
    return refuser('chemin_refuse', `These files are outside src/ and public/ and cannot be built: ${dehors.slice(0, 20).join(', ')}.`,
      { fichier: dehors[0]!, fichiers: dehors.slice(0, 20), geste: 'Move their content under src/ or public/ if you need it, then delete them with `apply_changes` (`delete: true`).' });
  }
  const deja = await c.projets.leBuild(c.compte, a.project, arbre.empreinte);
  if (deja.lu && deja.valeur?.vert) {
    compterLeBuild(c, a.project, true);
    const designe = await c.projets.publierLApercu(c.compte, a.project, arbre.empreinte);
    return fait({ project: a.project, green: true, preview_url: urlDeLApercu(c, a.project), owner_url: urlDuProprietaire(c, a.project), card_elsewhere: laFicheAilleurs({ id: a.project }), draft_url: urlDuBrouillon(c, a.project, arbre.empreinte), fingerprint: arbre.empreinte, rebuilt: false,
      preview_updated: designe.lu, note: 'Nothing changed since the last green build.' });
  }
  // Des chemins relatifs : le même build sert l'aperçu, le brouillon et le site public (`poserLEnvironnement`).
  const b = await c.construire(arbre.construit, './');
  if (!b.construite && b.etape === 'bac_a_sable') {
    console.error(`[build] bac à sable fermé : ${b.ecarts[0]?.fait ?? ''}`);
    return refuser('plateforme_en_panne', 'The isolated build environment could not start on this vavi server; nothing was built. This is not caused by your files.');
  }
  if (!b.construite) {
    await c.projets.enregistrerUnBuild(c.compte, a.project, { empreinte: arbre.empreinte, vert: false, ecarts: b.ecarts });
    const premier = b.ecarts[0];
    const liste = b.ecarts.slice(0, 15).map((e) => `${e.fichier ?? '?'}: ${e.fait}`).join(' | ');
    const rouges = compterLeBuild(c, a.project, false);
    const r = refuser('build_rouge', `The build failed at the ${b.etape === 'types' ? 'type check' : b.etape === 'build' ? 'bundling' : 'installation of the packages'} (${b.ecarts.length} error(s)): ${liste}`,
      { ...(premier?.fichier ? { fichier: premier.fichier } : {}), ...(premier && ligneDe(premier.fait) ? { ligne: ligneDe(premier.fait) } : {}) });
    return rouges >= BUILDS_ROUGES_AVANT_L_ARRET ? { ...r, arreter: ARRETER_APRES_LES_ROUGES } : r;
  }
  for (const [chemin, octets] of b.dist) {
    if (!TEXTES_DU_DIST.test(chemin)) continue;
    const s = unSecretDans(octets.toString('utf8'));
    if (s) return refuser('secret_dans_le_code', `The built app would ship what looks like a secret (${s.sorte}) in ${chemin}.`, { fichier: chemin });
  }
  // Les pages publiques, rendues en visiteur, s'ajoutent au dist à côté de la coquille : lisibles sans JavaScript. Ce
  // rendu ne sert qu'aux moteurs de recherche, et l'aperçu n'est jamais référencé : sur le serveur, il se fait APRÈS la
  // réponse (25/11 : « le succès passe aussi par la rapidité »), et ses pages rejoignent le même build. Le temps de chaque
  // étape est dit.
  const racine = racineDuBuild(a.project, arbre.empreinte);
  const magasin = c.magasin;
  const preRendre = async () => {
    const pre = await c.preRendre(a.project, b.dist, arbre.manifeste).catch((e: unknown) => ({ erreur: String((e as Error)?.message ?? e) }));
    if (pre && 'fichiers' in pre && pre.fichiers.size > 0) await publierLeDist(magasin, racine, new Map([...b.dist, ...pre.fichiers]));
    return pre;
  };
  const t0 = Date.now();
  let pre: Awaited<ReturnType<typeof preRendre>> | 'en_fond' = 'en_fond';
  try {
    await publierLeDist(magasin, racine, b.dist);
    if (c.enArrierePlan) {
      c.enArrierePlan(`pré-rendu ${a.project}`, async () => {
        const t = Date.now(); const r = await preRendre();
        console.log(`[build_preview] ${a.project} pré-rendu ${Date.now() - t} ms${r && 'erreur' in r ? ` : ${r.erreur.slice(0, 200)}` : ''}`);
      });
    } else pre = await preRendre();
  } catch (e) {
    return refuser('plateforme_en_panne', `The build is green but could not be stored (${(e as Error).message}).`);
  }
  const temps = { build: b.duree, store: Date.now() - t0 };
  console.log(`[build_preview] ${a.project} build ${temps.build} ms, envoi ${temps.store} ms`);
  await c.projets.enregistrerUnBuild(c.compte, a.project, { empreinte: arbre.empreinte, vert: true, ecarts: [] });
  compterLeBuild(c, a.project, true);
  // LA RECETTE REJOUÉE À CHAQUE APERÇU VERT (Antoine, 27/11) : en arrière-plan, sans modèle ; son passage se lit par
  // `get_project_state` et dans la console.
  // Avec ou sans cahier : la recette de base (chaque page s'ouvre pour qui elle est faite) est toujours jouée (08/12).
  const recette = Boolean(c.enArrierePlan);
  if (recette) c.enArrierePlan!(`recette ${a.project}`, async () => { await jouerLaRecette(c, a.project, 'apercu'); });
  // Un build vert DEVIENT l'aperçu (24/11, retour d'Antoine : la console disait « pas encore d'aperçu » après un build
  // vert) : la console et le lien montrent la dernière version qui se construit ; `publish` ferme le chantier.
  const designe = await c.projets.publierLApercu(c.compte, a.project, arbre.empreinte);
  // Claude voit ce qu'il a fait (Antoine, 25/11, « comme Lovable ») : l'accueil, sur ordinateur et téléphone, en images.
  const t1 = Date.now();
  const vues = c.capturer ? await c.capturer(a.project, b.dist, arbre.manifeste, a.pages).catch((e: unknown) => ({ captures: [], manquees: [String((e as Error)?.message ?? e).slice(0, 200)], mesure: undefined })) : null;
  if (vues) console.log(`[build_preview] ${a.project} captures ${Date.now() - t1} ms (${vues.captures.length})`);
  // Les défauts objectifs de l'accueil rendu (image cassée, titre principal) et les liens écrits vers nulle part. Jamais un refus.
  const ecarts = vues?.mesure ? lesEcartsDeLAccueil(arbre.manifeste, vues.mesure) : [];
  const releve = vues && 'releve' in vues ? vues.releve : undefined;
  const trahit = ceQuiTrahitLaPage(arbre.manifeste, releve);
  const dessin = leDessinDeLaPage(arbre.manifeste, releve);
  const mouvement = leMouvementDit(arbre.manifeste, vues && 'mouvement' in vues ? vues.mouvement : undefined, vues && 'imagesDuMouvement' in vues ? vues.imagesDuMouvement : undefined,
    vues !== null && vues.captures.length > 0, lesPagesPubliques(new Map([...f.valeur].filter(([ch]) => !estFige(ch)))).length > 0);
  const logo = leLogoDeLaPage(arbre.manifeste, releve);
  const siens = new Map([...f.valeur].filter(([ch]) => !estFige(ch)));
  const liens = lesLiensMorts(siens);
  const droits = lesEcartsDeDroit(arbre.manifeste, siens);
  const sansDescription = lesPagesSansDescription(siens, f.valeur.get('src/referencement.json'));
  const manquent = lesPagesQuiManquent(arbre.manifeste, siens);
  const menu = lOrdreDuMenu(siens);
  const vides = lesTablesSansExemple(arbre.manifeste, siens);
  return fait({
    project: a.project, green: true, preview_url: urlDeLApercu(c, a.project), owner_url: urlDuProprietaire(c, a.project), card_elsewhere: laFicheAilleurs({ id: a.project }), draft_url: urlDuBrouillon(c, a.project, arbre.empreinte), fingerprint: arbre.empreinte, duration_ms: b.duree, timings_ms: temps,
    preview_updated: designe.lu,
    ...(vues ? { screens: vues.captures.length ? { images_below: lesVuesDites(vues.captures),
      next: 'These are the whole pages, from top to bottom, as a visitor sees them. Look at each as an art director before showing the person: does the first screen hold the subject? Does every photo show the subject, in the same light as the others? Do titles, overlines and spacing follow one scale from section to section? Is any text unreadable on its photo, any section empty, any gap or overflow? Fix what you see. `build_preview` with `pages` shows other pages.',
      ...(vues.manquees.length ? { not_taken: vues.manquees } : {}) }
      : `not taken: ${vues.manquees.join(' | ')}` } : {}),
    ...(vues?.mesure ? { home_checks: ecarts.length ? { to_fix: ecarts, measured: vues.mesure } : 'no broken image, one main title' } : {}),
    ...(trahit.length || dessin || logo ? { design_checks: { ...(trahit.length ? { looks_generated: trahit } : {}), ...(dessin ? { drawing: dessin } : {}), ...(logo ? { logo } : {}),
      next: 'Measured on the rendered home page: these are the shapes every AI site builder produces, and the drawing. Change each one as said, unless the person asked for it. Never a refusal.' } } : {}),
    ...(liens.length ? { broken_links: { links: liens.slice(0, 20).map((l) => `${l.fichier}:${l.ligne} ${l.lien}`), next: 'Each of these links leads to no page of the app (or to no `id` for an anchor): point it to a page that exists, create the page, or remove the link.' } } : {}),
    ...(droits.length ? { access_checks: { to_fix: droits.slice(0, 20), next: 'Each page here shows a table its audience cannot read, or saves into one it cannot write: change the `acces` of the table with `configure_backend`, or the `acces` of the page.' } } : {}),
    ...(manquent ? { pages_checks: { ...manquent,
      next: `A website has at least four public pages: add ${manquent.to_add} (one per thing a visitor comes for, always a contact page), each in the menu, built from what the person gave; a missing fact is a marked "to be completed" placeholder, said to the person, never invented. Unless the person insisted on fewer pages. Never a refusal.` } } : {}),
    ...(menu ? { menu_checks: { ...menu, next: 'The menu shows in this order, pages without `ordre` sorted by file name: set `export const ordre = <n>` on each page of the menu, in the order a visitor reads them (the contact page last). Never a refusal.' } } : {}),
    ...(vides.length ? { examples_checks: { tables_without_examples: vides,
      next: 'Your screens show these tables, and they have no example rows: the app opens empty. With `configure_backend`, give each 4 to 8 plausible `exemples` drawn from the trade, each named as an example ("(example)" in the language of the app), never presented as the person\'s real clients or figures; tell the person they delete them in the console (Data). Never a refusal.' } } : {}),
    ...(sansDescription.length ? { seo_checks: { pages_without_description: sansDescription.slice(0, 30),
      next: 'Each of these public pages shows the app’s description under its Google link, the same on every page: add `export const description = \'…\'` to it, one or two sentences of 70 to 160 characters saying what THIS page offers, in the language of the page.' } } : {}),
    ...(mouvement ? { motion_checks: mouvement } : {}),
    ...(vues?.captures.length ? { _images: [...vues.captures, ...((vues && 'imagesDuMouvement' in vues ? vues.imagesDuMouvement : undefined) ?? [])].map((x) => ({ data: x.jpeg.toString('base64'), mimeType: 'image/jpeg' })) } : {}),
    acceptance: !recette ? 'not replayed on this server'
      : f.valeur.has(CHEMIN_DU_CAHIER) ? 'the recette (each page opens for whom it is made, then the journeys of src/recette.json) is being replayed in the background on this build: read its result with `get_project_state` before telling the person it works'
        : 'vavi is checking in the background that each page opens for whom it is made (read it with `get_project_state`); add src/recette.json with the main journeys of the request, vavi replays them too after every green build',
    next: 'When the person’s request is done, call `publish` to close the work session.',
    checked: 'types (tsc strict) and the build', not_checked: 'how the screens look and behave: ask the person to open the preview and check.',
    prerendered: pre === 'en_fond' ? 'running in the background: the public pages are rendered for search engines after this answer'
      : pre === null ? 'skipped: no browser on this vavi server, public pages need JavaScript to be read'
        : 'erreur' in pre ? `failed: ${pre.erreur.slice(0, 200)}` : { pages: pre.gardees, not_kept: pre.ecartees },
  });
}

/**
 * Un parcours de visiteur joué sur le build vert de la version courante (Antoine, 26/11 : Claude essaie l'app, il ne se
 * contente pas de la regarder). Rien n'est écrit : les écritures sont simulées et dites. Le résultat n'est jamais un refus
 * de l'app : une étape qui échoue est un fait, que Claude corrige au tour.
 */
export async function jouerUnParcours(c: Contexte, a: { project: string; steps: readonly EtapeDuParcours[]; as_role?: string; on_copy?: boolean }): Promise<Rendu> {
  const p = await leProjet(c, a.project);
  if (!p.ok) return p.refus;
  const f = await lesFichiers(c, a.project);
  if (!f.ok) return f.refus;
  const arbre = await lArbreLu(f.valeur, c.magasin);
  if (!arbre.lu) return refuser('app_json_refuse', `app.json does not hold: ${arbre.erreurs.join(' | ')}`, { fichier: 'app.json' });
  const b = await c.projets.leBuild(c.compte, a.project, arbre.empreinte);
  if (!b.lu) return panne(b.pourquoi);
  if (!b.valeur) return refuser('build_perime', 'The current version has not been built: a journey plays the green build of the current version.');
  if (!b.valeur.vert) return refuser('build_rouge', 'The last build of the current version is red: fix it before playing a journey.');
  if (!c.jouer) return refuser('plateforme_en_panne', 'Journeys are not available on this vavi server.');
  const roles = arbre.manifeste.roles.map((x) => x.nom);
  if (a.as_role && !roles.includes(a.as_role)) {
    return refuser('app_json_refuse', `app.json declares no role « ${a.as_role} »${roles.length ? ` (its roles: ${roles.join(', ')})` : ' (it has no roles: play the journey without `as_role`)'}.`,
      { fichier: 'app.json', geste: 'Play the journey with one of the roles of app.json, or without `as_role` as a visitor.' });
  }
  const t = Date.now();
  const copie = Boolean(a.as_role) || a.on_copy === true;
  const r = await c.jouer(a.project, arbre.empreinte, arbre.manifeste, a.steps, { copie, role: a.as_role ?? null }).catch((e: unknown) => ({ raison: String((e as Error)?.message ?? e).slice(0, 300) }));
  if ('raison' in r) return refuser('plateforme_en_panne', `The journey could not be played: ${r.raison}. This is not caused by your files.`);
  const reussies = r.etapes.filter((e) => e.ok).length;
  console.log(`[try_journey] ${a.project} ${reussies}/${a.steps.length} étapes en ${Date.now() - t} ms`);
  return fait({
    project: a.project, passed: r.arret === null, played: `${reussies} of ${a.steps.length} steps passed`,
    steps: r.etapes.map((e) => ({ n: e.n, step: e.etape, ok: e.ok, ...(e.ok ? {} : { why: e.fait }), at: e.adresse })),
    ...(r.arret ? { stopped_at: r.arret.n, screen: r.arret.capture ? 'the page where it stopped, as an image below' : 'not taken' } : {}),
    ...(r.simule.length ? { simulated: r.simule } : {}),
    ...(r.gestes?.length ? { actions_done: r.gestes } : {}),
    ...(r.erreursDeLaPage.length ? { page_errors: r.erreursDeLaPage } : {}),
    ...(r.arret?.capture ? { _images: [{ data: r.arret.capture.toString('base64'), mimeType: 'image/jpeg' }] } : {}),
    next: r.arret === null ? 'The journey works. Tell the person what you checked.' : 'Fix what stopped the journey (the screen, the text, the label), build again, and play the journey again.',
    ...(a.as_role ? { signed_in_as: `a test account with the role « ${a.as_role} », on a temporary copy of the database (its example rows, nothing of the real data), deleted after the journey: its writes were real there, so the rules of the database were checked` }
      : copie ? { on_copy: 'played without an account on a temporary copy of the database (its example rows, nothing of the real data), deleted after the journey: writes, sign-up and sign-in were real there' } : {}),
    not_checked: copie ? 'emails are not sent (a sign-up on the copy needs no confirmation, sign-in links are listed in `simulated`); payment is simulated (Stripe does not open, so what it grants is not checked); forms are simulated.'
      : 'nothing was written or sent: writes, forms, sign-up and payment are simulated or unavailable, so the rules of the database (required fields, duplicates) are not checked here; play it with `on_copy: true` (or `as_role`) to check them on a copy.',
  });
}

/**
 * LE KIT DE LA FICHE APP STORE (Antoine, 28/11, voie 1 de l'étude) : les écrans que Claude nomme, photographiés aux tailles
 * d'Apple dans chaque langue de la fiche, sur le build vert (avec un rôle : sur une copie de la base, ses lignes d'exemple),
 * et les textes qu'il a écrits, relus aux limites d'Apple ; le tout en zip, que le propriétaire télécharge de la console.
 */
export async function faireLeKitAppStore(c: Contexte, a: { project: string; listings: readonly { language: string; name: string; subtitle: string; promotional_text?: string; description: string; keywords: string }[];
  screens: readonly { name: string; path: string; steps?: readonly EtapeDuParcours[] }[]; as_role?: string; ipad?: boolean }): Promise<Rendu> {
  const p = await leProjet(c, a.project);
  if (!p.ok) return p.refus;
  const f = await lesFichiers(c, a.project);
  if (!f.ok) return f.refus;
  const arbre = await lArbreLu(f.valeur, c.magasin);
  if (!arbre.lu) return refuser('app_json_refuse', `app.json does not hold: ${arbre.erreurs.join(' | ')}`, { fichier: 'app.json' });
  const m = arbre.manifeste;
  const langues = [m.langues.principale, ...m.langues.autres];
  const lues = relireLesFiches(a.listings.map((l) => ({ langue: l.language, nom: l.name, sousTitre: l.subtitle, promo: l.promotional_text ?? '', description: l.description, motsCles: l.keywords })), langues);
  if (!lues.ok) return refuser('texte_trop_long', `The listing does not fit Apple's rules: ${lues.ecarts.join(' | ')}.`);
  const roles = m.roles.map((x) => x.nom);
  if (a.as_role && !roles.includes(a.as_role)) {
    return refuser('app_json_refuse', `app.json declares no role « ${a.as_role} »${roles.length ? ` (its roles: ${roles.join(', ')})` : ''}.`, { fichier: 'app.json', geste: 'Use one of the roles of app.json, or no `as_role` to photograph the screens as a visitor.' });
  }
  const b = await c.projets.leBuild(c.compte, a.project, arbre.empreinte);
  if (!b.lu) return panne(b.pourquoi);
  if (!b.valeur) return refuser('build_perime', 'The current version has not been built: the screenshots are taken on its green build.');
  if (!b.valeur.vert) return refuser('build_rouge', 'The last build of the current version is red: fix it before making the kit.');
  if (!c.jouer || !c.magasin) return refuser('plateforme_en_panne', 'Screenshots are not available on this vavi server.');
  // Les langues de la fiche, dans l'ordre de l'app : la principale d'abord.
  const fiches = [...lues.fiches].sort((x, y) => langues.indexOf(x.langue) - langues.indexOf(y.langue));
  const etapes = lesEtapesDuKit(a.screens.map((e) => ({ nom: e.name, adresse: e.path, etapes: e.steps ?? [] })), fiches.map((x) => x.langue), m.langues.principale);
  const appareils: Appareil[] = a.ipad ? ['iphone', 'ipad'] : ['iphone'];
  const photos = new Map<Appareil, readonly Photo[]>();
  const t = Date.now();
  for (const ap of appareils) {
    const r = await c.jouer(a.project, arbre.empreinte, m, etapes, { copie: Boolean(a.as_role), role: a.as_role ?? null, ecran: APPAREILS[ap].ecran })
      .catch((e: unknown) => ({ raison: String((e as Error)?.message ?? e).slice(0, 300) }));
    if ('raison' in r) return refuser('plateforme_en_panne', `The screens could not be photographed: ${r.raison}. This is not caused by your files.`);
    if (r.arret) {
      const e = r.etapes.find((x) => !x.ok)!;
      return fait({ project: a.project, kit: 'not made', device: APPAREILS[ap].libelle, stopped_at: { step: e.etape, why: e.fait, at: e.adresse },
        ...(r.arret.capture ? { _images: [{ data: r.arret.capture.toString('base64'), mimeType: 'image/jpeg' }] } : {}),
        next: 'Fix the screen (or the steps given for it) where it stopped, build if you changed a page, and call `app_store_kit` again.' });
    }
    photos.set(ap, r.photos ?? []);
  }
  const zip = leZipDuKit({ nom: m.nom, le: new Date().toISOString(), fiches, photos });
  try {
    await c.magasin.poser(cleDuKit(a.project), zip, { type: 'application/zip', cache: 'no-store' });
  } catch (e) {
    return refuser('plateforme_en_panne', `The kit is made but could not be stored (${(e as Error).message}).`);
  }
  const premiere = photos.get('iphone')?.[0];
  console.log(`[app_store_kit] ${a.project} ${[...photos.values()].reduce((n, x) => n + x.length, 0)} captures en ${Date.now() - t} ms, ${zip.length} octets`);
  return fait({
    project: a.project, kit_url: `${c.adresse}/api/app-store/${a.project}`,
    contents: { languages: fiches.map((x) => laLocaleDApple(x.langue)), screenshots: appareils.map((ap) => `${photos.get(ap)!.length / fiches.length} per language for ${APPAREILS[ap].libelle} (${APPAREILS[ap].pixels})`),
      texts: 'name, subtitle, promotional text, keywords and description per language, within Apple\'s limits', size_bytes: zip.length },
    ...(lues.ajuste.length ? { adjusted: lues.ajuste } : {}),
    ...(a.as_role ? { signed_in_as: `a test account with the role « ${a.as_role} », on a temporary copy of the database (its example rows): the screenshots show those rows, never real data` } : {}),
    ...(premiere ? { _images: [{ data: premiere.jpeg.toString('base64'), mimeType: 'image/jpeg' }] } : {}),
    next: 'Look at the first screenshot below; if a screen looks wrong, fix it and make the kit again. Then give the person the link `kit_url` (it downloads the kit while they are signed in to vavi), and say plainly: vavi does not build the iPhone app itself (it needs a Mac and Xcode), Apple wants it sent from their own Apple Developer account (99 $ a year), and an app that is only a website is refused (guideline 4.2).',
  });
}

/**
 * Claude essaie un agent (Antoine, 26/11) : son code, celui du build vert de la version courante, tourne sur une COPIE
 * de la base (ses lignes d'exemple), pour le propriétaire ; l'IA est réelle, sur sa clé. Rend le résultat, le journal,
 * l'erreur avec sa ligne : Claude corrige l'agent comme une page.
 */
export async function essayerUnAgent(c: Contexte, a: { project: string; name: string; input?: string }): Promise<Rendu> {
  const p = await leProjet(c, a.project);
  if (!p.ok) return p.refus;
  const f = await lesFichiers(c, a.project);
  if (!f.ok) return f.refus;
  const arbre = await lArbreLu(f.valeur, c.magasin);
  if (!arbre.lu) return refuser('app_json_refuse', `app.json does not hold: ${arbre.erreurs.join(' | ')}`, { fichier: 'app.json' });
  const declares = arbre.manifeste.agents.map((x) => x.nom);
  if (!declares.includes(a.name)) {
    return refuser('app_json_refuse', `app.json declares no agent « ${a.name} »${declares.length ? ` (its agents: ${declares.join(', ')})` : ''}.`,
      { fichier: 'app.json', geste: 'Declare it in app.json `agents` (nom, libelle, dit, reveil) with `configure_backend`, write its code in `src/agents/<name>.ts`, build, then try it.' });
  }
  if (!f.valeur.has(cheminDeLAgent(a.name))) {
    return refuser('chemin_refuse', `${cheminDeLAgent(a.name)} does not exist.`, { fichier: cheminDeLAgent(a.name), geste: 'Write it: `import type { Agent } from \'@/lib/agent\'; const agent: Agent = async (ctx) => { … }; export default agent;` (read src/lib/agent.ts), then build.' });
  }
  const b = await c.projets.leBuild(c.compte, a.project, arbre.empreinte);
  if (!b.lu) return panne(b.pourquoi);
  if (!b.valeur) return refuser('build_perime', 'The current version has not been built: an agent runs the code of the green build.');
  if (!b.valeur.vert) return refuser('build_rouge', 'The last build of the current version is red: fix it before trying the agent.');
  if (!c.essayerUnAgent) return refuser('plateforme_en_panne', 'Agents cannot run on this vavi server yet.');
  const r = await c.essayerUnAgent(a.project, arbre.empreinte, arbre.manifeste, a.name, a.input ?? '').catch((e: unknown) => ({ raison: String((e as Error)?.message ?? e).slice(0, 300) }));
  if ('raison' in r) return refuser('plateforme_en_panne', `The agent could not run: ${r.raison}. This is not caused by your files.`);
  console.log(`[try_agent] ${a.project} ${a.name} ${r.ok ? 'fini' : r.etape} en ${r.duree} ms, ${r.ia} appel(s) à l'IA`);
  const commun = { log: r.journal, ai_calls: r.ia, requests: r.operations, duration_ms: r.duree, ...(r.jetons ? { ai_tokens: { input: r.jetons.entree, output: r.jetons.sortie } } : {}),
    ran: 'on a temporary copy of the database (its example rows, nothing of the real data), as the owner, deleted after the run; AI calls were real, on the owner\'s key, counted in the agent\'s daily cap and in the app\'s monthly token cap; the owner follows the consumption, pauses an agent and sets the cap in the vavi console (Agents)' };
  const reveil = arbre.manifeste.agents.find((x) => x.nom === a.name)!.reveil;
  const quand = { wakes_up: reveil.type === 'bouton' ? 'from the button `<Agent nom>` of a page, for the roles of `reveil.par`'
    : reveil.type === 'appel' ? 'on each call to the owner\'s Twilio number (TWILIO_NUMERO): vavi picks up, says `accueil`, transcribes the message and gives it to the agent (ctx.declencheur: numero, transcription); this try passed `input` as the transcription. Once published with `publish`, vavi connects the number to it by itself'
    : reveil.type === 'webhook' ? 'on each POST of an outside tool of the owner (their n8n, Make, Zapier) to the agent\'s address, with the app\'s incoming key: both are in the console screen Agents, under this agent (the owner creates the key there, never in the conversation); the body arrives in ctx.declencheur.donnees, and this try passed `input` as that body. Only the published version receives calls: `publish`, then guide the person with `get_project_state` `how_to: "n8n"`'
    : `${reveil.type === 'horaire' ? 'by itself at its time (Paris)' : `by itself on each new row of ${reveil.table} (never on a row an agent creates)`}, for the owner, once this version is published with \`publish\``};
  if (r.ok) return fait({ project: a.project, agent: a.name, passed: true, result: r.resultat, ...quand, ...commun, next: 'Check the log and the result. Tell the person what the agent does and when it wakes up.' });
  if (r.etape === 'bac_a_sable') return refuser('plateforme_en_panne', `${r.erreur}. This is not caused by your files.`);
  return fait({ project: a.project, agent: a.name, passed: false, error: r.erreur, ...(r.pile ? { at: r.pile } : {}), ...commun,
    next: r.etape === 'delai' ? 'Make the agent do less per run (fewer rows, fewer AI calls), build, and try again.' : `Fix ${cheminDeLAgent(a.name)} where the error says, build, and try again.` });
}

export async function publierLApercu(c: Contexte, a: { project: string; work_session: string }): Promise<Rendu> {
  const p = await leChantier(c, a.project, a.work_session);
  if (!p.ok) return p.refus;
  const f = await lesFichiers(c, a.project);
  if (!f.ok) return f.refus;
  const arbre = await lArbreLu(f.valeur, c.magasin);
  if (!arbre.lu) return refuser('app_json_refuse', `app.json does not hold: ${arbre.erreurs.join(' | ')}`, { fichier: 'app.json' });
  const b = await c.projets.leBuild(c.compte, a.project, arbre.empreinte);
  if (!b.lu) return panne(b.pourquoi);
  if (!b.valeur) return refuser('build_perime', 'The current version of the project has not been built.');
  if (!b.valeur.vert) return refuser('build_rouge', 'The last build of the current version is red.');
  const pub = await c.projets.publierLApercu(c.compte, a.project, arbre.empreinte);
  if (!pub.lu) return panne(pub.pourquoi);
  const ferme = await c.projets.fermerChantier(c.compte, a.project, a.work_session, 'publie');
  if (!ferme.lu) return panne(ferme.pourquoi);
  // Un agent qui répond au téléphone : le numéro du propriétaire est branché sur l'app, sans rien à faire de sa part.
  const telephone = c.brancherLeTelephone && arbre.manifeste.agents.some((x) => x.reveil.type === 'appel') ? await c.brancherLeTelephone(a.project) : null;
  return fait({
    project: a.project, preview_url: urlDeLApercu(c, a.project), work_session: 'closed', ...(telephone ? { phone: telephone } : {}),
    note: 'The work session is closed; the preview shows this version. It is not online for the public: only the person puts it online, with the Publish button.',
  });
}

/** Le refus passe par la mémoire du compte et du projet : le même deux fois de suite porte l'ordre d'arrêter. */
export function seSouvenir(c: Contexte, projet: string | undefined, r: Rendu): Rendu {
  const cle = `${c.compte}|${projet ?? ''}`;
  if (!estUnRefus(r)) { c.refusPrecedents.delete(cle); return r; }
  const suite = suiteDeRefus(c.refusPrecedents.get(cle) ?? null, r);
  c.refusPrecedents.set(cle, r);
  if (c.refusPrecedents.size > 10_000) c.refusPrecedents.delete(c.refusPrecedents.keys().next().value!);
  return suite;
}
