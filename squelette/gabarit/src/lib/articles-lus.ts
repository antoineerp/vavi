/**
 * LES ARTICLES D'UN SITE QUI PUBLIE (Antoine, 22/12 : « que les articles de blog puissent s'ajouter depuis la console, sans
 * Claude, pour tous les projets »). Un article est une entrée de `src/articles-du-site.json` : Claude l'y écrit, la personne
 * l'écrit dans l'écran « Articles » de la console, sans modèle. La page `src/pages/<x>/$id.tsx` qui déclare
 * `export const contenu = 'articles'` les sert un par un ; au build, chaque article est pré-rendu comme une page (lu sans
 * JavaScript par Google et les assistants IA), parce que son adresse est connue d'avance.
 *
 * Ce qu'il remplace : l'article tenu dans une ligne de table (la page `$id` n'était jamais pré-rendue, l'assistant IA ne le
 * lisait pas) et l'article écrit dans le code d'une page (seul Claude pouvait en ajouter un).
 *
 * PUR, sans import : lu par le build de l'app (`vite.config.ts`, qui refuse un fichier mal formé en nommant l'article), par
 * l'app (`articles.ts`), par la console (`lib/contenus/les-articles.ts`) et par le pré-rendu.
 */
export const CHEMIN_DES_ARTICLES = 'src/articles-du-site.json';
/** La déclaration de la page qui sert un article : `export const contenu = 'articles'`. */
export const CONTENU_DES_ARTICLES = 'articles';

/** Une photo que la personne a envoyée pour l'article (gardée par vavi, sans ses métadonnées). */
export interface PhotoEnvoyee { readonly source: string; readonly largeur: number; readonly hauteur: number; readonly alt: string }

export interface ArticleDuSite {
  /** Le dernier segment de son adresse : minuscules, chiffres, tirets ; fixé à la création. */
  readonly id: string;
  readonly titre: string;
  /** Les deux ou trois phrases sous le titre, aussi montrées sur la carte de l'article. */
  readonly chapeau: string;
  readonly rubrique: string | null;
  /** AAAA-MM-JJ. */
  readonly date: string;
  /** Le nom d'une photo de `src/images.json`, ou une photo envoyée. */
  readonly photo: string | PhotoEnvoyee | null;
  /** Le texte : paragraphes séparés par une ligne vide ; `## ` un intertitre, `- ` une liste, `> ` une citation (`blocsDuTexte`). */
  readonly texte: string;
  /** Ce que Google montre sous le lien ; absente : le chapeau. */
  readonly description: string | null;
}

export const LIMITES_D_UN_ARTICLE = { titre: 160, chapeau: 500, rubrique: 60, description: 300, texte: 60_000, articles: 500 } as const;
export const ID_D_ARTICLE = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SOURCE = /^https:\/\/[^\s"<>]{1,1000}$/;

/** PURE — l'adresse courte d'un titre, sans accents, unique parmi `prises`. */
export function idDuTitre(titre: string, prises: ReadonlySet<string> = new Set()): string {
  const base = titre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/, '') || 'article';
  let id = base;
  for (let n = 2; prises.has(id); n++) id = `${base}-${n}`;
  return id;
}

const texteDe = (v: unknown): string => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim() : '');
const dateValide = (d: string): boolean => DATE.test(d) && !Number.isNaN(new Date(`${d}T00:00:00Z`).getTime()) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);

function photoLue(v: unknown): ArticleDuSite['photo'] | { erreur: string } {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v === 'string') return /^[A-Za-z0-9_-]{1,80}$/.test(v) ? v : { erreur: '« photo » est le nom d’une photo de src/images.json' };
  const o = v as Record<string, unknown>;
  if (typeof v !== 'object' || typeof o.source !== 'string' || !SOURCE.test(o.source)) return { erreur: '« photo » envoyée : « source » est une adresse https' };
  const largeur = Number(o.largeur), hauteur = Number(o.hauteur);
  if (!(largeur > 0 && hauteur > 0)) return { erreur: '« photo » envoyée : « largeur » et « hauteur » sont des nombres' };
  return { source: o.source, largeur: Math.round(largeur), hauteur: Math.round(hauteur), alt: texteDe(o.alt).slice(0, 300) };
}

/** PURE — un article relu ; ce qui ne va pas est dit, champ nommé. */
export function lArticleRelu(brut: unknown): { readonly ok: true; readonly article: ArticleDuSite } | { readonly ok: false; readonly detail: string } {
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return { ok: false, detail: 'un article est un objet { id, titre, chapeau, date, texte }' };
  const o = brut as Record<string, unknown>;
  const L = LIMITES_D_UN_ARTICLE;
  const id = texteDe(o.id), titre = texteDe(o.titre), chapeau = texteDe(o.chapeau), date = texteDe(o.date), texte = texteDe(o.texte);
  const rubrique = texteDe(o.rubrique), description = texteDe(o.description);
  if (!ID_D_ARTICLE.test(id)) return { ok: false, detail: `« id » s’écrit en minuscules, chiffres et tirets (lu : « ${id.slice(0, 80)} »)` };
  if (!titre || titre.length > L.titre) return { ok: false, detail: `« titre » est obligatoire, ${L.titre} caractères au plus` };
  if (!chapeau || chapeau.length > L.chapeau) return { ok: false, detail: `« chapeau » est obligatoire, ${L.chapeau} caractères au plus` };
  if (!dateValide(date)) return { ok: false, detail: `« date » s’écrit AAAA-MM-JJ (lu : « ${date.slice(0, 30)} »)` };
  if (!texte || texte.length > L.texte) return { ok: false, detail: `« texte » est obligatoire, ${L.texte} caractères au plus` };
  if (rubrique.length > L.rubrique) return { ok: false, detail: `« rubrique » : ${L.rubrique} caractères au plus` };
  if (description.length > L.description) return { ok: false, detail: `« description » : ${L.description} caractères au plus` };
  const photo = photoLue(o.photo);
  if (photo && typeof photo === 'object' && 'erreur' in photo) return { ok: false, detail: photo.erreur };
  return { ok: true, article: { id, titre, chapeau, rubrique: rubrique || null, date, photo: photo as ArticleDuSite['photo'], texte, description: description || null } };
}

/** PURE — `src/articles-du-site.json` relu : absent ou vide, aucun article ; mal formé, l'article fautif nommé. */
export function lesArticlesLus(texte: string | undefined): { readonly ok: true; readonly articles: readonly ArticleDuSite[] } | { readonly ok: false; readonly detail: string } {
  if (texte === undefined || texte.trim() === '') return { ok: true, articles: [] };
  let o: unknown;
  try { o = JSON.parse(texte); } catch (e) { return { ok: false, detail: `${CHEMIN_DES_ARTICLES} n’est pas du JSON : ${String((e as Error)?.message ?? e).slice(0, 160)}` }; }
  const liste = o && typeof o === 'object' && !Array.isArray(o) ? (o as { articles?: unknown }).articles : undefined;
  if (!Array.isArray(liste)) return { ok: false, detail: `${CHEMIN_DES_ARTICLES} s’écrit { "articles": [ … ] }` };
  if (liste.length > LIMITES_D_UN_ARTICLE.articles) return { ok: false, detail: `${LIMITES_D_UN_ARTICLE.articles} articles au plus` };
  const vus = new Set<string>();
  const articles: ArticleDuSite[] = [];
  for (const [i, brut] of liste.entries()) {
    const r = lArticleRelu(brut);
    const nom = typeof (brut as { id?: unknown })?.id === 'string' ? `« ${(brut as { id: string }).id.slice(0, 80)} »` : `n° ${i + 1}`;
    if (!r.ok) return { ok: false, detail: `${CHEMIN_DES_ARTICLES}, article ${nom} : ${r.detail}` };
    if (vus.has(r.article.id)) return { ok: false, detail: `${CHEMIN_DES_ARTICLES} : deux articles ont l’id « ${r.article.id} »` };
    vus.add(r.article.id);
    articles.push(r.article);
  }
  return { ok: true, articles };
}

/** PURE — du plus récent au plus ancien ; à date égale, l'ordre du fichier. */
export const articlesTries = (articles: readonly ArticleDuSite[]): readonly ArticleDuSite[] =>
  articles.map((a, i) => ({ a, i })).sort((x, y) => y.a.date.localeCompare(x.a.date) || x.i - y.i).map((x) => x.a);

/** PURE — le fichier tel que la console l'écrit : les champs vides omis. */
export const lesArticlesEcrits = (articles: readonly ArticleDuSite[]): string => `${JSON.stringify({
  articles: articles.map((a) => ({ id: a.id, titre: a.titre, chapeau: a.chapeau, ...(a.rubrique ? { rubrique: a.rubrique } : {}), date: a.date,
    ...(a.photo ? { photo: a.photo } : {}), ...(a.description ? { description: a.description } : {}), texte: a.texte })),
}, null, 2)}\n`;

/** PURE — l'adresse de l'article sous la page qui les sert (`/blog/:id` → `/blog/<id>`). */
export const adresseSous = (chemin: string, id: string): string => chemin.replace(/:[^/]+/, id);

// ——— Le texte d'un article ———

export type BlocDArticle =
  | { readonly type: 'paragraphe'; readonly texte: string }
  | { readonly type: 'intertitre'; readonly niveau: 2 | 3; readonly texte: string }
  | { readonly type: 'citation'; readonly texte: string }
  | { readonly type: 'liste'; readonly ordonnee: boolean; readonly elements: readonly string[] };

const PUCE = /^[-*•]\s+/;
const NUMERO = /^\d{1,3}[.)]\s+/;

/**
 * PURE — les blocs d'un texte écrit à la main : un paragraphe par groupe de lignes séparé d'une ligne vide ; `## ` (ou `### `)
 * ouvre un intertitre, des lignes en `- ` une liste à puces, en `1. ` une liste numérotée, en `> ` une citation. Un retour à
 * la ligne simple dans un paragraphe reste une espace.
 */
export function blocsDuTexte(texte: string): readonly BlocDArticle[] {
  const blocs: BlocDArticle[] = [];
  for (const groupe of texte.replace(/\r\n?/g, '\n').split(/\n\s*\n/)) {
    const lignes = groupe.split('\n').map((l) => l.trim()).filter(Boolean);
    let i = 0;
    while (i < lignes.length) {
      const l = lignes[i]!;
      const titre = /^(#{2,3})\s+(.+)$/.exec(l);
      if (titre) { blocs.push({ type: 'intertitre', niveau: titre[1]!.length as 2 | 3, texte: titre[2]! }); i++; continue; }
      const prendre = (motif: RegExp): string[] => { const xs: string[] = []; while (i < lignes.length && motif.test(lignes[i]!)) xs.push(lignes[i++]!.replace(motif, '')); return xs; };
      if (PUCE.test(l)) { blocs.push({ type: 'liste', ordonnee: false, elements: prendre(PUCE) }); continue; }
      if (NUMERO.test(l)) { blocs.push({ type: 'liste', ordonnee: true, elements: prendre(NUMERO) }); continue; }
      if (l.startsWith('>')) { blocs.push({ type: 'citation', texte: prendre(/^>\s?/).join(' ') }); continue; }
      const xs: string[] = [];
      while (i < lignes.length && !/^#{2,3}\s/.test(lignes[i]!) && !PUCE.test(lignes[i]!) && !NUMERO.test(lignes[i]!) && !lignes[i]!.startsWith('>')) xs.push(lignes[i++]!);
      blocs.push({ type: 'paragraphe', texte: xs.join(' ') });
    }
  }
  return blocs;
}

export type MorceauDeTexte =
  | { readonly type: 'texte'; readonly texte: string }
  | { readonly type: 'gras'; readonly texte: string }
  | { readonly type: 'italique'; readonly texte: string }
  | { readonly type: 'lien'; readonly texte: string; readonly vers: string };

/** Une adresse de lien qu'un article peut porter : une page du site, une adresse https, un courriel, un téléphone. */
const VERS = /^(\/[^\s"<>]{0,300}|https:\/\/[^\s"<>]{1,1000}|mailto:[^\s"<>]{3,200}|tel:\+?[0-9 .-]{3,30})$/;

/** PURE — `**gras**`, `*italique*` et `[texte](/page)` dans une ligne ; un lien vers une adresse non permise reste du texte. */
export function morceauxEnLigne(texte: string): readonly MorceauDeTexte[] {
  const morceaux: MorceauDeTexte[] = [];
  const motif = /\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let fin = 0;
  for (const m of texte.matchAll(motif)) {
    if (m.index! > fin) morceaux.push({ type: 'texte', texte: texte.slice(fin, m.index) });
    if (m[1] !== undefined) morceaux.push({ type: 'gras', texte: m[1] });
    else if (m[2] !== undefined) morceaux.push({ type: 'italique', texte: m[2] });
    else if (VERS.test(m[4]!)) morceaux.push({ type: 'lien', texte: m[3]!, vers: m[4]! });
    else morceaux.push({ type: 'texte', texte: m[3]! });
    fin = m.index! + m[0].length;
  }
  if (fin < texte.length) morceaux.push({ type: 'texte', texte: texte.slice(fin) });
  return morceaux;
}

/** PURE — le texte sans ses marques, pour compter ses mots ou le lire d'un coup. */
export const textePlat = (texte: string): string => blocsDuTexte(texte)
  .flatMap((b) => (b.type === 'liste' ? b.elements : [b.texte])).map((l) => morceauxEnLigne(l).map((m) => m.texte).join('')).join('\n');
