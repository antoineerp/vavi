/**
 * LA PHOTO PRÉPARÉE PAR LE NAVIGATEUR avant son envoi dans « Gérer le contenu » : la règle seule, sans rien de Node, pour
 * que la page la lise aussi. PUR.
 */

/** Le poids d'une photo que vavi garde telle quelle. */
export const TAILLE_MAX_D_UNE_PHOTO = 8 * 1024 * 1024;

/** Le plus grand côté d'une photo que le navigateur prépare avant l'envoi : assez pour un écran large, net. */
export const COTE_D_UNE_PHOTO_PREPAREE = 2560;
const TYPES_GARDES = new Set<string>(['image/jpeg', 'image/png', 'image/webp']);

export type PreparationDUnePhoto =
  | { readonly preparer: false }
  | { readonly preparer: true; readonly largeur: number; readonly hauteur: number; readonly type: 'image/jpeg' | 'image/webp'; readonly pourquoi: 'format' | 'poids' };

/**
 * PUR — ce que le navigateur fait d'une photo choisie dans « Gérer le contenu », avant de l'envoyer (Antoine, 07/12 : une
 * photo de son ordinateur ne passait pas, refusée hors de sa vue). Une photo JPEG, PNG ou WebP sous 8 Mo part telle
 * quelle, octet pour octet ; une autre (plus lourde, ou dans un format que vavi ne garde pas : HEIC, AVIF, GIF, BMP…) est
 * redessinée à 2560 px au plus de côté, en JPEG (en WebP si elle peut avoir de la transparence) : réparée plutôt que
 * refusée, et dit à la personne. Ce qu'il remplace : le refus « la photo dépasse 8 Mo » ou « doit être un JPEG… », rendu
 * après l'envoi.
 */
export function laPreparationDUnePhoto(p: { readonly type: string; readonly taille: number; readonly largeur: number; readonly hauteur: number }): PreparationDUnePhoto {
  const format = !TYPES_GARDES.has(p.type);
  const poids = p.taille > TAILLE_MAX_D_UNE_PHOTO;
  if (!format && !poids) return { preparer: false };
  const echelle = Math.min(1, COTE_D_UNE_PHOTO_PREPAREE / Math.max(p.largeur, p.hauteur, 1));
  const transparence = ['image/png', 'image/webp', 'image/gif', 'image/avif'].includes(p.type);
  return { preparer: true, largeur: Math.max(1, Math.round(p.largeur * echelle)), hauteur: Math.max(1, Math.round(p.hauteur * echelle)),
    type: transparence ? 'image/webp' : 'image/jpeg', pourquoi: format ? 'format' : 'poids' };
}
