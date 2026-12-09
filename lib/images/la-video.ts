/**
 * LES VIDÉOS D'UNE APP (Antoine, 04/12 : « il faut que vavi prenne en charge les vidéos », la vidéo d'ouverture de OneBot
 * manquait). Claude déclare chaque vidéo par l'outil `set_videos` (son nom, ce qu'elle montre, la photo d'attente) ; le
 * fichier vient du site de la personne (sous SA déclaration de droits, comme `import_images`) ou d'elle-même dans « Gérer le
 * contenu ». Reconnu à ses octets (MP4 lisible partout, WebM), gardé au magasin sous son empreinte, servi par
 * `/videos/<projet>/<fichier>` (lecture par morceaux : un navigateur ne lit une vidéo qu'ainsi). PUR.
 *
 * Ce qu'il remplace : rien ; une vidéo ne pouvait ni être reprise ni déposée, et `<Video>` n'existait pas : la demande
 * restait sans vidéo.
 */
import { createHash } from 'node:crypto';

export const CHEMIN_DES_VIDEOS = 'src/videos.json';
import { TAILLE_MAX_D_UNE_VIDEO } from './la-photo-preparee';

export { TAILLE_MAX_D_UNE_VIDEO };
export const VIDEOS_MAX = 12;
export type FormatDUneVideo = { readonly type: 'video/mp4' | 'video/webm'; readonly extension: 'mp4' | 'webm' };

/** Une vidéo de l'app : ce qu'elle montre, la photo montrée tant qu'elle n'est pas là (ou pendant son chargement), son fichier. */
export interface VideoPosee {
  readonly alt: string;
  readonly affiche?: string;
  readonly source?: string;
  readonly type?: FormatDUneVideo['type'];
  /** Reprise d'un site de la personne : l'adresse d'origine, ses mots sur ses droits, la date. */
  readonly reprise?: { readonly depuis: string; readonly droits: string; readonly le: string };
}

const texte = (o: Uint8Array, i: number, n: number) => String.fromCharCode(...o.subarray(i, i + n));

/**
 * Le format d'une vidéo, lu à ses octets ; `null` : ni MP4 ni WebM. Un `.mov` d'iPhone (marque `qt  `) est refusé : seul
 * Safari le lit ; le même fichier exporté en MP4 passe partout.
 */
export function leFormatDUneVideo(o: Uint8Array): FormatDUneVideo | null {
  if (o.length > 12 && texte(o, 4, 4) === 'ftyp' && texte(o, 8, 4) !== 'qt  ') return { type: 'video/mp4', extension: 'mp4' };
  if (o.length > 4 && o[0] === 0x1a && o[1] === 0x45 && o[2] === 0xdf && o[3] === 0xa3) return { type: 'video/webm', extension: 'webm' };
  return null;
}

/** Un `.mov` (QuickTime) : dit à part, pour que la personne sache quoi faire. */
export const estUnMov = (o: Uint8Array): boolean => o.length > 12 && texte(o, 4, 4) === 'ftyp' && texte(o, 8, 4) === 'qt  ';

export const FICHIER_D_UNE_VIDEO = /^[0-9a-f]{32}\.(mp4|webm)$/;
export const TYPES_DES_VIDEOS: Readonly<Record<string, FormatDUneVideo['type']>> = { mp4: 'video/mp4', webm: 'video/webm' };
export const leFichierDeLaVideo = (o: Uint8Array, f: FormatDUneVideo): string => `${createHash('sha256').update(o).digest('hex').slice(0, 32)}.${f.extension}`;
export const laCleDeLaVideo = (projet: string, fichier: string): string => `videos/${projet}/${fichier}`;

export function lireLesVideos(t: string | undefined): Record<string, VideoPosee> {
  try { const o = JSON.parse(t ?? '{}') as unknown; return o && typeof o === 'object' && !Array.isArray(o) ? o as Record<string, VideoPosee> : {}; } catch { return {}; }
}

type Resultat = { readonly ok: true; readonly texte: string } | { readonly ok: false; readonly detail: string };
const enTexte = (v: Record<string, VideoPosee>): string => `${JSON.stringify(v, null, 2)}\n`;

/** Ce que Claude déclare d'une vidéo : son nom, ce qu'elle montre, la photo d'attente (un nom de `src/images.json`). */
export interface VideoDeclaree { readonly nom: string; readonly alt: string; readonly affiche?: string }

/**
 * `src/videos.json` avec ces vidéos déclarées : une nouvelle entre sans fichier (la personne le dépose dans « Gérer le
 * contenu », ou `set_videos` le reprend) ; une déjà posée garde son fichier, sa description et sa photo d'attente changent.
 * Une photo d'attente qui n'est pas dans `src/images.json` est retirée et dite (réparée, jamais refusée).
 */
export function avecLesVideosDeclarees(avant: string | undefined, declarees: readonly VideoDeclaree[], images: ReadonlySet<string>): { readonly texte: string; readonly dits: readonly string[] } {
  const posees = lireLesVideos(avant);
  const dits: string[] = [];
  for (const d of declarees) {
    const { affiche: _a, ...garde } = posees[d.nom] ?? {};
    const affiche = d.affiche && images.has(d.affiche) ? d.affiche : undefined;
    if (d.affiche && !affiche) dits.push(`${d.nom}: poster « ${d.affiche} » is not a photo of the app (set it first with search_images or import_images); none kept.`);
    posees[d.nom] = { ...garde, alt: d.alt.trim().slice(0, 300), ...(affiche ? { affiche } : {}) };
  }
  return { texte: enTexte(posees), dits };
}

/** `src/videos.json` où la vidéo `nom`, déjà déclarée, montre ce fichier ; `null` : son fichier est retiré (la photo d'attente reste). */
export function avecLeFichierDeLaVideo(avant: string | undefined, nom: string, fichier: { readonly source: string; readonly type: FormatDUneVideo['type']; readonly reprise?: VideoPosee['reprise'] } | null): Resultat {
  const posees = lireLesVideos(avant);
  const v = posees[nom];
  if (!v) return { ok: false, detail: `la vidéo ${nom} n’est pas dans l’app` };
  const { source: _s, type: _t, reprise: _r, ...sans } = v;
  return { ok: true, texte: enTexte({ ...posees, [nom]: fichier ? { ...sans, source: fichier.source, type: fichier.type, ...(fichier.reprise ? { reprise: fichier.reprise } : {}) } : sans }) };
}

/** Un morceau servi fait 4 Mo au plus : le navigateur demande la suite (une demande « bytes=0- » ne charge pas tout le film). */
export const MORCEAU_MAX = 4 * 1024 * 1024;

/** Le morceau demandé par un navigateur (`Range: bytes=a-b`), borné à la taille et à `MORCEAU_MAX` ; `null` : pas de morceau lisible, tout est servi. */
export function leMorceauDemande(range: string | null, taille: number): { readonly debut: number; readonly fin: number } | 'hors' | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec(range?.trim() ?? '');
  if (!m || (m[1] === '' && m[2] === '')) return null;
  let debut: number, fin: number;
  if (m[1] === '') { debut = Math.max(0, taille - Number(m[2])); fin = taille - 1; } else { debut = Number(m[1]); fin = m[2] === '' ? taille - 1 : Math.min(Number(m[2]), taille - 1); }
  return debut > fin || debut >= taille ? 'hors' : { debut, fin: Math.min(fin, debut + MORCEAU_MAX - 1) };
}

const u32 = (o: Uint8Array, i: number) => ((o[i]! << 24) >>> 0) + (o[i + 1]! << 16) + (o[i + 2]! << 8) + o[i + 3]!;
/** Une position ISO 6709 (`+48.8566+002.3522+035.000/`), comme un iPhone l'écrit dans les métadonnées d'une vidéo. */
const ISO_6709 = /[+-]\d{1,3}\.\d+[+-]\d{1,3}\.\d+(?:[+-]\d+(?:\.\d+)?)?(?:CRS[A-Za-z0-9_]*)?\//g;

/**
 * La vidéo sans le lieu où elle a été tournée (Antoine, 09/12 : la même promesse que pour une photo, qu'un site sert à
 * tout le monde). Dans l'en-tête du film (`moov`), la boîte `©xyz` devient une boîte `free` vidée, et une position ISO 6709
 * (métadonnées d'un iPhone) est effacée, à longueur égale : rien ne bouge dans le fichier, l'image et le son restent octet
 * pour octet. Un WebM est rendu tel quel (sa caméra n'y écrit pas de lieu). PUR : une copie est rendue.
 */
export function sansLeLieu(o: Uint8Array): Uint8Array {
  const r = new Uint8Array(o);
  let i = 0;
  while (i + 8 <= r.length) {
    let taille = u32(r, i);
    const type = texte(r, i + 4, 4);
    if (taille === 1 && i + 16 <= r.length) taille = u32(r, i + 8) * 2 ** 32 + u32(r, i + 12);
    else if (taille === 0) taille = r.length - i;
    if (taille < 8) break;
    if (type === 'moov') {
      const fin = Math.min(r.length, i + taille);
      for (let k = i + 8; k + 4 <= fin; k++) {
        if (r[k] !== 0xa9 || r[k + 1] !== 0x78 || r[k + 2] !== 0x79 || r[k + 3] !== 0x7a) continue; // ©xyz
        const t = u32(r, k - 4);
        if (t < 8 || k - 4 + t > fin) continue;
        r.set([0x66, 0x72, 0x65, 0x65], k); // free
        r.fill(0, k + 4, k - 4 + t);
      }
      const lu = Buffer.from(r.buffer, r.byteOffset + i, fin - i).toString('latin1');
      for (const m of lu.matchAll(ISO_6709)) r.fill(0x30, i + m.index!, i + m.index! + m[0].length - 1);
    }
    i += taille;
  }
  return r;
}
