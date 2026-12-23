/**
 * LE GUIDE DE DESIGN D'UNE APP — ce que Claude lit avant d'écrire ou de refaire des pages (outil `get_design_guide`) : le
 * guide de sa nature, les règles de design qui la concernent (`regles/toutes.ts`, filtrées par nature et par ce que l'app
 * porte), en mots seuls : aucune capture d'un site existant (Antoine, 25/11 15h30).
 *
 * Ce qu'il remplace : rien n'atteignait Claude de tout cela (Antoine, 25/11 : « les sites d'il y a trois mois étaient
 * beaucoup plus riches avec un minimum de pages »). Le guide reprend, en règle générale pour tous les sujets, ce que
 * l'ancien générateur de constructor-v13 demandait (`lib/prompts/files/raw-mode-*.prompt.md`, août 2026) : des sections
 * réelles et variées, de vraies photos du sujet, une vérification à la fin. Aucun métier n'y est nommé. PUR.
 */
import type { Manifeste } from '../backend/app/manifeste';
import { ceQueLAppPorte } from './regles/porte';
import { REGLES } from './regles/toutes';
import { ECRIRE_LA_DIRECTION, LE_LANGAGE_DU_TRAVAIL, leLangageDe, leLangageDuTravail } from './le-langage';

/** Le guide de toute page publique, quelle que soit la nature (elle a une vitrine). */
const VITRINE = [
  'A public page is never poor: it looks like a current professional site about THIS subject, from its first screen.',
  'The home page tells a story, the one of `intention.recit`, never a list of information blocks: its chapters come from what THIS trade is made of (its materials, its gestures, its seasons, its people, its places), as many as it needs (often four to seven), in the order the story asks; proof is taken from what the person gave (facts, references, figures they stated; never invented); it ends on something of the subject (never the generic full-width call-to-action band, nor by habit a photo beside a title and one button). Each chapter answers the question the previous one left. Two sites of two trades never share the same sequence of chapters.',
  'Alternate at least two compositions on a page (a full-width photo carrying the title, text beside a photo, a mosaic of photos of different sizes, a carousel, cards that each show their own photo). Never three sections in a row with the same grid.',
  'Use at least four real photos of the subject, found with `search_images` (the subject in one to three concrete English words: a place, a material, a gesture, an object), shown with `<Photo nom="…" />`; the photo of the first screen has `prioritaire`.',
  'Follow the direction of app.json: its `intention` line by line, its register, its signature on the first screen, its colours (`bg-ancre text-sur-ancre` for dark bands, `text-seconde-texte` for the second hue) and the visual language below.',
  'The brand links to the home page and is shown with `<Marque />` from `@/briques/chrome` when the owner has uploaded a logo, else with its logo: a symbol you draw in SVG beside the name set in a font of the direction (`src/Logo.tsx`, rule `le-logo`); the menu lists the other pages in the order a visitor reads them (`ordre` on each page, the contact page last), never a page that does not exist.',
] as const;

const QUATRE_PAGES = 'A website has at least four public pages: its home page plus one page per thing a visitor comes for (what is offered, the approach or the people, the work or the places, the news…), always a contact page (`<Contact>` of `@/briques/sections`, with the details the person gave), each in the menu and as rich as the home page in its own way. The legal pages are served by vavi and do not count. A page is built from what the person gave; a fact they did not give is a marked "to be completed" placeholder, said to them, never invented. If the person asks for a single page, propose these four and say why; build one page only if they insist.';
const QUATRE_PAGES_D_UNE_APP = 'The public side of the app is a website too: at least four public pages, the home page plus one page per thing a visitor comes for (what the app does, shown on its own screens and examples; how it works; who it is for; prices only if the person gave them), always a contact page, each in the menu. The work screens behind an account do not count. A fact the person did not give is a marked "to be completed" placeholder, said to them, never invented.';

const PAR_NATURE: Readonly<Partial<Record<Manifeste['nature'], readonly string[]>>> = {
  site: [
    QUATRE_PAGES,
    'A site that publishes over time (a blog, news, recipes, a journal) keeps each piece in `src/articles-du-site.json` ({ "articles": [ { id, titre, chapeau, rubrique?, date: "YYYY-MM-DD", photo?: a name of src/images.json, texte, description? } ] }, `texte` in paragraphs separated by an empty line, `## ` a subheading, `- ` a list, `> ` a quote, `**bold**`, `[link](/page)`), never in a table nor in the code of a page: the owner then writes new ones in the console (screen « Articles ») and each one is pre-rendered, read by Google and AI assistants. Its list page reads `ARTICLES` of `@/lib/articles-du-site`, opens on `<ArticleALaUne>` then `<GrilleDArticles>` (the first one larger, `enCarte(article)`), filters by section; one page `src/pages/<list>/$id.tsx` declares `export const contenu = \'articles\'` and shows `useArticle()` (null: `<Introuvable />` of `@/briques/etats`) with `<EnTeteDArticle>`, `<PhotoDArticle>` and `<CorpsDArticle>` (given the `article`) at reading width, its date and reading time (`minutesDeLecture`), then two or three related pieces. These are in `@/briques/editorial`.',
    'A site that publishes over time, a shop or a site of events offers its newsletter with `<InscriptionALaLettre>` of `@/briques/editorial`, once on the home page and at the end of each piece; the owner finds each subscriber in the Messages of the console. Not on a site that has nothing new to send.',
  ],
  boutique: [QUATRE_PAGES, 'The catalogue shows each product by its photo first, a mosaic or a carousel on the home page, a product page with its gallery and characteristics, and the cart always one click away; a contact page and `<InscriptionALaLettre>` of `@/briques/editorial` for its news.'],
  app: [QUATRE_PAGES_D_UNE_APP, 'The public home page shows what the person gets from the app (the product itself, its own screens filled with its examples) before it explains; the work screens follow the direction too (`langage`).'],
};

const VERIFIER = 'Before `build_preview`, check: does the first screen look like THIS subject? Read the home page from top to bottom as a visitor: does it tell a story, each chapter answering the previous one, with people on it and a voice speaking? Does its signature effect come from this subject? Chapters drawn from this trade, with different rhythms, headlines of different forms, overlines rare, on one type scale and one spacing? Four real photos that show the subject, in one light? Nothing generic, nothing invented, nothing left empty? Then look at the whole page `build_preview` shows you, as an art director, and fix what you see.';

/** L'app a-t-elle une vitrine publique (le guide de la vitrine la concerne) ? */
export const aUneVitrine = (m: Manifeste): boolean => !ceQueLAppPorte(m).privee && m.nature !== 'jeu';

/** Ce que l'accueil rendu affiche (compté par `lib/seo/les-captures`, même forme). */
export interface MesureVue { readonly sections: number; readonly photos: number; readonly photosCassees: number; readonly titres: number }

/**
 * Les défauts objectifs de l'accueil rendu, en phrases pour Claude ; vide : rien à dire. Seulement des faits qu'un
 * visiteur subit : une image qui ne s'affiche pas, un titre principal absent ou en double. Le nombre de sections et de
 * photos n'est PAS compté (Antoine, 26/11 : un quota pousse Claude à remplir ; la richesse reste au guide et aux
 * captures). Jamais un refus : Claude corrige au tour. PUR.
 */
export function lesEcartsDeLAccueil(m: Manifeste, v: MesureVue): readonly string[] {
  if (!aUneVitrine(m)) return [];
  const e: string[] = [];
  if (v.photosCassees > 0) e.push(`${v.photosCassees} image(s) on the home page did not load`);
  if (v.titres !== 1) e.push(`the home page has ${v.titres} <h1> titles; it needs exactly one`);
  return e;
}

/**
 * LE RÉCIT MANQUANT (Antoine, 22/12 : « surtout pas une succession d'information mais une histoire qui se raconte ») : une
 * vitrine dont la direction n'a pas encore d'`intention.recit` reçoit, en tête de son guide, de l'écrire avant ses pages.
 * Jamais un refus : une direction d'avant se lit telle quelle. PUR.
 */
export const LE_RECIT_A_ECRIRE = 'The direction has no `intention.recit` yet: before writing or rewriting the public pages, write in it the story the home page tells, chapter by chapter, drawn from what this trade is made of (its people, gestures, materials, places, seasons), in its own number and order, with `configure_backend`, then build the page as that story.';

export interface GuideDeDesign {
  readonly guide: readonly string[];
  /** Le langage visuel (`le-langage.ts`) : typographie, rythme, profondeur, mouvement, et le style du registre choisi. */
  readonly langage: readonly string[];
  /** La direction rédigée d'app.json, rendue telle quelle : Claude la relit à chaque page. */
  readonly direction?: Manifeste['direction']['intention'];
  readonly regles: readonly { readonly id: string; readonly texte: string }[];
}

/** Le guide et les règles de l'app ; `reprise` : elle reprend une autre app, dont elle garde la mise en page. */
export function leGuideDeDesign(m: Manifeste, o: { readonly reprise?: boolean } = {}): GuideDeDesign {
  const porte = ceQueLAppPorte(m);
  const vitrine = aUneVitrine(m);
  const regles = REGLES.filter((r) => r.sujet !== 'methode' && (!r.natures || r.natures.includes(m.nature)) && (!r.porte || Boolean(porte[r.porte]))
    && (!r.seulement || r.seulement === (o.reprise ? 'reprise' : 'creation')));
  return {
    guide: [...(vitrine && !o.reprise && !m.direction.intention?.recit ? [LE_RECIT_A_ECRIRE] : []), ...(vitrine ? VITRINE : []), ...(PAR_NATURE[m.nature] ?? []).filter((l) => vitrine || l !== QUATRE_PAGES_D_UNE_APP), ...(vitrine ? [VERIFIER] : [])],
    // Les écrans de travail suivent la direction (30/11) : une app à vitrine reçoit aussi leur langage ; une app privée, lui seul.
    langage: vitrine ? [...leLangageDe(m.direction), ...(m.nature === 'app' ? LE_LANGAGE_DU_TRAVAIL : [])] : m.nature === 'app' ? leLangageDuTravail(m.direction) : [],
    ...(m.direction.intention ? { direction: m.direction.intention } : {}),
    regles: regles.map((r) => ({ id: r.id, texte: r.texte })),
  };
}

/**
 * LE GUIDE AVANT LE PROJET (26/11) : lu avant `create_project`, pour que la direction d'app.json soit écrite en le
 * connaissant. Ce qu'il remplace : une direction choisie avant toute consigne (le guide ne se lisait qu'avec un projet).
 * Sans nature : le guide de toutes. PUR.
 */
export function leGuideAvantLeProjet(nature?: Manifeste['nature']): { readonly direction: readonly string[]; readonly guide: readonly string[]; readonly langage: readonly string[] } {
  const vitrine = nature !== 'jeu';
  return {
    direction: ECRIRE_LA_DIRECTION,
    guide: [...(vitrine ? VITRINE : []), ...(nature ? PAR_NATURE[nature] ?? [] : Object.values(PAR_NATURE).flat()), ...(vitrine ? [VERIFIER] : [])],
    langage: vitrine ? leLangageDe() : [],
  };
}
