/**
 * Une vidéo de l'app (`nom` : déclarée par `set_videos`). `ouverture` : la vidéo du haut de la page, qui se lit seule, sans
 * le son, en boucle, sans commandes (immobile sur sa photo d'attente pour qui a demandé moins de mouvement) ; sinon le
 * visiteur la lance, commandes du navigateur. Tant que son fichier n'est pas déposé, sa photo d'attente se montre à sa
 * place. `data-video` la désigne à l'aperçu de la console.
 */
import { IMAGES, type ImageDeLApp } from '../images';
import { VIDEOS, type NomDeVideo, type VideoDeLApp } from '../videos';
import { Photo } from './Photo';
import type { NomDImage } from '../images';

const laPhoto = (nom: string | undefined): ImageDeLApp | undefined =>
  nom ? (IMAGES as Readonly<Record<string, ImageDeLApp>>)[nom] : undefined;

/** L'adresse de la photo d'attente : celle fournie par le propriétaire (jamais une vidéo mise à sa place), sinon la plus grande de la banque. */
const lAffiche = (i: ImageDeLApp | undefined): string | undefined => (i?.fournie && !i.fournie.video ? i.fournie.source : undefined) ?? i?.sources[i.sources.length - 1]?.[1];

export function Video({ nom, ouverture = false, className }: {
  readonly nom: NomDeVideo;
  readonly ouverture?: boolean;
  readonly className?: string;
}) {
  const v = (VIDEOS as Readonly<Record<string, VideoDeLApp>>)[nom] as VideoDeLApp;
  const affiche = laPhoto(v.affiche);
  const moinsDeMouvement = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!v.source) {
    return affiche
      ? <div data-video={nom} className={className}><Photo nom={v.affiche as NomDImage} prioritaire={ouverture} className="h-full w-full" /></div>
      : <div data-video={nom} role="img" aria-label={v.alt} className={className} style={{ background: 'var(--surface)' }} />;
  }
  return (
    <video
      data-video={nom}
      aria-label={v.alt}
      poster={lAffiche(affiche)}
      className={`object-cover ${className ?? ''}`}
      playsInline
      // `muted` posé en attribut : sans lui, un téléphone refuse la lecture seule (React ne l'écrit pas dans le HTML).
      ref={(e) => { if (e && ouverture) { e.muted = true; e.setAttribute('muted', ''); } }}
      {...(ouverture ? { autoPlay: !moinsDeMouvement, loop: true, preload: 'auto' } : { controls: true, preload: 'metadata' })}
    >
      <source src={v.source} type={v.type} />
    </video>
  );
}
