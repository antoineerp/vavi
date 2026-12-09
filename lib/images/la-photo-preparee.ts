/**
 * LA PHOTO PRÉPARÉE PAR LE NAVIGATEUR avant son envoi dans « Gérer le contenu » : la règle seule, sans rien de Node, pour
 * que la page la lise aussi. PUR.
 */

/** Le poids d'une photo que vavi garde telle quelle. */
export const TAILLE_MAX_D_UNE_PHOTO = 8 * 1024 * 1024;
/** Le poids d'une vidéo que vavi garde (`la-video.ts`). */
export const TAILLE_MAX_D_UNE_VIDEO = 60 * 1024 * 1024;

const EXTENSION_D_IMAGE = /\.(jpe?g|png|webp|gif|bmp|tiff?|heic|heif|avif)$/i;
const EXTENSION_DE_VIDEO = /\.(mp4|m4v|webm|mov|qt|avi|mkv|3gp)$/i;

export type NatureDUnFichierChoisi =
  | { readonly nature: 'photo' | 'video'; readonly heic?: boolean }
  | { readonly nature: 'refus'; readonly pourquoi: 'mov' | 'video_trop_lourde' | 'video_ici' | 'ni_photo_ni_video' };

/**
 * Ce qu'est le fichier choisi dans « Gérer le contenu », d'après son type et son nom, avant tout envoi (Antoine, 09/12 : une
 * vidéo choisie à la place d'une photo recevait « une photo HEIC d'iPhone, par exemple », trompeur). `videoPermise` : le
 * champ accepte une vidéo à la place d'une photo (une photo de page, pas le logo). Le serveur relit les octets. PUR.
 */
export function laNatureDuFichierChoisi(f: { readonly type: string; readonly nom: string; readonly taille: number }, videoPermise: boolean): NatureDUnFichierChoisi {
  const type = f.type.toLowerCase();
  if (type.startsWith('video/') || (!type.startsWith('image/') && EXTENSION_DE_VIDEO.test(f.nom))) {
    if (!videoPermise) return { nature: 'refus', pourquoi: 'video_ici' };
    if (type === 'video/quicktime' || /\.(mov|qt)$/i.test(f.nom)) return { nature: 'refus', pourquoi: 'mov' };
    if (f.taille > TAILLE_MAX_D_UNE_VIDEO) return { nature: 'refus', pourquoi: 'video_trop_lourde' };
    return { nature: 'video' };
  }
  if (type.startsWith('image/') || EXTENSION_D_IMAGE.test(f.nom)) return { nature: 'photo', ...(/hei[cf]/.test(type) || /\.hei[cf]$/i.test(f.nom) ? { heic: true } : {}) };
  return { nature: 'refus', pourquoi: 'ni_photo_ni_video' };
}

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
