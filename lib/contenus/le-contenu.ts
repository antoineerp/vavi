/**
 * GÉRER LE CONTENU DEPUIS LA CONSOLE — l'apparence (couleurs, polices, arrondi : la `direction` d'app.json) et le
 * référencement (titre et description de chaque page : `src/referencement.json`, que l'app lit), changés par la personne
 * elle-même, sans modèle. Exception à la règle 4 élargie par Antoine le 25/11 (« comme pour les textes ») : même pendant le travail de Claude,
 * sur le fichier lu (empreinte attendue, jamais par-dessus un autre), en UNE version, l'aperçu rebâti ; elle publie.
 *
 * Les photos (`src/images.json`) : la personne remplace une photo posée par une autre de la banque, qu'elle choisit (Antoine,
 * 25/11 : « Textes et images » comme le /manage de constructor) ; le nom reste celui que les pages montrent.
 *
 * Remplace, pour vavi, « Gérer le contenu » du tableau de bord de constructor-v13 (`components/dashboard/EditeurDeContenus.tsx`).
 * Les couleurs choisies par la personne sont les siennes : `couleursDemandees` (la règle du violet vise le choix de Claude).
 */
import { lireLeManifeste, MOUVEMENTS } from '@/lib/backend/app/manifeste';
import { empreinteDuFichier } from '@/lib/projets/les-empreintes';
import { CHEMIN_DU_GABARIT, laVersionFixee, leFichierDuGabarit } from '@/lib/projets/le-gabarit-du-projet';
import { CHEMIN_DES_IMAGES, lireLesImages, poser, type ImageTrouvee } from '@/lib/images/la-banque';
import { avecLaDescriptionFournie, avecLaPhotoFournie } from '@/lib/images/la-photo-fournie';
import { CHEMIN_DES_VIDEOS, avecLeFichierDeLaVideo } from '@/lib/images/la-video';
import { reecrireLesTraductions, type TraductionReecrite } from './les-traductions';
import { estFige } from '@/squelette/registre';
import type { DependancesDeLaReecriture } from './reecrire';
import { avecLeReglageDeSection, CHEMIN_DES_SECTIONS, type ReglageDeSection } from './les-sections';
import { CHEMIN_DES_ARTICLES } from './les-articles';

export const CHEMIN_DU_REFERENCEMENT = 'src/referencement.json';
export const COULEURS = ['fond', 'texte', 'accent', 'surface', 'bordure'] as const;
export const RAYONS = ['net', 'doux', 'rond'] as const;
/**
 * Les noms des champs des polices dans le formulaire de l'apparence : jamais ceux d'une couleur (`texte` est une couleur ET
 * une police ; sous le même nom, le navigateur envoyait les deux et la police recevait le code de la couleur : l'apparence ne
 * s'enregistrait jamais, incident du 26/11).
 */
export const CHAMPS_DES_POLICES = { titres: 'police_titres', texte: 'police_texte' } as const;

/**
 * Les effets de la direction que la peau applique sans modèle (`la-peau.ts`, `lesEffets`) : le mouvement, le verre dépoli, le
 * titre en dégradé. Claude les choisit ; la personne les change ici (Antoine, 28/11 : « Réglages puis 3 directions »). Absents
 * du formulaire, ceux d'app.json restent.
 */
export interface EffetsDeLApparence { readonly mouvement: (typeof MOUVEMENTS)[number]; readonly verre: boolean; readonly degrade: boolean }
export const CHAMPS_DES_EFFETS = { mouvement: 'effet_mouvement', verre: 'effet_verre', degrade: 'effet_degrade' } as const;
export interface Apparence { readonly couleurs: Readonly<Record<(typeof COULEURS)[number], string>>; readonly polices: { readonly titres: string; readonly texte: string }; readonly rayon: (typeof RAYONS)[number]; readonly effets?: EffetsDeLApparence }
/** Une page : son titre et sa description dans Google ; `cachee` : Google ne la référence pas (noindex, hors du plan du site). */
export interface ChoixDUnePage { readonly titre?: string; readonly description?: string; readonly cachee?: boolean }
/** Une ancienne adresse du site, envoyée pour toujours (301) vers une page du site ou une adresse https. */
export interface Redirection { readonly de: string; readonly vers: string }
export interface Referencement { readonly pages: Readonly<Record<string, ChoixDUnePage>>; readonly image?: string; readonly ia?: ChoixDesIa; readonly redirections?: readonly Redirection[] }

const ADRESSE_DU_SITE = /^\/[^\s?#:*"<>]{0,300}$/;
const VERS = /^(\/[^\s"<>]{0,300}|https:\/\/[^\s"<>]{1,1000})$/;
export const REDIRECTIONS_MAX = 200;
const sansBarreFinale = (a: string): string => a.replace(/\/+$/, '') || '/';

/**
 * PURE — les redirections tapées dans la console, une par ligne : l'ancienne adresse, puis la nouvelle (séparées par
 * des espaces, une flèche ou « -> »). Une adresse complète de l'ancien site est ramenée à son chemin. Ce qui ne se lit
 * pas est dit, ligne comprise.
 */
export function lesRedirectionsTapees(texte: string): { readonly ok: true; readonly redirections: readonly Redirection[] } | { readonly ok: false; readonly detail: string } {
  const vues = new Map<string, Redirection>();
  const lignes = texte.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lignes.length > REDIRECTIONS_MAX) return { ok: false, detail: `${REDIRECTIONS_MAX} redirections au plus` };
  for (const ligne of lignes) {
    const [brut, vers, ...reste] = ligne.split(/\s*(?:->|→|=>)\s*|\s+/).filter(Boolean);
    if (!brut || !vers || reste.length) return { ok: false, detail: `« ${ligne.slice(0, 80)} » : l’ancienne adresse, puis la nouvelle` };
    const de = sansBarreFinale(/^https?:\/\//.test(brut) ? (() => { try { return new URL(brut).pathname; } catch { return ''; } })() : brut.startsWith('/') ? brut : `/${brut}`);
    if (!ADRESSE_DU_SITE.test(de)) return { ok: false, detail: `« ${brut.slice(0, 80)} » : une adresse du site, comme /ancienne-page` };
    if (!VERS.test(vers)) return { ok: false, detail: `« ${vers.slice(0, 80)} » : une page du site (/page) ou une adresse https` };
    if (vers.startsWith('/') && sansBarreFinale(vers) === de) return { ok: false, detail: `${de} mènerait vers elle-même` };
    vues.set(de, { de, vers });
  }
  return { ok: true, redirections: [...vues.values()] };
}

/** PURE — les redirections, une par ligne, telles que la console les montre. */
export const lesRedirectionsEnTexte = (rs: readonly Redirection[] | undefined): string => (rs ?? []).map((x) => `${x.de} ${x.vers}`).join('\n');
/** L'apparence envoyée par le formulaire de la console, ou ce qui est mal formé. PUR. */
export function lApparenceDuFormulaire(f: { get(nom: string): unknown }): { readonly lue: true; readonly apparence: Apparence } | { readonly lue: false; readonly detail: string } {
  const lire = (nom: string) => String(f.get(nom) ?? '');
  const couleurs = Object.fromEntries(COULEURS.map((k) => [k, lire(k)])) as Apparence['couleurs'];
  const rayon = lire('rayon') as Apparence['rayon'];
  if (COULEURS.some((k) => !/^#[0-9a-fA-F]{6}$/.test(couleurs[k])) || !RAYONS.includes(rayon)) return { lue: false, detail: 'couleur ou arrondi' };
  const polices = { titres: lire(CHAMPS_DES_POLICES.titres), texte: lire(CHAMPS_DES_POLICES.texte) };
  const mouvement = lire(CHAMPS_DES_EFFETS.mouvement), verre = lire(CHAMPS_DES_EFFETS.verre), degrade = lire(CHAMPS_DES_EFFETS.degrade);
  if (!mouvement && !verre && !degrade) return { lue: true, apparence: { couleurs, rayon, polices } };
  const ouiNon = (v: string) => (v === 'oui' ? true : v === 'non' ? false : null);
  const v = ouiNon(verre), g = ouiNon(degrade);
  if (!(MOUVEMENTS as readonly string[]).includes(mouvement) || v === null || g === null) return { lue: false, detail: 'mouvement, verre ou dégradé' };
  return { lue: true, apparence: { couleurs, rayon, polices, effets: { mouvement: mouvement as EffetsDeLApparence['mouvement'], verre: v, degrade: g } } };
}
export interface ChoixDesIa { readonly assistants: boolean; readonly entrainement: boolean }
/** Ce que le propriétaire dit de son site dans « Référencement » : son nom, ce qu'il fait, qui le publie (app.json). */
export interface LeSite {
  readonly nom: string; readonly description: string;
  readonly editeur: { readonly nom?: string; readonly adresse?: string; readonly telephone?: string; readonly courriel?: string; readonly immatriculation?: string; readonly tva?: string; readonly horaires?: readonly string[] };
}

export type Changement =
  | { readonly change: true; readonly version: number; readonly apercu: 'a_jour' | 'build_rouge' | 'rien_change' }
  | { readonly change: false; readonly pourquoi: 'chantier_ouvert' | 'conflit' | 'panne' | 'mal_forme'; readonly detail?: string };

/** PURE — app.json avec cette apparence, relu par le manifeste ; ses autres déclarations, octet pour octet dans leur sens. */
export function avecLApparence(appJson: string, a: Apparence): { readonly ok: true; readonly texte: string } | { readonly ok: false; readonly detail: string } {
  let json: Record<string, unknown>;
  try { json = JSON.parse(appJson) as Record<string, unknown>; } catch { return { ok: false, detail: 'app.json is not valid JSON' }; }
  const direction = (json.direction && typeof json.direction === 'object' ? json.direction : {}) as Record<string, unknown>;
  // Les couleurs que la console ne montre pas (la seconde, l'ancre) restent : enregistrer l'apparence les effaçait (26/11).
  const avant = (direction.couleurs && typeof direction.couleurs === 'object' ? direction.couleurs : {}) as Record<string, unknown>;
  // La police des étiquettes (10/12), que la console ne montre pas, reste de même.
  const policesAvant = (direction.polices && typeof direction.polices === 'object' ? direction.polices : {}) as Record<string, unknown>;
  const suivant = { ...json, direction: { ...direction, couleurs: { ...avant, ...a.couleurs }, polices: { ...policesAvant, ...a.polices }, rayon: a.rayon, ...(a.effets ?? {}), couleursDemandees: true } };
  const r = lireLeManifeste(suivant);
  return r.ok ? { ok: true, texte: `${JSON.stringify(suivant, null, 2)}\n` } : { ok: false, detail: r.erreurs.join(' ; ') };
}

/** PURE — app.json avec ce logo (une adresse https, celle d'une photo gardée par vavi) ou sans (`null`), relu par le manifeste. */
export function avecLeLogo(appJson: string, logo: string | null): { readonly ok: true; readonly texte: string } | { readonly ok: false; readonly detail: string } {
  let json: Record<string, unknown>;
  try { json = JSON.parse(appJson) as Record<string, unknown>; } catch { return { ok: false, detail: 'app.json is not valid JSON' }; }
  const { logo: _ancien, ...direction } = (json.direction && typeof json.direction === 'object' ? json.direction : {}) as Record<string, unknown>;
  const suivant = { ...json, direction: { ...direction, ...(logo ? { logo } : {}) } };
  const r = lireLeManifeste(suivant);
  return r.ok ? { ok: true, texte: `${JSON.stringify(suivant, null, 2)}\n` } : { ok: false, detail: r.erreurs.join(' ; ') };
}

export const changerLeLogo = (d: DependancesDeLaReecriture, id: string, logo: string | null): Promise<Changement> =>
  ecrire(d, id, 'app.json', (avant) => (avant === undefined ? { ok: false, detail: 'no app.json' } : avecLeLogo(avant, logo)), logo ? 'logo déposé dans la console' : 'logo retiré dans la console');

/**
 * PURE — le référencement relu : des adresses de page, un titre de 70 caractères au plus, une description de 200 ; le vide
 * retiré. `image` : l'image de partage, une adresse https (une photo de l'app ou de la banque) ou un fichier du site (`/…`) ; `ia` : le choix des
 * robots d'IA, gardé seulement s'il ferme une famille (sans choix, tous entrent).
 */
export function leReferencementRelu(pages: Readonly<Record<string, ChoixDUnePage>>, image?: string, ia?: ChoixDesIa, redirections: readonly Redirection[] = []): { readonly ok: true; readonly texte: string } | { readonly ok: false; readonly detail: string } {
  if (image && !/^(https:\/\/[^\s"<>]{1,1000}|\/[^\s"<>/][^\s"<>]{0,300})$/.test(image)) return { ok: false, detail: 'image de partage : une adresse https, ou un fichier du site' };
  const choix = ia && (!ia.assistants || !ia.entrainement) ? { ia: { assistants: ia.assistants, entrainement: ia.entrainement } } : {};
  const propre: Record<string, ChoixDUnePage> = {};
  for (const [adresse, p] of Object.entries(pages)) {
    if (!/^\/[^\s?#:*]{0,300}$/.test(adresse)) return { ok: false, detail: `adresse ${adresse}` };
    const titre = (p.titre ?? '').trim(), description = (p.description ?? '').trim();
    if (titre.length > 70) return { ok: false, detail: `${adresse} : titre de plus de 70 caractères` };
    if (description.length > 200) return { ok: false, detail: `${adresse} : description de plus de 200 caractères` };
    if (titre || description || p.cachee) propre[adresse] = { ...(titre ? { titre } : {}), ...(description ? { description } : {}), ...(p.cachee ? { cachee: true } : {}) };
  }
  const relues = lesRedirectionsTapees(lesRedirectionsEnTexte(redirections));
  if (!relues.ok) return relues;
  return { ok: true, texte: `${JSON.stringify({ pages: propre, ...(image ? { image } : {}), ...choix, ...(relues.redirections.length ? { redirections: relues.redirections } : {}) }, null, 2)}\n` };
}

/** Le réglage d'une page par Claude (outil `set_seo`) : absent, le champ garde le choix posé ; `''` le retire. */
export interface ReglageDUnePage { readonly adresse: string; readonly titre?: string; readonly description?: string; readonly cachee?: boolean }

const coupe = (t: string, max: number): string => {
  const s = t.slice(0, max + 1);
  return t.length <= max ? t : (s.slice(0, s.lastIndexOf(' ') > max * 0.6 ? s.lastIndexOf(' ') : max).replace(/[\s·,;:–-]+$/, ''));
};

/**
 * PURE — `src/referencement.json` où Claude règle le titre et la description dans Google de pages nommées (INCIDENT 14/12,
 * La Beauté du Geste : Claude disait « je n'y ai pas accès en écriture » et renvoyait la personne à la console, dont
 * les champs étaient repliés). Fusion : les autres pages, l'image, les robots et les redirections restent ; ce que
 * l'outil ne nomme pas garde le choix du propriétaire. Réparé, jamais refusé (D2) : une adresse sans `/` le prend, un
 * titre de plus de 70 caractères ou une description de plus de 200 est coupé au mot, et c'est dit.
 */
export function avecLesPagesReglees(avant: string | undefined, reglages: readonly ReglageDUnePage[]): { readonly ok: true; readonly texte: string; readonly dits: readonly string[] } | { readonly ok: false; readonly detail: string } {
  const pose = leReferencementStocke(avant);
  const pages: Record<string, ChoixDUnePage> = { ...pose.pages };
  const dits: string[] = [];
  for (const r of reglages) {
    const adresse = sansBarreFinale(r.adresse.trim().startsWith('/') ? r.adresse.trim() : `/${r.adresse.trim()}`);
    if (!ADRESSE_DU_SITE.test(adresse) || adresse.includes(':')) { dits.push(`${r.adresse}: not an address of a page (like /soins); skipped`); continue; }
    const avantPage = pages[adresse] ?? {};
    let titre = r.titre === undefined ? avantPage.titre : r.titre.trim().replace(/\s+/g, ' ');
    let description = r.description === undefined ? avantPage.description : r.description.trim().replace(/\s+/g, ' ');
    if (titre && titre.length > 70) { titre = coupe(titre, 70); dits.push(`${adresse}: title cut to 70 characters: « ${titre} »`); }
    if (description && description.length > 200) { description = coupe(description, 200); dits.push(`${adresse}: description cut to 200 characters`); }
    const cachee = r.cachee === undefined ? avantPage.cachee : r.cachee;
    pages[adresse] = { ...(titre ? { titre } : {}), ...(description ? { description } : {}), ...(cachee ? { cachee: true } : {}) };
  }
  const relu = leReferencementRelu(pages, pose.image, pose.ia, pose.redirections);
  return relu.ok ? { ...relu, dits } : relu;
}

/** PURE — le référencement stocké, lu ; absent ou illisible : aucun choix. */
export function leReferencementStocke(texte: string | undefined): Referencement {
  try {
    const o = JSON.parse(texte ?? '') as Referencement;
    if (!o || typeof o.pages !== 'object' || !o.pages) return { pages: {} };
    const ia = o.ia && typeof o.ia === 'object' ? { ia: { assistants: o.ia.assistants !== false, entrainement: o.ia.entrainement !== false } } : {};
    const redirections = Array.isArray(o.redirections) ? o.redirections.filter((x) => x && typeof x.de === 'string' && typeof x.vers === 'string').slice(0, REDIRECTIONS_MAX) : [];
    return { pages: o.pages, ...(typeof o.image === 'string' && o.image ? { image: o.image } : {}), ...ia, ...(redirections.length ? { redirections } : {}) };
  } catch { return { pages: {} }; }
}

async function ecrire(d: DependancesDeLaReecriture, id: string, chemin: string, calculer: (avant: string | undefined) => { ok: true; texte: string } | { ok: false; detail: string }, pourquoi: string, gabarit?: string): Promise<Changement> {
  const p = await d.projets.lire(d.compte, id);
  if (!p.lu || !p.valeur) return { change: false, pourquoi: 'panne' };
  const f = await d.projets.fichiers(d.compte, id);
  if (!f.lu) return { change: false, pourquoi: 'panne' };
  const avant = f.valeur.get(chemin);
  const r = calculer(avant);
  if (!r.ok) return { change: false, pourquoi: 'mal_forme', detail: r.detail };
  // `gabarit` : le projet monte au gabarit du jour dans la même version, quand ce qui est écrit demande une brique plus
  // récente que celle fixée sur lui (une vidéo à la place d'une photo) ; un fichier de la plateforme, jamais de Claude.
  // Un projet sans version fixée suit déjà le gabarit du jour.
  const fixee = laVersionFixee(f.valeur);
  const monte = gabarit && fixee !== null && fixee !== gabarit ? f.valeur.get(CHEMIN_DU_GABARIT) : undefined;
  if (r.texte === avant && monte === undefined) return { change: true, version: p.valeur.version, apercu: 'rien_change' };
  const ecrits = new Map([[chemin, r.texte], ...(monte !== undefined ? [[CHEMIN_DU_GABARIT, leFichierDuGabarit(gabarit!)] as [string, string]] : [])]);
  const attendus: Record<string, string | null> = { [chemin]: avant === undefined ? null : empreinteDuFichier(avant), ...(monte !== undefined ? { [CHEMIN_DU_GABARIT]: empreinteDuFichier(monte) } : {}) };
  const a = await d.projets.appliquer(d.compte, id, { chantier: null, attendus, ecrits, supprimes: [], pourquoi: monte !== undefined ? `${pourquoi} (gabarit de la plateforme : version ${gabarit!.slice(0, 12)})` : pourquoi });
  if (!a.lu) return { change: false, pourquoi: 'panne' };
  if (!a.valeur.applique) return { change: false, pourquoi: 'conflit' in a.valeur ? 'conflit' : 'chantier_ouvert' };
  const b = await d.construire(id).catch(() => ({ vert: false as const, detail: 'panne' }));
  return { change: true, version: a.valeur.version, apercu: b.vert ? 'a_jour' : 'build_rouge' };
}

export const changerLApparence = (d: DependancesDeLaReecriture, id: string, a: Apparence): Promise<Changement> =>
  ecrire(d, id, 'app.json', (avant) => (avant === undefined ? { ok: false, detail: 'no app.json' } : avecLApparence(avant, a)), 'apparence changée dans la console');

/**
 * PURE — app.json avec l'autre direction nommée posée comme direction (Antoine, 28/11 : « Réglages puis 3 directions ») :
 * le logo et l'allure des écrans de travail restent ; la direction qu'elle remplace prend sa place parmi les autres, sous son
 * nom (sinon « Direction d’origine », dans la langue de l'app), pour qu'on y revienne en un geste. Relu par le manifeste : les mêmes règles que Claude.
 */
export function avecLaDirectionChoisie(appJson: string, nom: string): { readonly ok: true; readonly texte: string } | { readonly ok: false; readonly detail: string } {
  let json: Record<string, unknown>;
  try { json = JSON.parse(appJson) as Record<string, unknown>; } catch { return { ok: false, detail: 'app.json is not valid JSON' }; }
  const autres = Array.isArray(json.autresDirections) ? (json.autresDirections as Record<string, unknown>[]) : [];
  const i = autres.findIndex((a) => a && a.nom === nom);
  if (i < 0) return { ok: false, detail: `aucune autre direction nommée « ${nom.slice(0, 60)} »` };
  const langue = (json.langues as { principale?: unknown } | undefined)?.principale;
  const nomDeLAncienne = langue === 'fr' ? 'Direction d’origine' : 'Original direction';
  const { logo, travail, ...actuelle } = (json.direction && typeof json.direction === 'object' ? json.direction : {}) as Record<string, unknown>;
  const suivant = { ...json,
    direction: { ...autres[i], ...(logo ? { logo } : {}), ...(travail ? { travail } : {}) },
    autresDirections: autres.map((a, j) => (j === i ? { ...actuelle, nom: typeof actuelle.nom === 'string' && actuelle.nom ? actuelle.nom : nomDeLAncienne } : a)) };
  const r = lireLeManifeste(suivant);
  return r.ok ? { ok: true, texte: `${JSON.stringify(suivant, null, 2)}\n` } : { ok: false, detail: r.erreurs.join(' ; ') };
}

export const changerDeDirection = (d: DependancesDeLaReecriture, id: string, nom: string): Promise<Changement> =>
  ecrire(d, id, 'app.json', (avant) => (avant === undefined ? { ok: false, detail: 'no app.json' } : avecLaDirectionChoisie(avant, nom)), `direction « ${nom.slice(0, 60)} » posée dans la console`);

/** `image` absente : celle déjà posée reste ; `null` : retirée. `ia`, `redirections` absents : ce qui est posé reste. */
export const changerLeReferencement = (d: DependancesDeLaReecriture, id: string, pages: Referencement['pages'], o: { readonly image?: string | null; readonly ia?: ChoixDesIa; readonly redirections?: readonly Redirection[] } = {}): Promise<Changement> =>
  ecrire(d, id, CHEMIN_DU_REFERENCEMENT, (avant) => {
    const posee = leReferencementStocke(avant);
    return leReferencementRelu(pages, o.image === null ? undefined : o.image ?? posee.image, o.ia ?? posee.ia, o.redirections ?? posee.redirections);
  }, 'référencement changé dans la console');

/**
 * PURE — app.json avec ce nom, cette description et cet éditeur (le vide retiré), relu par le manifeste ; le reste
 * inchangé dans son sens. Ce que Google, les assistants IA et les mentions légales lisent du site.
 */
export function avecLeSite(appJson: string, site: LeSite): { readonly ok: true; readonly texte: string } | { readonly ok: false; readonly detail: string } {
  let json: Record<string, unknown>;
  try { json = JSON.parse(appJson) as Record<string, unknown>; } catch { return { ok: false, detail: 'app.json is not valid JSON' }; }
  const nom = site.nom.trim().slice(0, 120), description = site.description.trim().slice(0, 400);
  if (!nom) return { ok: false, detail: 'le site a besoin d’un nom' };
  const e = site.editeur;
  const horaires = (e.horaires ?? []).map((h) => h.trim().slice(0, 120)).filter(Boolean).slice(0, 14);
  const editeur = Object.fromEntries([
    ...(['nom', 'adresse', 'telephone', 'courriel', 'immatriculation', 'tva'] as const).map((k) => [k, (e[k] ?? '').trim().slice(0, 300)] as const),
    ['horaires', horaires] as const,
  ].filter(([, v]) => (Array.isArray(v) ? v.length > 0 : Boolean(v))));
  if (typeof editeur.courriel === 'string' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(editeur.courriel)) return { ok: false, detail: 'le courriel de l’éditeur' };
  const { editeur: _ancien, ...sans } = json;
  const suivant = { ...sans, nom, description: description || String(json.description ?? ''), ...(Object.keys(editeur).length ? { editeur } : {}) };
  const r = lireLeManifeste(suivant);
  return r.ok ? { ok: true, texte: `${JSON.stringify(suivant, null, 2)}\n` } : { ok: false, detail: r.erreurs.join(' ; ') };
}

export const changerLeSite = (d: DependancesDeLaReecriture, id: string, site: LeSite): Promise<Changement> =>
  ecrire(d, id, 'app.json', (avant) => (avant === undefined ? { ok: false, detail: 'no app.json' } : avecLeSite(avant, site)), 'nom, description et éditeur changés dans la console');

/** PURE — `src/images.json` où la photo `nom`, déjà posée, devient `trouvee` ; sa description est celle que la personne relit. */
export function avecUneImage(avant: string | undefined, nom: string, trouvee: ImageTrouvee, alt: string): { readonly ok: true; readonly texte: string } | { readonly ok: false; readonly detail: string } {
  const posees = lireLesImages(avant);
  const texte = alt.trim().slice(0, 300) || posees[nom]?.alt || '';
  if (!posees[nom]) return { ok: false, detail: `la photo ${nom} n’est pas dans l’app` };
  if (!texte) return { ok: false, detail: 'la photo a besoin d’une description' };
  return { ok: true, texte: `${JSON.stringify({ ...posees, [nom]: poser(trouvee, texte) }, null, 2)}\n` };
}

export const changerUneImage = (d: DependancesDeLaReecriture, id: string, nom: string, trouvee: ImageTrouvee, alt: string): Promise<Changement> =>
  ecrire(d, id, CHEMIN_DES_IMAGES, (avant) => avecUneImage(avant, nom, trouvee, alt), `photo ${nom} changée dans la console`);

/** La photo `nom` montre celle que la personne a fournie (déjà gardée au magasin), ou revient à celle de la banque (`null`). */
/** Une vidéo à la place (`fournie.video`) : `gabarit`, la version du jour, monte le projet à un `<Photo>` qui sait la lire. */
export const changerLaPhotoFournie = (d: DependancesDeLaReecriture, id: string, nom: string, fournie: Parameters<typeof avecLaPhotoFournie>[2], gabarit?: string): Promise<Changement> =>
  ecrire(d, id, CHEMIN_DES_IMAGES, (avant) => avecLaPhotoFournie(avant, nom, fournie), fournie ? `${fournie.video ? 'vidéo mise à la place de la photo' : 'photo'} ${nom} fournie dans la console` : `photo ${nom} rendue à la banque dans la console`, fournie?.video ? gabarit : undefined);

/** La description de la photo fournie `nom`, réécrite par la personne après l'envoi. */
export const changerLaDescriptionFournie = (d: DependancesDeLaReecriture, id: string, nom: string, alt: string): Promise<Changement> =>
  ecrire(d, id, CHEMIN_DES_IMAGES, (avant) => avecLaDescriptionFournie(avant, nom, alt), `description de la photo ${nom} changée dans la console`);

/** La vidéo `nom` montre le fichier que la personne a déposé (déjà gardé au magasin), ou n'en a plus (`null` : sa photo d'attente revient). */
export const changerLeFichierDeLaVideo = (d: DependancesDeLaReecriture, id: string, nom: string, fichier: Parameters<typeof avecLeFichierDeLaVideo>[2]): Promise<Changement> =>
  ecrire(d, id, CHEMIN_DES_VIDEOS, (avant) => avecLeFichierDeLaVideo(avant, nom, fichier), fichier ? `vidéo ${nom} déposée dans la console` : `vidéo ${nom} retirée dans la console`);

/** Les textes d'une app à plusieurs langues (`contenus`), réécrits dans la console, chacun relu à sa place (`les-traductions.ts`). */
export const changerLesTraductions = (d: DependancesDeLaReecriture, id: string, fichier: string, langues: readonly string[], reecrits: readonly TraductionReecrite[]): Promise<Changement> =>
  ecrire(d, id, fichier, (avant) => {
    if (avant === undefined || estFige(fichier)) return { ok: false, detail: 'ce fichier n’est plus dans l’app : rechargez la page' };
    const r = reecrireLesTraductions(avant, fichier, langues, reecrits);
    return r.lu ? { ok: true, texte: r.code } : { ok: false, detail: { texte_change: 'un texte a changé entre-temps : rechargez la page', texte_vide: 'un texte ne peut pas être vide', texte_trop_long: 'un texte est trop long' }[r.pourquoi] };
  }, `${reecrits.length} texte(s) réécrit(s) dans la console, dans ${langues.length} langues`);

/** Une section que la page a nommée, réglée dans l'aperçu (`les-sections.ts`) ; `null` : elle revient à ce que la page a écrit. */
export const changerLeReglageDeSection = (d: DependancesDeLaReecriture, id: string, nom: string, reglage: ReglageDeSection | null, defauts: ReglageDeSection): Promise<Changement> =>
  ecrire(d, id, CHEMIN_DES_SECTIONS, (avant) => avecLeReglageDeSection(avant, nom, reglage, defauts), reglage ? `mise en page de la section ${nom} réglée dans la console` : `section ${nom} rendue à la page dans la console`);

/**
 * Un article écrit, changé ou retiré dans l'écran « Articles » (`les-articles.ts`, Antoine 22/12) : `src/articles-du-site.json` en une
 * version, l'aperçu rebâti ; `gabarit` : le projet monte au gabarit qui sait servir et pré-rendre les articles.
 */
export const changerLesArticles = (d: DependancesDeLaReecriture, id: string, calculer: (avant: string | undefined) => { ok: true; texte: string } | { ok: false; detail: string }, pourquoi: string, gabarit?: string): Promise<Changement> =>
  ecrire(d, id, CHEMIN_DES_ARTICLES, calculer, pourquoi, gabarit);
