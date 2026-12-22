/**
 * Les articles du site (`src/articles-du-site.json`, écrits par Claude ou par la personne dans l'écran « Articles » de la console),
 * du plus récent au plus ancien, et leur adresse sous la page qui déclare `export const contenu = 'articles'`.
 *
 *   import { ARTICLES, adresseDeLArticle, useArticle } from '@/lib/articles-du-site';
 *   // la liste (src/pages/blog.tsx) : ARTICLES.map((a) => … vers: adresseDeLArticle(a) …)
 *   // l'article (src/pages/blog/$id.tsx, `export const contenu = 'articles'`) : const a = useArticle(); a ? … : <Introuvable />
 *
 * Le fichier est relu au build (`vite.config.ts`) : un article mal formé arrête le build en se nommant.
 */
import { useParams } from 'react-router';
import FAITS from 'virtual:faits';
import { IMAGES, type ImageDeLApp } from '../images';
import { adresseSous, articlesTries, lesArticlesLus, textePlat, type ArticleDuSite } from './articles-lus';

export type { ArticleDuSite, PhotoEnvoyee } from './articles-lus';

// Absent (un site sans article), le fichier n'est pas importé : aucun article.
const fichier = Object.values(import.meta.glob('../articles-du-site.json', { eager: true, import: 'default' }))[0];
const lu = lesArticlesLus(fichier === undefined ? undefined : JSON.stringify(fichier));

export const ARTICLES: readonly ArticleDuSite[] = lu.ok ? articlesTries(lu.articles) : [];

/** Les rubriques des articles, dans l'ordre où elles apparaissent. */
export const RUBRIQUES: readonly string[] = [...new Set(ARTICLES.flatMap((a) => (a.rubrique ? [a.rubrique] : [])))];

const PAGE = FAITS.pages.find((p) => p.contenu === 'articles');

/** L'adresse de l'article (`/blog/<id>`) ; sans page qui sert les articles, `null`. */
export const adresseDeLArticle = (a: ArticleDuSite): string | null => (PAGE ? adresseSous(PAGE.chemin, a.id) : null);

/** L'article de l'adresse ouverte, dans la page qui les sert ; `null` : aucun n'a cet id. */
export function useArticle(): ArticleDuSite | null {
  const id = Object.values(useParams())[0];
  return ARTICLES.find((a) => a.id === id) ?? null;
}

/** L'article qu'une adresse montre (`/blog/<id>`), pour la tête de la page ; `null` sinon. PUR. */
export function lArticleDeLAdresse(chemin: string): ArticleDuSite | null {
  if (!PAGE) return null;
  const [avant, apres] = PAGE.chemin.split(/:[^/]+/) as [string, string];
  if (!chemin.startsWith(avant) || !chemin.endsWith(apres)) return null;
  const id = chemin.slice(avant.length, chemin.length - apres.length);
  return ARTICLES.find((a) => a.id === id) ?? null;
}

/** Les minutes de lecture d'un article (220 mots par minute, au moins 1). */
export const minutesDeLecture = (a: ArticleDuSite): number => Math.max(1, Math.round((textePlat(a.texte).match(/\S+/g) ?? []).length / 220));

/** L'adresse de la photo de l'article, la plus grande (pour l'image de partage) ; `null` : aucune. */
export function sourceDeLaPhoto(a: ArticleDuSite): string | null {
  if (!a.photo) return null;
  if (typeof a.photo === 'object') return a.photo.source;
  const i = (IMAGES as Readonly<Record<string, ImageDeLApp | undefined>>)[a.photo];
  return i?.fournie?.video ? null : i?.fournie?.source ?? i?.sources[i.sources.length - 1]?.[1] ?? null;
}
