/**
 * Une photo de l'app, servie à la bonne taille. `nom` : une image posée par `search_images`. `prioritaire` : la photo
 * du haut de la page, chargée tout de suite ; les autres attendent d'approcher de l'écran. Celle que le propriétaire a
 * fournie dans l'aperçu se montre à la place ; `data-image` la désigne à l'aperçu.
 *
 * Le propriétaire peut aussi mettre une VIDÉO à la place d'une photo (Antoine, 09/12 : la photo du haut de l'accueil
 * remplacée par sa vidéo, depuis « Gérer le contenu ») : elle tient la même place, avec les mêmes classes, et se lit
 * seule, sans le son, en boucle, sans commandes, comme une photo qui bouge ; la photo de la banque se montre pendant son
 * chargement, et à sa place, immobile, pour qui a demandé moins de mouvement. Ce qu'il remplace : `<img>` seul, une vidéo
 * fournie ne pouvait pas s'y montrer.
 */
import { IMAGES, type ImageDeLApp, type NomDImage } from '../images';

export function Photo({ nom, className, prioritaire = false, tailles = '100vw' }: {
  readonly nom: NomDImage;
  readonly className?: string;
  readonly prioritaire?: boolean;
  /** La largeur qu'elle occupe à l'écran, au format `sizes` : `100vw`, `(min-width: 768px) 50vw, 100vw`… */
  readonly tailles?: string;
}) {
  const posee = (IMAGES as Readonly<Record<string, ImageDeLApp>>)[nom] as ImageDeLApp;
  const f = posee.fournie;
  if (f?.video) {
    const attente = posee.sources[posee.sources.length - 1]?.[1];
    const moinsDeMouvement = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    return (
      <video
        data-image={nom}
        aria-label={f.alt || posee.alt}
        poster={attente}
        width={posee.largeur}
        height={posee.hauteur}
        className={`object-cover ${className ?? ''}`}
        playsInline
        loop
        autoPlay={!moinsDeMouvement}
        preload={prioritaire ? 'auto' : 'metadata'}
        // `muted` posé en attribut : sans lui, un téléphone refuse la lecture seule (React ne l'écrit pas dans le HTML).
        ref={(e) => { if (e) { e.muted = true; e.setAttribute('muted', ''); } }}
      >
        <source src={f.source} type={f.video} />
      </video>
    );
  }
  const image = f ? { alt: f.alt || posee.alt, largeur: f.largeur, hauteur: f.hauteur, sources: [[f.largeur, f.source] as const] } : posee;
  const plusGrande = image.sources[image.sources.length - 1];
  return (
    <img
      data-image={nom}
      src={plusGrande?.[1]}
      srcSet={image.sources.map(([l, s]) => `${s} ${l}w`).join(', ')}
      sizes={tailles}
      alt={image.alt}
      width={image.largeur}
      height={image.hauteur}
      loading={prioritaire ? 'eager' : 'lazy'}
      decoding="async"
      className={`object-cover ${className ?? ''}`}
    />
  );
}
