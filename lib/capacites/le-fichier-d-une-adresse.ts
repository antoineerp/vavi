/**
 * LE FICHIER D'UNE ADRESSE — ce que vavi reconnaît d'un fichier lu sur le web avant de le ranger dans le champ `fichier`
 * ou `image` d'une ligne (`attach_files` du serveur MCP, 09/12). PUR.
 *
 * Neuf le 09/12 (INCIDENT OneBotBike : Claude disait « vavi ne me laisse pas déposer de fichier moi-même » ; Antoine :
 * « vavi ne doit pas empêcher de déposer des fichiers »). Le genre se lit dans les octets, jamais dans l'adresse ni dans
 * ce que le site annonce : une page web rendue à la place du fichier n'est jamais rangée comme un PDF.
 */

export interface GenreDuFichier { readonly type: string; readonly extension: string; readonly image: boolean }

const commence = (o: Uint8Array, ...octets: number[]): boolean => octets.every((x, i) => o[i] === x);
const texte = (o: Uint8Array, debut: number, fin: number): string => String.fromCharCode(...o.subarray(debut, fin));

/**
 * Le genre d'un fichier d'après ses premiers octets ; `'page_web'` : une page HTML (le site a rendu sa page, pas le
 * fichier) ; `null` : vide.
 */
export function leGenreDuFichier(o: Uint8Array): GenreDuFichier | 'page_web' | null {
  if (o.byteLength === 0) return null;
  if (texte(o, 0, 5) === '%PDF-') return { type: 'application/pdf', extension: 'pdf', image: false };
  if (commence(o, 0xff, 0xd8, 0xff)) return { type: 'image/jpeg', extension: 'jpg', image: true };
  if (commence(o, 0x89, 0x50, 0x4e, 0x47)) return { type: 'image/png', extension: 'png', image: true };
  if (texte(o, 0, 4) === 'RIFF' && texte(o, 8, 12) === 'WEBP') return { type: 'image/webp', extension: 'webp', image: true };
  if (commence(o, 0x50, 0x4b, 0x03, 0x04)) return { type: 'application/zip', extension: 'zip', image: false };
  const debut = new TextDecoder('utf-8', { fatal: false }).decode(o.subarray(0, 512)).replace(/^﻿/, '').trimStart().toLowerCase();
  if (debut.startsWith('<!doctype html') || debut.startsWith('<html') || /^<head|^<body/.test(debut)) return 'page_web';
  return { type: 'application/octet-stream', extension: '', image: false };
}

/** Les suites bureautiques sont des zip : l'extension de l'adresse dit lequel (docx, xlsx, pptx, odt…), le type suit. */
const BUREAUTIQUE: Readonly<Record<string, string>> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet', epub: 'application/epub+zip',
};

/**
 * Le nom sous lequel le fichier est rangé (le visiteur le télécharge sous ce nom) : celui que Claude donne, sinon le dernier
 * segment de l'adresse ; son extension est celle du genre lu. Et le type, précisé pour un zip bureautique. PUR.
 */
export function leNomEtLeType(url: string, genre: GenreDuFichier, nomDonne?: string): { readonly nom: string; readonly type: string } {
  let segment = '';
  try { segment = decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).pop() ?? ''); } catch { /* adresse déjà relue par l'outil */ }
  const brut = (nomDonne?.trim() || segment || 'fichier').replace(/[\\/\0-\x1f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200) || 'fichier';
  const ext = /\.([a-z0-9]{2,5})$/i.exec(brut)?.[1]?.toLowerCase() ?? '';
  if (genre.extension === 'zip' && BUREAUTIQUE[ext]) return { nom: brut, type: BUREAUTIQUE[ext]! };
  if (!genre.extension) return { nom: brut, type: genre.type };
  const memeGenre = ext === genre.extension || (genre.extension === 'jpg' && ext === 'jpeg');
  return { nom: memeGenre ? brut : `${brut.replace(/\.[a-z0-9]{2,5}$/i, '')}.${genre.extension}`, type: genre.type };
}

/** Les lignes dont chaque champ nommé vaut exactement la valeur donnée (espaces repliés, casse ignorée). PUR. */
export function lesLignesDesignees(lignes: readonly Readonly<Record<string, unknown>>[], egal: Readonly<Record<string, string>>): string[] {
  const plier = (v: unknown): string => String(v ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  const criteres = Object.entries(egal);
  if (criteres.length === 0) return [];
  return lignes.filter((l) => criteres.every(([k, v]) => plier(l[k]) === plier(v))).map((l) => String(l.id ?? '')).filter(Boolean);
}
