/**
 * LES CONSTATS DE L'AGENT SEO — ce qu'il a trouvé à corriger, tiré de la note des pages et du relevé, SANS modèle : ils
 * se montrent même quand le propriétaire n'a pas de clé Anthropic. Chacun nomme la page et dit où se corrige la chose.
 * PUR. Neuf (Antoine, 03/12 : « je n'arrive pas bien à voir ce qu'il a fait et amélioré » : sans clé, l'agent ne disait
 * rien de ce qu'il avait vu).
 */
import { DESCRIPTION, TITRE, type NoteDUnePage } from '@/lib/seo/la-note';
import type { Releve } from './le-releve';

export type CodeDuConstat = 'titre' | 'titre_double' | 'description' | 'texte' | 'image' | 'editeur' | 'google' | 'aucune_lecture_ia';
export interface Constat { readonly code: CodeDuConstat; readonly page?: string; readonly mesure?: number }

/** Au plus tant de constats par relevé : le plus utile d'abord (le site entier, puis page par page). */
export const CONSTATS_AU_PLUS = 12;

export function lesConstats(notes: readonly NoteDUnePage[], releve: Pick<Releve, 'google' | 'lectures'>): readonly Constat[] {
  const site: Constat[] = [];
  const rate = (c: string) => notes.some((n) => n.points.some((p) => p.critere === c && !p.ok));
  if (rate('editeur')) site.push({ code: 'editeur' });
  if (rate('image')) site.push({ code: 'image' });
  if (!releve.google) site.push({ code: 'google' });
  if (notes.length > 0 && releve.lectures.assistant === 0) site.push({ code: 'aucune_lecture_ia' });
  const pages: Constat[] = notes.flatMap((n) => n.points.flatMap((p): Constat[] => {
    if (p.ok) return [];
    if (p.critere === 'titre' || p.critere === 'description' || p.critere === 'texte') return [{ code: p.critere, page: n.adresse, ...(p.mesure !== undefined ? { mesure: p.mesure } : {}) }];
    if (p.critere === 'titre_unique') return [{ code: 'titre_double', page: n.adresse }];
    return [];
  }));
  return [...site, ...pages].slice(0, CONSTATS_AU_PLUS);
}

const BORNES = { titre: TITRE, description: DESCRIPTION } as const;

/** Le constat dit au propriétaire, avec où il se corrige. PUR. */
export function enMots(c: Constat, langue: 'fr' | 'en'): string {
  const fr = langue === 'fr';
  const page = c.page === '/' ? (fr ? 'l’accueil' : 'the home page') : c.page ?? '';
  switch (c.code) {
    case 'titre': {
      const court = (c.mesure ?? 0) < BORNES.titre.min;
      return fr ? `Le titre de ${page} fait ${c.mesure ?? 0} caractères : trop ${court ? 'court' : 'long'} pour Google (${BORNES.titre.min} à ${BORNES.titre.max}). À changer dans « Note de chaque page » plus bas.`
        : `The title of ${page} has ${c.mesure ?? 0} characters: too ${court ? 'short' : 'long'} for Google (${BORNES.titre.min} to ${BORNES.titre.max}). Change it in “Score of each page” below.`;
    }
    case 'titre_double': return fr ? `${page} a le même titre qu’une autre page : Google ne sait pas laquelle montrer.` : `${page} has the same title as another page: Google cannot tell which one to show.`;
    case 'description': return fr ? `La description de ${page} ${c.mesure ? `fait ${c.mesure} caractères (${BORNES.description.min} à ${BORNES.description.max} conseillés)` : 'manque : Google choisit un extrait au hasard'}.` : `The description of ${page} ${c.mesure ? `has ${c.mesure} characters (${BORNES.description.min} to ${BORNES.description.max} advised)` : 'is missing: Google picks a random excerpt'}.`;
    case 'texte': return fr ? `${page} a peu de texte (${c.mesure ?? 0} caractères) : une IA n’a pas de quoi la citer. Demandez à Claude de l’étoffer.` : `${page} has little text (${c.mesure ?? 0} characters): an AI has nothing to quote. Ask Claude to expand it.`;
    case 'image': return fr ? 'Aucune image de partage : un lien partagé arrive sans image. À choisir dans « Image de partage » plus bas.' : 'No sharing image: a shared link comes without a picture. Choose one in “Sharing image” below.';
    case 'editeur': return fr ? 'Qui publie le site n’est pas dit (nom, adresse, téléphone) : Google et les IA ne savent pas qui vous êtes ni où. À remplir dans « Le site » plus bas.' : 'Who publishes the site is not stated (name, address, phone): Google and AI cannot tell who or where you are. Fill in “The site” below.';
    case 'google': return fr ? 'Search Console n’est pas reliée : l’agent ne voit pas ce que les gens tapent dans Google (Connecteurs → Relier un compte).' : 'Search Console is not connected: the agent cannot see what people type in Google (Connectors → Connect an account).';
    case 'aucune_lecture_ia': return fr ? 'Aucun assistant IA n’a lu le site cette semaine. C’est courant au début : les IA viennent quand quelqu’un pose une question à laquelle le site répond.' : 'No AI assistant read the site this week. Common at first: AI comes when someone asks a question the site answers.';
  }
}
