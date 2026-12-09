/**
 * INCIDENT 09/12 (Antoine, OneBot) : une vidéo choisie à la place de la photo du haut de l'accueil, dans « Gérer le contenu »,
 * recevait « Votre navigateur n'arrive pas à ouvrir cette photo (une photo HEIC d'iPhone, par exemple) », et le serveur
 * l'aurait refusée (« la photo doit être un JPEG, un PNG ou un WebP »). Désormais : le fichier choisi est nommé pour ce
 * qu'il est ; une vidéo MP4 ou WebM se met à la place d'une photo, sans le lieu du tournage, la photo de la banque gardée ;
 * le projet monte au gabarit du jour dans la même version, pour que `<Photo>` sache la lire.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { laNatureDuFichierChoisi } from '@/lib/images/la-photo-preparee';
import { avecLaPhotoFournie } from '@/lib/images/la-photo-fournie';
import { sansLeLieu, leFormatDUneVideo } from '@/lib/images/la-video';
import { changerLaPhotoFournie } from '@/lib/contenus/le-contenu';
import { lireLesImages, poser } from '@/lib/images/la-banque';
import { CHEMIN_DU_GABARIT, laVersionFixee, leFichierDuGabarit } from '@/lib/projets/le-gabarit-du-projet';
import { desProjetsEnMemoire } from '../aides/des-projets-en-memoire';
import { NOTES } from '../donnees/une-app';

const Mo = 1024 * 1024;

describe('le fichier choisi est nommé pour ce qu’il est', () => {
  it('une vidéo MP4 ou WebM passe là où une vidéo est permise ; un .mov, une vidéo trop lourde, un PDF sont dits', () => {
    expect(laNatureDuFichierChoisi({ type: 'video/mp4', nom: 'hero.mp4', taille: 20 * Mo }, true)).toEqual({ nature: 'video' });
    expect(laNatureDuFichierChoisi({ type: '', nom: 'hero.webm', taille: Mo }, true)).toEqual({ nature: 'video' });
    expect(laNatureDuFichierChoisi({ type: 'video/quicktime', nom: 'IMG_1.MOV', taille: Mo }, true)).toEqual({ nature: 'refus', pourquoi: 'mov' });
    expect(laNatureDuFichierChoisi({ type: 'video/mp4', nom: 'long.mp4', taille: 61 * Mo }, true)).toEqual({ nature: 'refus', pourquoi: 'video_trop_lourde' });
    expect(laNatureDuFichierChoisi({ type: 'video/mp4', nom: 'hero.mp4', taille: Mo }, false)).toEqual({ nature: 'refus', pourquoi: 'video_ici' });
    expect(laNatureDuFichierChoisi({ type: 'application/pdf', nom: 'devis.pdf', taille: Mo }, true)).toEqual({ nature: 'refus', pourquoi: 'ni_photo_ni_video' });
  });
  it('seule une photo HEIC reçoit le conseil sur le HEIC', () => {
    expect(laNatureDuFichierChoisi({ type: 'image/heic', nom: 'IMG.HEIC', taille: Mo }, true)).toEqual({ nature: 'photo', heic: true });
    expect(laNatureDuFichierChoisi({ type: 'image/jpeg', nom: 'a.jpg', taille: Mo }, true)).toEqual({ nature: 'photo' });
  });
});

/** Un MP4 minimal : `ftyp`, puis `moov` qui porte un lieu `©xyz` et une position ISO 6709 (comme un iPhone), puis `mdat`. */
function unMp4AvecUnLieu(): Uint8Array {
  const boite = (type: string, corps: Uint8Array) => { const b = new Uint8Array(8 + corps.length); new DataView(b.buffer).setUint32(0, b.length); b.set(Buffer.from(type, 'latin1'), 4); b.set(corps, 8); return b; };
  const cat = (...l: Uint8Array[]) => { const r = new Uint8Array(l.reduce((t, x) => t + x.length, 0)); let k = 0; for (const x of l) { r.set(x, k); k += x.length; } return r; };
  const xyz = boite('\xa9xyz', Buffer.from('\x00\x12\x15\xc7+45.7640+004.8357/', 'latin1'));
  const cle = boite('data', Buffer.from('\x00\x00\x00\x01\x00\x00\x00\x00+45.7640+004.8357+250.000/', 'latin1'));
  return cat(boite('ftyp', Buffer.from('isom\x00\x00\x02\x00isomiso2mp41', 'latin1')), boite('moov', cat(boite('udta', xyz), boite('meta', cle))), boite('mdat', Buffer.from('les images et le son', 'latin1')));
}

describe('une vidéo à la place d’une photo', () => {
  it('perd le lieu du tournage, à longueur égale ; le reste du fichier ne bouge pas', () => {
    const o = unMp4AvecUnLieu();
    const r = sansLeLieu(o);
    const t = Buffer.from(r).toString('latin1');
    expect(r.length).toBe(o.length);
    expect(t).not.toContain('45.7640');
    expect(t).not.toContain('\xa9xyz');
    expect(t).toContain('free');
    expect(t.endsWith('les images et le son')).toBe(true);
    expect(leFormatDUneVideo(r)).toEqual({ type: 'video/mp4', extension: 'mp4' });
    expect(Buffer.from(o).toString('latin1')).toContain('45.7640');
  });
  it('se pose à la place de la photo, aux proportions de celle-ci ; la photo de la banque reste pour y revenir', () => {
    const posee = poser({ source: 'https://images.unsplash.com/p', largeur: 2000, hauteur: 1400, decrit: 'd', auteur: 'A', profil: '', banque: 'Unsplash', lienBanque: '' }, 'Le vélo');
    const r = avecLaPhotoFournie(JSON.stringify({ hero: posee }), 'hero', { source: 'https://vavi.test/videos/p/a.mp4', largeur: 0, hauteur: 0, alt: '', video: 'video/mp4' });
    if (!r.ok) throw new Error(r.detail);
    expect(lireLesImages(r.texte).hero).toEqual({ ...posee, fournie: { source: 'https://vavi.test/videos/p/a.mp4', largeur: posee.largeur, hauteur: posee.hauteur, alt: 'Le vélo', video: 'video/mp4' } });
  });
  it('le projet fixé sur un gabarit plus ancien y monte dans la même version ; une photo ne le fait pas monter', async () => {
    const projets = desProjetsEnMemoire();
    const MOI = 'aaaaaaaa-0000-4000-8000-00000000000a';
    const p = await projets.creer(MOI, 'Vélo', JSON.stringify(NOTES));
    const id = p.lu ? p.valeur.id : '';
    const fichiers = projets.etats.get(id)!.fichiers;
    const posee = poser({ source: 'https://images.unsplash.com/p', largeur: 2000, hauteur: 1400, decrit: 'd', auteur: 'A', profil: '', banque: 'Unsplash', lienBanque: '' }, 'Le vélo');
    fichiers.set('src/images.json', JSON.stringify({ hero: posee }));
    fichiers.set(CHEMIN_DU_GABARIT, leFichierDuGabarit('a'.repeat(32)));
    const d = { compte: MOI, projets, construire: async () => ({ vert: true as const }) };
    const photo = await changerLaPhotoFournie(d, id, 'hero', { source: 'https://vavi.test/photos/p/a.jpg', largeur: 30, hauteur: 20, alt: '' }, 'b'.repeat(32));
    expect(photo).toMatchObject({ change: true, apercu: 'a_jour' });
    expect(laVersionFixee(fichiers)).toBe('a'.repeat(32));
    const video = await changerLaPhotoFournie(d, id, 'hero', { source: 'https://vavi.test/videos/p/a.mp4', largeur: 0, hauteur: 0, alt: '', video: 'video/mp4' }, 'b'.repeat(32));
    expect(video).toMatchObject({ change: true, apercu: 'a_jour', version: (photo as { version: number }).version + 1 });
    expect(laVersionFixee(fichiers)).toBe('b'.repeat(32));
    expect(lireLesImages(fichiers.get('src/images.json')).hero?.fournie?.video).toBe('video/mp4');
  });
  it('`<Photo>` du gabarit lit une vidéo mise à sa place, sans le son, en boucle, la photo de la banque en attente', () => {
    const photo = readFileSync(join(__dirname, '../../squelette/gabarit/src/briques/Photo.tsx'), 'utf8');
    expect(photo).toMatch(/f\?\.video/);
    expect(photo).toMatch(/<video[\s\S]*data-image=\{nom\}[\s\S]*poster=\{attente\}[\s\S]*loop[\s\S]*e\.muted = true/);
  });
});
