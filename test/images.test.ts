/**
 * Les photos d'une app (demande d'Antoine du 25/11 : des sites aussi riches qu'en août, qui portaient de vraies photos) :
 * la photo posée est celle dont la banque dit voir le sujet, sinon sa plus pertinente, dite et montrée à Claude (28/11) ; un
 * nom posé est gardé, sauf à le remplacer ; l'image posée a ses tailles et ses crédits ; un texte illisible ne casse rien.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lireLesImages, poser, poserLesImages, type Banque, type ImageTrouvee } from '@/lib/images/la-banque';
import { reprendreLesImages, type ImageReprise } from '@/lib/images/la-reprise';
import { laPreparationDUnePhoto } from '@/lib/images/la-photo-preparee';
import { FICHIER_D_UNE_PHOTO, avecLaDescriptionFournie, avecLaPhotoFournie, leFichierDeLaPhoto, leFormatDUnePhoto, sansLesMetadonnees } from '@/lib/images/la-photo-fournie';

const une = (source: string, decrit: string): ImageTrouvee => ({ source: `https://images.unsplash.com/${source}`, largeur: 2400, hauteur: 1600, decrit,
  auteur: 'Ada', profil: 'https://unsplash.com/@ada', banque: 'Unsplash', lienBanque: 'https://unsplash.com/' });

function banque(trouvees: Record<string, ImageTrouvee[]>): Banque & { signalees: string[] } {
  const signalees: string[] = [];
  return { signalees, chercher: async (sujet, _n, ecartees) => (trouvees[sujet] ?? []).filter((t) => !ecartees.has(t.source)), signaler: async (i) => { signalees.push(i.source); } };
}

describe('les photos de l’app', () => {
  it('pose la photo qui montre le sujet, avec ses tailles et ses crédits, et la signale à la banque', async () => {
    const b = banque({ 'wooden bakery counter': [une('a', 'a city street at night'), une('b', 'bread on a wooden bakery counter')] });
    const r = await poserLesImages(undefined, [{ nom: 'comptoir', sujet: 'wooden bakery counter', alt: 'Le comptoir' }], b);
    const posees = lireLesImages(r.texte!);
    expect(posees.comptoir!.sources.map(([l]) => l)).toEqual([640, 1280, 1920]);
    expect(posees.comptoir!.sources[0]![1]).toMatch(/^https:\/\/images\.unsplash\.com\/b\?w=640/);
    expect(posees.comptoir).toMatchObject({ alt: 'Le comptoir', auteur: 'Ada', banque: 'Unsplash' });
    expect(b.signalees).toEqual(['https://images.unsplash.com/b']);
  });
  it('garde un nom déjà posé, dit qu’aucune photo n’existe, et ne réécrit rien sans changement', async () => {
    const avant = `${JSON.stringify({ comptoir: { alt: 'x', largeur: 1, hauteur: 1, sources: [[640, 'https://images.unsplash.com/z?w=640']], auteur: '', profil: '', banque: '', lienBanque: '' } })}\n`;
    const r = await poserLesImages(avant, [{ nom: 'comptoir', sujet: 'bread', alt: 'Pain' }, { nom: 'four', sujet: 'stone oven', alt: 'Four' }], banque({}));
    expect(r.texte).toBeNull();
    expect(r.dits[0]).toMatch(/already set, kept \(`replace: true`/);
    expect(r.dits[1]).toMatch(/no other photo for "stone oven"/);
    expect(r.posees).toEqual([]);
  });
  // INCIDENT 28/11 (corpus de quatre sites) : la description de la banque décidait seule. « walnut wood table » posait une
  // pomme de pin sur une table de café (un mot commun), et « bistro interior » refusait une salle juste dont la description
  // disait « brown wooden table and chairs ». Désormais la photo posée est rendue à Claude, qui la voit et la remplace.
  it('une photo dont la description ne nomme pas le sujet est posée, dite, et montrée à Claude', async () => {
    const r = await poserLesImages(undefined, [{ nom: 'salle', sujet: 'bistro interior', alt: 'La salle' }], banque({ 'bistro interior': [une('d', 'brown wooden table and chairs')] }));
    expect(lireLesImages(r.texte!).salle!.sources[0]![1]).toMatch(/unsplash\.com\/d\?/);
    expect(r.dits[0]).toMatch(/does not name the subject: look at it below/);
    expect(r.posees).toEqual([{ nom: 'salle', source: 'https://images.unsplash.com/d' }]);
  });
  it('`remplacer` écarte la photo posée et en pose une autre sous le même nom', async () => {
    const avant = `${JSON.stringify({ plateau: { alt: 'x', largeur: 1, hauteur: 1, sources: [[640, 'https://images.unsplash.com/pomme?w=640']], auteur: '', profil: '', banque: '', lienBanque: '' } })}\n`;
    const b = banque({ 'walnut table': [une('pomme', 'pine cone on table'), une('noyer', 'walnut table top')] });
    const r = await poserLesImages(avant, [{ nom: 'plateau', sujet: 'walnut table', alt: 'Le plateau', remplacer: true }], b);
    expect(lireLesImages(r.texte!).plateau!.sources[0]![1]).toMatch(/unsplash\.com\/noyer\?/);
    expect(r.dits[0]).toMatch(/^plateau: replaced/);
  });
  it('un images.json illisible se lit vide', () => {
    expect(lireLesImages('pas du json')).toEqual({});
    expect(lireLesImages('[1]')).toEqual({});
  });
});

describe('la photo fournie par la personne (« Gérer le contenu »)', () => {
  const lire = (n: string) => new Uint8Array(readFileSync(join(__dirname, 'images-fournies', n)));
  it('son format et ses dimensions se lisent à ses octets : JPEG, PNG, WebP (avec perte, sans perte, étendu)', () => {
    expect(leFormatDUnePhoto(lire('photo.jpg'))).toEqual({ type: 'image/jpeg', extension: 'jpg', largeur: 30, hauteur: 20 });
    expect(leFormatDUnePhoto(lire('photo.png'))).toEqual({ type: 'image/png', extension: 'png', largeur: 40, hauteur: 10 });
    expect(leFormatDUnePhoto(lire('photo-simple.webp'))).toMatchObject({ type: 'image/webp', largeur: 33, hauteur: 17 });
    expect(leFormatDUnePhoto(lire('photo-sans-perte.webp'))).toMatchObject({ largeur: 7, hauteur: 9 });
    expect(leFormatDUnePhoto(lire('photo-avec-exif.webp'))).toMatchObject({ largeur: 50, hauteur: 25 });
  });
  it('un SVG, un texte, une image tronquée ne sont pas des photos', () => {
    expect(leFormatDUnePhoto(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).toBeNull();
    expect(leFormatDUnePhoto(new TextEncoder().encode('bonjour'))).toBeNull();
    expect(leFormatDUnePhoto(lire('photo.jpg').subarray(0, 12))).toBeNull();
  });
  it('perd ses métadonnées (le lieu de la prise de vue), garde ses dimensions', () => {
    const contient = (o: Uint8Array, mot: string) => Buffer.from(o).includes(mot);
    for (const n of ['photo.jpg', 'photo.png', 'photo-avec-exif.webp']) {
      const avant = lire(n);
      const f = leFormatDUnePhoto(avant)!;
      const apres = sansLesMetadonnees(avant, f);
      expect(contient(avant, n.endsWith('png') ? 'GPS' : 'PhoneMaker'), n).toBe(true);
      expect(contient(apres, 'GPS') || contient(apres, 'PhoneMaker') || contient(apres, 'Exif'), n).toBe(false);
      expect(leFormatDUnePhoto(apres)).toEqual(f);
      expect(apres.length).toBeLessThan(avant.length);
    }
    const simple = lire('photo-simple.webp');
    expect(Buffer.from(sansLesMetadonnees(simple, leFormatDUnePhoto(simple)!)).equals(Buffer.from(simple))).toBe(true);
  });
  it('se montre à la place de la photo de la banque, qui reste pour y revenir ; son nom est son empreinte', () => {
    const posee = poser({ source: 'https://images.unsplash.com/p', largeur: 2000, hauteur: 1400, decrit: 'd', auteur: 'A', profil: '', banque: 'Unsplash', lienBanque: '' }, 'La salle');
    const avant = JSON.stringify({ salle: posee });
    const fournie = { source: 'https://vavi.test/photos/p/x.jpg', largeur: 30, hauteur: 20, alt: '' };
    const r = avecLaPhotoFournie(avant, 'salle', fournie);
    if (!r.ok) throw new Error(r.detail);
    expect(lireLesImages(r.texte).salle).toEqual({ ...posee, fournie: { ...fournie, alt: 'La salle' } });
    const retour = avecLaPhotoFournie(r.texte, 'salle', null);
    expect(retour.ok && lireLesImages(retour.texte).salle).toEqual(posee);
    expect(avecLaPhotoFournie(avant, 'absente', fournie)).toMatchObject({ ok: false });
    const o = lire('photo.jpg');
    expect(leFichierDeLaPhoto(o, leFormatDUnePhoto(o)!)).toMatch(FICHIER_D_UNE_PHOTO);
  });
  it('la description d’une photo envoyée se change après l’envoi ; une photo de la banque garde celle de Claude', () => {
    const posee = poser({ source: 'https://images.unsplash.com/p', largeur: 2000, hauteur: 1400, decrit: 'd', auteur: 'A', profil: '', banque: 'Unsplash', lienBanque: '' }, 'La salle');
    const fournie = { source: 'https://vavi.test/photos/p/x.jpg', largeur: 30, hauteur: 20, alt: 'La salle' };
    const avec = JSON.stringify({ salle: { ...posee, fournie } });
    const r = avecLaDescriptionFournie(avec, 'salle', '  Un adulte à vélo  ');
    expect(r.ok && lireLesImages(r.texte).salle).toEqual({ ...posee, fournie: { ...fournie, alt: 'Un adulte à vélo' } });
    expect(avecLaDescriptionFournie(avec, 'salle', '  ')).toMatchObject({ ok: false });
    expect(avecLaDescriptionFournie(JSON.stringify({ salle: posee }), 'salle', 'x')).toMatchObject({ ok: false });
    expect(avecLaDescriptionFournie(avec, 'absente', 'x')).toMatchObject({ ok: false });
  });
});

/** Un PNG de `l`×`h` dont un bloc tEXt porte un lieu : l'en-tête suffit à le reconnaître. */
function unPng(l: number, h: number): Uint8Array {
  const bloc = (nom: string, corps: number[]) => { const n = corps.length; return [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255, ...[...nom].map((x) => x.charCodeAt(0)), ...corps, 0, 0, 0, 0]; };
  const u32 = (v: number) => [(v >>> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255];
  return Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...bloc('IHDR', [...u32(l), ...u32(h), 8, 2, 0, 0, 0]),
    ...bloc('tEXt', [...'GPS 48.85,2.35'].map((x) => x.charCodeAt(0))), ...bloc('IEND', [])]);
}

describe('la reprise des images d’un site (Antoine, 26/11 : sous la déclaration de la personne)', () => {
  const droits = { declaration: '« ce sont mes photos »', le: '2026-11-26T10:00:00.000Z' };
  const deps = (octets: Record<string, Uint8Array | string>) => {
    const gardees: string[] = [];
    return { gardees, d: { projet: 'p1', adresse: 'https://vavi.test', garder: async (cle: string) => { gardees.push(cle); },
      lire: async (url: string) => { const o = octets[url]; return typeof o === 'string' || o === undefined ? (o ?? 'the site answered 404') : { octets: o, coupe: false }; } } };
  };
  it('pose l’image reconnue, sans ses métadonnées, servie par vavi, avec la déclaration, la date et l’adresse d’origine', async () => {
    const { d, gardees } = deps({ 'https://site.fr/a.png': unPng(1200, 800) });
    const r = await reprendreLesImages(undefined, [{ nom: 'atelier', url: 'https://site.fr/a.png', alt: 'L’atelier', credit: 'Clara' }], droits, d);
    expect(r.dits).toEqual(['atelier: set (1200×800 px, metadata removed).']);
    const i = lireLesImages(r.texte!).atelier as ImageReprise;
    expect(i.sources[0]![1]).toMatch(/^https:\/\/vavi\.test\/photos\/p1\/[0-9a-f]{32}\.png$/);
    expect(i.reprise).toEqual({ depuis: 'https://site.fr/a.png', droits: '« ce sont mes photos »', le: droits.le });
    expect([i.auteur, i.banque, i.lienBanque]).toEqual(['Clara', 'site.fr', 'https://site.fr']);
    expect(gardees).toEqual([`photos/p1/${i.sources[0]![1].split('/').pop()}`]);
  });
  it('dit chaque refus avec sa raison et ne pose rien : une page HTML, une icône, une porte fermée', async () => {
    const { d, gardees } = deps({ 'https://site.fr/page': new TextEncoder().encode('<html></html>'), 'https://site.fr/i.png': unPng(64, 64), 'https://x.fr/y.png': 'refused by vavi\'s gate: interne' });
    const r = await reprendreLesImages('{}', [{ nom: 'a', url: 'https://site.fr/page', alt: 'aaa' }, { nom: 'b', url: 'https://site.fr/i.png', alt: 'bbb' }, { nom: 'c', url: 'https://x.fr/y.png', alt: 'ccc' }], droits, d);
    expect(r.texte).toBeNull();
    expect(gardees).toEqual([]);
    expect(r.dits[0]).toMatch(/not a JPEG, PNG or WebP/);
    expect(r.dits[1]).toMatch(/icon or a thumbnail/);
    expect(r.dits[2]).toMatch(/gate/);
  });
});

describe('04/12 — les vidéos d’une app', () => {
  it('se reconnaissent à leurs octets : MP4 et WebM, jamais un .mov ni autre chose', async () => {
    const { leFormatDUneVideo, estUnMov } = await import('@/lib/images/la-video');
    const tete = (marque: string) => Uint8Array.from([0, 0, 0, 24, ...[...`ftyp${marque}`].map((x) => x.charCodeAt(0)), 0, 0, 0, 0, 1, 2, 3, 4]);
    expect(leFormatDUneVideo(tete('isom'))).toEqual({ type: 'video/mp4', extension: 'mp4' });
    expect(leFormatDUneVideo(Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3, 1, 2]))).toEqual({ type: 'video/webm', extension: 'webm' });
    expect(leFormatDUneVideo(tete('qt  '))).toBeNull();
    expect(estUnMov(tete('qt  '))).toBe(true);
    expect(leFormatDUneVideo(Uint8Array.from([0xff, 0xd8, 0xff, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBeNull();
  });
  it('se servent par morceaux bornés', async () => {
    const { leMorceauDemande, MORCEAU_MAX } = await import('@/lib/images/la-video');
    expect(leMorceauDemande('bytes=0-1', 100)).toEqual({ debut: 0, fin: 1 });
    expect(leMorceauDemande('bytes=0-', 10 * MORCEAU_MAX)).toEqual({ debut: 0, fin: MORCEAU_MAX - 1 });
    expect(leMorceauDemande('bytes=-10', 100)).toEqual({ debut: 90, fin: 99 });
    expect(leMorceauDemande('bytes=200-', 100)).toBe('hors');
    expect(leMorceauDemande(null, 100)).toBeNull();
  });
  it('se déclarent sans fichier, gardent le leur quand on les redéclare, et le perdent seulement quand on le retire', async () => {
    const { avecLesVideosDeclarees, avecLeFichierDeLaVideo, lireLesVideos } = await import('@/lib/images/la-video');
    const a = avecLesVideosDeclarees(undefined, [{ nom: 'ouverture', alt: 'Le vélo', affiche: 'velo' }], new Set(['velo']));
    expect(lireLesVideos(a.texte)).toEqual({ ouverture: { alt: 'Le vélo', affiche: 'velo' } });
    const b = avecLeFichierDeLaVideo(a.texte, 'ouverture', { source: 'https://vavi.test/videos/p/x.mp4', type: 'video/mp4' });
    const c = avecLesVideosDeclarees(b.ok ? b.texte : '', [{ nom: 'ouverture', alt: 'Le vélo plié', affiche: 'inconnue' }], new Set(['velo']));
    expect(lireLesVideos(c.texte).ouverture).toEqual({ alt: 'Le vélo plié', source: 'https://vavi.test/videos/p/x.mp4', type: 'video/mp4' });
    expect(c.dits[0]).toMatch(/poster « inconnue » is not a photo/);
    const d = avecLeFichierDeLaVideo(c.texte, 'ouverture', null);
    expect(d.ok && lireLesVideos(d.texte).ouverture).toEqual({ alt: 'Le vélo plié' });
    expect(avecLeFichierDeLaVideo(c.texte, 'autre', null).ok).toBe(false);
  });
});

describe('07/12 — la photo préparée dans le navigateur avant l’envoi (réparer plutôt que refuser)', () => {
  it('une photo JPEG, PNG ou WebP sous 8 Mo part telle quelle', () => {
    expect(laPreparationDUnePhoto({ type: 'image/jpeg', taille: 170 * 1024, largeur: 1600, hauteur: 1067 })).toEqual({ preparer: false });
    expect(laPreparationDUnePhoto({ type: 'image/webp', taille: 8 * 1024 * 1024, largeur: 6000, hauteur: 4000 })).toEqual({ preparer: false });
  });
  it('une photo trop lourde est redessinée à 2560 px au plus, en JPEG', () => {
    expect(laPreparationDUnePhoto({ type: 'image/jpeg', taille: 12 * 1024 * 1024, largeur: 6000, hauteur: 4000 }))
      .toEqual({ preparer: true, largeur: 2560, hauteur: 1707, type: 'image/jpeg', pourquoi: 'poids' });
  });
  it('un format que vavi ne garde pas (HEIC, AVIF, GIF, type inconnu) est converti, la transparence gardée en WebP', () => {
    expect(laPreparationDUnePhoto({ type: 'image/heic', taille: 2e6, largeur: 3024, hauteur: 4032 })).toMatchObject({ preparer: true, type: 'image/jpeg', largeur: 1920, hauteur: 2560, pourquoi: 'format' });
    expect(laPreparationDUnePhoto({ type: '', taille: 2e6, largeur: 800, hauteur: 600 })).toMatchObject({ preparer: true, type: 'image/jpeg', largeur: 800, hauteur: 600 });
    expect(laPreparationDUnePhoto({ type: 'image/gif', taille: 1e5, largeur: 400, hauteur: 300 })).toMatchObject({ preparer: true, type: 'image/webp' });
  });
});
