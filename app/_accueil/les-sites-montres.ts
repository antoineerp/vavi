/**
 * PURE — les sites faits avec vavi que la page d'accueil montre. Un site n'y entre qu'avec l'accord écrit de son
 * propriétaire et une capture posée dans `public/accueil/` (Antoine, 03/12). Vide, la section n'est pas affichée :
 * la page ne montre jamais un cadre vide ni un exemple inventé.
 */
import type { LangueDeLAccueil } from './la-page';

export interface SiteMontre {
  readonly nom: string;
  /** L'adresse publique du site, https. */
  readonly adresse: string;
  /** Le fichier de la capture dans `public/accueil/` (1280 × 800). */
  readonly capture: string;
  /** Ce que le site fait avec vavi, en quelques mots, dans chaque langue. */
  readonly fait: Readonly<Record<LangueDeLAccueil, string>>;
}

export const SITES_MONTRES: readonly SiteMontre[] = [];

const enHtml = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** La section, ou rien quand aucun site n'a encore été accordé.
  * `images` : l'adresse absolue du dossier `public/accueil/` (la page peut être servie sous un autre nom). */
export function lesSitesMontres(langue: LangueDeLAccueil, images: string, sites: readonly SiteMontre[] = SITES_MONTRES): string {
  if (sites.length === 0) return '';
  const fr = langue === 'fr';
  const cartes = sites.map((s) => `<a class="site" href="${enHtml(s.adresse)}" target="_blank" rel="noopener">`
    + `<img src="${enHtml(images)}/${enHtml(s.capture)}" alt="${enHtml(fr ? `La page d'accueil de ${s.nom}` : `The home page of ${s.nom}`)}" width="1280" height="800" loading="lazy">`
    + `<b>${enHtml(s.nom)}</b><span>${enHtml(s.fait[langue])}</span></a>`).join('');
  return `<section id="sites" aria-labelledby="t-sites"><div class="enveloppe"><span class="repere">${fr ? 'Exemples' : 'Examples'}</span>`
    + `<h2 id="t-sites">${fr ? 'Des sites en ligne, pas des démos' : 'Live sites, not demos'}</h2><div class="sites">${cartes}</div></div></section>`;
}
