/**
 * Les vidéos de l'app, déclarées par l'outil `set_videos` dans `videos.json` (un nom absent ne compile pas). Le fichier
 * vient du site de la personne ou d'elle-même (« Gérer le contenu ») ; tant qu'il manque, `<Video>` montre la photo
 * d'attente.
 */
import videos from './videos.json';

export interface VideoDeLApp {
  /** Ce que la vidéo montre, dit aux lecteurs d'écran. */
  readonly alt: string;
  /** La photo montrée avant la lecture, ou à sa place tant que le fichier manque : un nom de `images.json`. */
  readonly affiche?: string;
  /** Le fichier, servi par vavi ; absent : pas encore déposé. */
  readonly source?: string;
  readonly type?: 'video/mp4' | 'video/webm';
}

export const VIDEOS = videos as unknown as { readonly [N in keyof typeof videos]: VideoDeLApp };
export type NomDeVideo = keyof typeof videos;
