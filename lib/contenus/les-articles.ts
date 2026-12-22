/**
 * LES ARTICLES ÉCRITS DANS LA CONSOLE (Antoine, 22/12 : « Oui, pour tous les projets » — que les articles de blog puissent
 * s'ajouter depuis la console, sans Claude). La personne écrit, change ou retire un article dans l'écran « Articles » ;
 * `src/articles-du-site.json` est réécrit en UNE version sur le fichier lu (empreinte attendue), l'aperçu rebâti, et chaque article
 * pré-rendu au build (`le-pre-rendu.ts`) : Google et les assistants IA le lisent sans JavaScript. Exception à la règle 4
 * élargie par Antoine le 22/12, comme les textes, les photos et le référencement. Le format est celui du gabarit
 * (`squelette/gabarit/src/lib/articles-lus.ts`), relu de la même façon des deux côtés.
 *
 * Ce qu'il remplace : demander à Claude chaque nouvel article (écrit dans le code d'une page, seul moyen d'être pré-rendu).
 */
import { faitsDeLApp } from '@/squelette/gabarit/src/lib/faits';
import {
  CHEMIN_DES_ARTICLES, adresseSous, idDuTitre, lArticleRelu, lesArticlesEcrits, lesArticlesLus, articlesTries,
  type ArticleDuSite, type PhotoEnvoyee,
} from '@/squelette/gabarit/src/lib/articles-lus';

export { CHEMIN_DES_ARTICLES, type ArticleDuSite, type PhotoEnvoyee };

/** Ce que le formulaire de la console envoie pour un article. */
export interface ArticleSaisi {
  readonly titre: string;
  readonly chapeau: string;
  readonly rubrique?: string;
  readonly date: string;
  readonly texte: string;
  readonly description?: string;
  /** `undefined` : la photo ne change pas ; `null` : retirée ; un nom de `src/images.json` ou une photo envoyée. */
  readonly photo?: string | PhotoEnvoyee | null;
}

type Resultat = { readonly ok: true; readonly texte: string; readonly id: string } | { readonly ok: false; readonly detail: string };

/**
 * PURE — `src/articles-du-site.json` où l'article `id` prend ce qui est saisi (`id` absent : un nouvel article, son adresse tirée de
 * son titre, unique). L'adresse d'un article ne change jamais : un lien déjà partagé reste bon.
 */
export function avecLArticle(avant: string | undefined, saisi: ArticleSaisi, id?: string): Resultat {
  const lus = lesArticlesLus(avant);
  if (!lus.ok) return { ok: false, detail: `le fichier des articles ne se lit pas (${lus.detail}) : demandez à Claude de le réparer` };
  const ancien = id ? lus.articles.find((a) => a.id === id) : undefined;
  if (id && !ancien) return { ok: false, detail: 'cet article n’existe plus : rechargez la page' };
  const lId = ancien?.id ?? idDuTitre(saisi.titre, new Set(lus.articles.map((a) => a.id)));
  const r = lArticleRelu({ ...saisi, id: lId, photo: saisi.photo === undefined ? ancien?.photo ?? null : saisi.photo });
  if (!r.ok) return { ok: false, detail: r.detail.replace(/« (\w+) »/g, (_m, champ: string) => `« ${CHAMPS[champ] ?? champ} »`) };
  const articles = ancien ? lus.articles.map((a) => (a.id === lId ? r.article : a)) : [r.article, ...lus.articles];
  const verif = lesArticlesLus(lesArticlesEcrits(articles));
  if (!verif.ok) return { ok: false, detail: verif.detail };
  return { ok: true, texte: lesArticlesEcrits(articles), id: lId };
}

/** Les noms des champs tels que la personne les voit dans le formulaire. */
const CHAMPS: Readonly<Record<string, string>> = { titre: 'Titre', chapeau: 'Introduction', date: 'Date', texte: 'Texte', rubrique: 'Rubrique', description: 'Description pour Google', photo: 'Photo', id: 'adresse' };

/** PURE — `src/articles-du-site.json` sans l'article `id`. */
export function sansLArticle(avant: string | undefined, id: string): Resultat {
  const lus = lesArticlesLus(avant);
  if (!lus.ok) return { ok: false, detail: lus.detail };
  if (!lus.articles.some((a) => a.id === id)) return { ok: false, detail: 'cet article n’existe plus : rechargez la page' };
  return { ok: true, texte: lesArticlesEcrits(lus.articles.filter((a) => a.id !== id)), id };
}

/**
 * PURE — ce que l'écran « Articles » montre d'un projet : la page qui sert les articles (`contenu = 'articles'`, son
 * adresse), les articles du plus récent au plus ancien, et ce qui ne se lit pas. `page: null` : le site n'a pas de blog
 * prêt pour la console ; Claude le pose (une liste et une page d'article).
 */
export function lEtatDesArticles(fichiers: ReadonlyMap<string, string>): {
  readonly page: string | null;
  readonly articles: readonly ArticleDuSite[];
  readonly illisible: string | null;
} {
  let page: string | null = null;
  try {
    const faits = faitsDeLApp([...fichiers].filter(([c]) => c.startsWith('src/pages/') && c.endsWith('.tsx')).map(([c, source]) => ({ fichier: c.slice('src/pages/'.length), source })));
    page = faits.pages.find((p) => p.contenu === 'articles')?.chemin ?? null;
  } catch { page = null; }
  const lus = lesArticlesLus(fichiers.get(CHEMIN_DES_ARTICLES));
  return { page, articles: lus.ok ? articlesTries(lus.articles) : [], illisible: lus.ok ? null : lus.detail };
}

/** L'adresse d'un article sur le site (`/blog/<id>`). PURE. */
export const lAdresseDeLArticle = (page: string, id: string): string => adresseSous(page, id);

/** PURE — l'article saisi dans le formulaire (FormData), relu champ par champ ; la photo est lue à part. */
export function lArticleDuFormulaire(f: { get(nom: string): unknown }): Omit<ArticleSaisi, 'photo'> {
  const t = (n: string): string => (typeof f.get(n) === 'string' ? (f.get(n) as string) : '');
  return { titre: t('titre'), chapeau: t('chapeau'), rubrique: t('rubrique'), date: t('date'), texte: t('texte'), description: t('description') };
}
