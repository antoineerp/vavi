'use server';
/**
 * Les gestes de « Gérer le contenu » : l'apparence et le référencement, changés par la personne (`lib/contenus/le-contenu.ts`),
 * puis l'aperçu rebâti sans modèle, comme pour un texte réécrit. Le résultat revient à la page par son adresse.
 */
import { redirect } from 'next/navigation';
import { laConsole, laConsoleDuContenu, laConsoleDuProjet } from '@/app/_partage/la-console';
import { construireLApercu as batir, estUnRefus } from '@/lib/mcp/les-gestes';
import { leContexteReel } from '@/lib/mcp/le-contexte-reel';
import { changerDeDirection, changerLApparence, changerLeLogo, changerLeReferencement, changerLeSite, changerUneImage, CHEMIN_DU_REFERENCEMENT, lApparenceDuFormulaire, leReferencementStocke, lesRedirectionsTapees, type Apparence, type Changement } from '@/lib/contenus/le-contenu';
import { CHEMIN_DES_IMAGES, lireLesImages } from '@/lib/images/la-banque';
import { banqueDeLaPlateforme } from '@/lib/images/la-banque';
import { TAILLE_MAX_D_UNE_PHOTO, laCleDeLaPhoto, leFichierDeLaPhoto, leFormatDUnePhoto, sansLesMetadonnees } from '@/lib/images/la-photo-fournie';
import { changerLaDescriptionFournie, changerLaPhotoFournie, changerLeFichierDeLaVideo, changerLeReglageDeSection, changerLesTraductions } from '@/lib/contenus/le-contenu';
import { leReglageRelu } from '@/lib/contenus/les-sections';
import { changerLesArticles } from '@/lib/contenus/le-contenu';
import { avecLArticle, lArticleDuFormulaire, sansLArticle, type ArticleSaisi } from '@/lib/contenus/les-articles';
import { leManifesteStocke } from '@/lib/projets/l-arbre-d-un-projet';
import { TAILLE_MAX_D_UNE_VIDEO, estUnMov, laCleDeLaVideo, leFichierDeLaVideo, leFormatDUneVideo, sansLeLieu } from '@/lib/images/la-video';
import { garderLeGabaritCourant } from '@/lib/projets/le-gabarit-du-projet';
import { magasinS3 } from '@/lib/publication/le-magasin';
import { adresseDeLaPlateforme } from '@/lib/mcp/l-adresse';
import { clientDeService } from '@/lib/supabase/service';
import { deciderUneProposition, laPropositionAValider, reglerLAgent } from '@/lib/veille-seo/sur-supabase';
import type { Proposition } from '@/lib/veille-seo/les-propositions';
import { veillerSurLeReel } from '@/app/_partage/la-veille-seo-reelle';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const UUID = ID;

/** `images` : le geste sert aussi une personne invitée au projet (ses photos ; jamais l'apparence ni le référencement). */
async function lesDependances(id: string, images: boolean | 'referencement' = false) {
  const c = images ? await laConsoleDuContenu(id, `/projets/${id}/gerer`, images === 'referencement' ? 'referencement' : 'contenu') : await laConsoleDuProjet(id, `/projets/${id}/gerer`);
  return { compte: c.compte, projets: c.projets, construire: async (projet: string) => {
    const ctx = await leContexteReel(c.compte);
    const b = await batir(ctx.outils, { project: projet });
    if (estUnRefus(b)) return { vert: false as const, detail: b.code };
    const designe = await c.projets.publierLApercu(c.compte, projet, String(b.fingerprint));
    return designe.lu ? { vert: true as const } : { vert: false as const, detail: designe.pourquoi };
  } };
}

/**
 * Le retour d'un geste à son écran, dit. `cible` : l'endroit de l'écran où le geste a été fait (`photo-<nom>`, `logo`…) ;
 * le message y est aussi montré et la page y revient, pour qu'il ne se perde pas en haut, hors de la vue (Antoine, 07/12).
 */
const retour = (id: string, r: Changement, quoi: string, ecran = 'gerer', cible?: string): never => redirect(`/projets/${id}/${ecran}?${new URLSearchParams({ ...(r.change
  ? { fait: quoi, apercu: r.apercu } : { erreur: r.pourquoi, ...(r.detail ? { detail: r.detail.slice(0, 300) } : {}) }), ...(cible ? { cible } : {}) })}${cible ? `#${cible}` : ''}`);

export async function enregistrerLApparence(id: string, f: FormData) {
  if (!ID.test(id)) redirect('/projets');
  const a = lApparenceDuFormulaire(f);
  if (!a.lue) retour(id, { change: false, pourquoi: 'mal_forme', detail: a.detail }, 'apparence');
  const r = await changerLApparence(await lesDependances(id), id, (a as { apparence: Apparence }).apparence);
  if (r.change) console.log(`[contenu] ${id.slice(0, 8)} apparence (version ${r.version}, aperçu ${r.apercu})`);
  retour(id, r, 'apparence');
}

/** « Poser cette direction » : l'autre direction nommée devient celle de l'app, la posée rejoint les autres ; l'aperçu est rebâti. */
export async function poserUneDirection(id: string, f: FormData) {
  if (!ID.test(id)) redirect('/projets');
  const nom = String(f.get('nom') ?? '').slice(0, 60);
  const r = await changerDeDirection(await lesDependances(id), id, nom);
  if (r.change) console.log(`[contenu] ${id.slice(0, 8)} direction « ${nom} » (version ${r.version}, aperçu ${r.apercu})`);
  retour(id, r, 'direction');
}

export async function enregistrerLeReferencement(id: string, f: FormData) {
  if (!ID.test(id)) redirect('/projets');
  const pages: Record<string, { titre: string; description: string; cachee: boolean }> = {};
  for (const adresse of f.getAll('adresse').map(String).slice(0, 200)) {
    pages[adresse] = { titre: String(f.get(`titre:${adresse}`) ?? ''), description: String(f.get(`description:${adresse}`) ?? ''), cachee: f.get(`cachee:${adresse}`) === 'oui' };
  }
  const r = await changerLeReferencement(await lesDependances(id, 'referencement'), id, pages);
  if (r.change) console.log(`[contenu] ${id.slice(0, 8)} référencement (version ${r.version}, aperçu ${r.apercu})`);
  retour(id, r, 'referencement', 'referencement');
}

/** « Référencement » : les anciennes adresses envoyées vers les nouvelles (301), une par ligne ; l'aperçu est rebâti. */
export async function enregistrerLesRedirections(id: string, f: FormData) {
  if (!ID.test(id)) redirect('/projets');
  const lues = lesRedirectionsTapees(String(f.get('redirections') ?? ''));
  if (!lues.ok) retour(id, { change: false, pourquoi: 'mal_forme', detail: lues.detail }, 'redirections', 'referencement');
  const d = await lesDependances(id, 'referencement');
  const r = await changerLeReferencement(d, id, await lesPagesPosees(d, id), { redirections: (lues as Extract<typeof lues, { ok: true }>).redirections });
  if (r.change) console.log(`[contenu] ${id.slice(0, 8)} redirections (version ${r.version}, aperçu ${r.apercu})`);
  retour(id, r, 'redirections', 'referencement');
}

const NOM_DE_PHOTO = /^[A-Za-z0-9_-]{1,60}$/;
const SUJET = (f: FormData) => String(f.get('sujet') ?? '').trim().slice(0, 120);

/** « Remplacer… » : les photos de la banque pour ce que la personne décrit, montrées sur la page à choisir. */
export async function chercherDesPhotos(id: string, nom: string, f: FormData) {
  if (!ID.test(id) || !NOM_DE_PHOTO.test(nom)) redirect('/projets');
  const sujet = SUJET(f);
  redirect(`/projets/${id}/gerer?${new URLSearchParams(sujet ? { photo: nom, sujet } : { erreur: 'mal_forme', detail: 'dites ce que la photo doit montrer' })}#photo-${nom}`);
}

/** La photo choisie remplace celle posée sous ce nom ; l'aperçu est rebâti. Elle est relue dans la banque, jamais prise de l'adresse. */
export async function choisirUnePhoto(id: string, nom: string, f: FormData) {
  if (!ID.test(id) || !NOM_DE_PHOTO.test(nom)) redirect('/projets');
  const banque = banqueDeLaPlateforme();
  const sujet = SUJET(f), source = String(f.get('source') ?? '');
  const trouvee = banque && sujet ? (await banque.chercher(sujet, 8, new Set()).catch(() => [])).find((x) => x.source === source) : undefined;
  if (!banque || !trouvee) retour(id, { change: false, pourquoi: 'mal_forme', detail: 'cette photo n’est plus proposée : relancez la recherche' }, 'photo', 'gerer', `photo-${nom}`);
  const r = await changerUneImage(await lesDependances(id, true), id, nom, trouvee!, String(f.get('alt') ?? ''));
  if (r.change) { await banque!.signaler(trouvee!); console.log(`[contenu] ${id.slice(0, 8)} photo ${nom} (version ${r.version}, aperçu ${r.apercu})`); }
  retour(id, r, 'photo', 'gerer', `photo-${nom}`);
}

/**
 * « Votre photo » : la personne fournit la sienne à la place de celle de la banque (JPEG, PNG ou WebP, 8 Mo au plus), sans
 * ses métadonnées (le lieu de la prise de vue) ; gardée au magasin sous son empreinte, l'aperçu est rebâti. La photo de la
 * banque reste, pour y revenir.
 */
export async function fournirUnePhoto(id: string, nom: string, f: FormData) {
  const envoyee = f.get('photo');
  console.log(`[contenu] ${String(id).slice(0, 8)} photo ${String(nom).slice(0, 60)} reçue : ${envoyee instanceof File ? `${envoyee.type || 'type ?'}, ${Math.round(envoyee.size / 1024)} Ko` : 'aucun fichier'}`);
  if (!ID.test(id) || !NOM_DE_PHOTO.test(nom)) redirect('/projets');
  if (envoyee instanceof File && envoyee.size > 0) {
    const debut = new Uint8Array(await envoyee.slice(0, 16).arrayBuffer());
    if (leFormatDUneVideo(debut) || estUnMov(debut)) return mettreUneVideoALaPlace(id, nom, envoyee, String(f.get('alt') ?? ''));
  }
  const g = await garderLaPhotoEnvoyee(id, f, 'gerer', true, `photo-${nom}`);
  const r = await changerLaPhotoFournie(g.d, id, nom, { source: g.source, largeur: g.largeur, hauteur: g.hauteur, alt: String(f.get('alt') ?? '') });
  console.log(`[contenu] ${id.slice(0, 8)} photo ${nom} ${r.change ? `fournie, ${g.ko} Ko (version ${r.version}, aperçu ${r.apercu})` : `refusée : ${r.pourquoi}${r.detail ? ` (${r.detail})` : ''}`}`);
  retour(id, r, 'photo', 'gerer', `photo-${nom}`);
}

/**
 * Une VIDÉO envoyée à la place d'une photo (Antoine, 09/12 : la photo du haut de l'accueil remplacée par sa vidéo) : MP4 ou
 * WebM reconnu à ses octets, 60 Mo au plus, sans le lieu du tournage, gardée au magasin comme une vidéo déposée ; `<Photo>`
 * du gabarit la lit sans le son, en boucle, à la place de la photo, celle de la banque gardée pour y revenir. Le projet
 * monte au gabarit du jour dans la même version, pour que sa brique sache la lire. Ce qu'il remplace : le refus « la photo
 * doit être un JPEG, un PNG ou un WebP », et dans le navigateur un message sur les photos HEIC, trompeur pour une vidéo.
 */
async function mettreUneVideoALaPlace(id: string, nom: string, video: File, alt: string) {
  const cible = `photo-${nom}`;
  const echec = (pourquoi: 'mal_forme' | 'panne', detail: string): never => {
    console.log(`[contenu] ${id.slice(0, 8)} vidéo à la place de ${nom} refusée : ${detail}`);
    return retour(id, { change: false, pourquoi, detail }, 'video', 'gerer', cible);
  };
  if (video.size > TAILLE_MAX_D_UNE_VIDEO) echec('mal_forme', `la vidéo dépasse ${TAILLE_MAX_D_UNE_VIDEO / 1024 / 1024} Mo : exportez-la plus courte ou moins lourde`);
  const brute = new Uint8Array(await video.arrayBuffer());
  const format = leFormatDUneVideo(brute);
  if (!format) echec('mal_forme', 'un fichier .mov ne se lit que sur Safari : exportez-la en MP4 (sur iPhone, « Plus compatible » dans Réglages › Appareil photo › Formats)');
  const d = await lesDependances(id, true);
  const p = await d.projets.lire(d.compte, id);
  if (!p.lu || !p.valeur) echec('panne', 'le projet ne se lit pas');
  const magasin = magasinS3();
  if (!magasin.lu) echec('panne', 'le magasin des fichiers n’est pas configuré');
  const m = (magasin as Extract<typeof magasin, { lu: true }>).magasin;
  const octets = sansLeLieu(brute);
  const fichier = leFichierDeLaVideo(octets, format!);
  const garde = await m.poser(laCleDeLaVideo(id, fichier), Buffer.from(octets), { type: format!.type, cache: 'public, max-age=31536000, immutable' }).then(() => true, () => false);
  if (!garde) echec('panne', 'la vidéo n’a pas pu être gardée');
  const gabarit = await garderLeGabaritCourant(m).catch(() => undefined);
  const r = await changerLaPhotoFournie(d, id, nom, { source: `${adresseDeLaPlateforme()}/videos/${id}/${fichier}`, largeur: 0, hauteur: 0, alt, video: format!.type }, gabarit);
  console.log(`[contenu] ${id.slice(0, 8)} vidéo à la place de ${nom} ${r.change ? `fournie, ${Math.round(octets.length / 1024)} Ko (version ${r.version}, aperçu ${r.apercu})` : `refusée : ${r.pourquoi}${r.detail ? ` (${r.detail})` : ''}`}`);
  retour(id, r, 'video_a_la_place', 'gerer', cible);
}

/** La description de la photo que la personne a envoyée, changée après l'envoi (la photo part dès qu'elle est choisie). */
export async function decrireLaPhotoFournie(id: string, nom: string, f: FormData) {
  if (!ID.test(id) || !NOM_DE_PHOTO.test(nom)) redirect('/projets');
  const r = await changerLaDescriptionFournie(await lesDependances(id, true), id, nom, String(f.get('alt') ?? ''));
  if (r.change) console.log(`[contenu] ${id.slice(0, 8)} photo ${nom} décrite (version ${r.version}, aperçu ${r.apercu})`);
  retour(id, r, 'description', 'gerer', `photo-${nom}`);
}

/**
 * « Vidéos » : la personne dépose le fichier d'une vidéo que Claude a déclarée (MP4 ou WebM, 60 Mo au plus), reconnu à ses
 * octets, gardé au magasin sous son empreinte ; l'aperçu est rebâti (Antoine, 04/12).
 */
export async function fournirUneVideo(id: string, nom: string, f: FormData) {
  if (!ID.test(id) || !NOM_DE_PHOTO.test(nom)) redirect('/projets');
  const echec = (detail: string): never => retour(id, { change: false, pourquoi: 'mal_forme', detail }, 'video', 'gerer');
  const envoye = f.get('video');
  if (!(envoye instanceof File) || envoye.size === 0) echec('choisissez une vidéo');
  const video = envoye as File;
  if (video.size > TAILLE_MAX_D_UNE_VIDEO) echec(`la vidéo dépasse ${TAILLE_MAX_D_UNE_VIDEO / 1024 / 1024} Mo : exportez-la plus courte ou moins lourde`);
  const brute = new Uint8Array(await video.arrayBuffer());
  const format = leFormatDUneVideo(brute);
  const octets = sansLeLieu(brute);
  if (!format) echec(estUnMov(brute) ? 'un fichier .mov ne se lit que sur Safari : exportez-la en MP4 (sur iPhone, « Plus compatible » dans Réglages › Appareil photo › Formats)' : 'la vidéo doit être un MP4 ou un WebM');
  const d = await lesDependances(id, true);
  const p = await d.projets.lire(d.compte, id);
  if (!p.lu || !p.valeur) retour(id, { change: false, pourquoi: 'panne' }, 'video', 'gerer');
  const magasin = magasinS3();
  if (!magasin.lu) retour(id, { change: false, pourquoi: 'panne', detail: 'le magasin des fichiers n’est pas configuré' }, 'video', 'gerer');
  const fichier = leFichierDeLaVideo(octets, format!);
  const garde = await (magasin as Extract<typeof magasin, { lu: true }>).magasin.poser(laCleDeLaVideo(id, fichier), Buffer.from(octets), { type: format!.type, cache: 'public, max-age=31536000, immutable' }).then(() => true, () => false);
  if (!garde) retour(id, { change: false, pourquoi: 'panne', detail: 'la vidéo n’a pas pu être gardée' }, 'video', 'gerer');
  const r = await changerLeFichierDeLaVideo(d, id, nom, { source: `${adresseDeLaPlateforme()}/videos/${id}/${fichier}`, type: format!.type });
  if (r.change) console.log(`[contenu] ${id.slice(0, 8)} vidéo ${nom} déposée, ${Math.round(octets.length / 1024)} Ko (version ${r.version}, aperçu ${r.apercu})`);
  retour(id, r, 'video', 'gerer');
}

/** « Retirer la vidéo » : son fichier n'est plus montré, sa photo d'attente revient ; l'aperçu est rebâti. */
export async function retirerUneVideo(id: string, nom: string) {
  if (!ID.test(id) || !NOM_DE_PHOTO.test(nom)) redirect('/projets');
  const r = await changerLeFichierDeLaVideo(await lesDependances(id, true), id, nom, null);
  retour(id, r, 'video_retiree', 'gerer');
}

/**
 * « Textes dans chaque langue » : les textes d'un fichier réécrits par la personne (champs `t:<début>-<fin>`, avec ce qu'ils
 * disaient dans `o:<début>-<fin>`), relus à leur place, en une version ; l'aperçu est rebâti (Antoine, 04/12).
 */
export async function enregistrerLesTraductions(id: string, fichier: string, f: FormData) {
  if (!ID.test(id) || !/^src\/[A-Za-z0-9_./-]{1,200}\.tsx?$/.test(fichier) || fichier.includes('..')) redirect('/projets');
  const reecrits = [...f.keys()].filter((k) => /^t:\d+-\d+$/.test(k)).slice(0, 2000).map((k) => {
    const [debut, fin] = k.slice(2).split('-').map(Number);
    return { debut: debut!, fin: fin!, texte: String(f.get(`o:${k.slice(2)}`) ?? ''), apres: String(f.get(k) ?? '') };
  }).filter((x) => x.apres !== x.texte);
  const d = await lesDependances(id, true);
  if (!reecrits.length) retour(id, { change: true, version: 0, apercu: 'rien_change' }, 'traductions', 'gerer');
  const lus = await d.projets.fichiers(d.compte, id);
  const m = lus.lu ? leManifesteStocke(lus.valeur.get('app.json')) : null;
  if (!m?.lu) retour(id, { change: false, pourquoi: 'panne' }, 'traductions', 'gerer');
  const langues = [m!.lu ? m!.manifeste.langues.principale : '', ...(m!.lu ? m!.manifeste.langues.autres : [])];
  const r = await changerLesTraductions(d, id, fichier, langues, reecrits);
  if (r.change) console.log(`[contenu] ${id.slice(0, 8)} ${reecrits.length} texte(s) de ${fichier} réécrit(s) (version ${r.version}, aperçu ${r.apercu})`);
  retour(id, r, 'traductions', 'gerer');
}

/**
 * La photo envoyée par la personne (champ `photo`), vérifiée (JPEG, PNG ou WebP, 8 Mo au plus), sans ses métadonnées,
 * gardée au magasin sous son empreinte et servie par vavi. Un échec revient à `ecran`, dit.
 */
async function garderLaPhotoEnvoyee(id: string, f: FormData, ecran: string, images: boolean | 'referencement' = false, cible?: string) {
  const echec = (detail: string): never => {
    console.log(`[contenu] ${id.slice(0, 8)} photo refusée : ${detail}`);
    return retour(id, { change: false, pourquoi: 'mal_forme', detail }, 'photo', ecran, cible);
  };
  const fichier = f.get('photo');
  if (!(fichier instanceof File) || fichier.size === 0) echec('choisissez une photo');
  const photo = fichier as File;
  if (photo.size > TAILLE_MAX_D_UNE_PHOTO) echec('la photo dépasse 8 Mo');
  const brute = new Uint8Array(await photo.arrayBuffer());
  const format = leFormatDUnePhoto(brute);
  if (!format) echec('ce fichier n’est ni une photo (JPEG, PNG ou WebP) ni une vidéo (MP4 ou WebM)');
  const d = await lesDependances(id, images);
  // Le projet est au compte avant que rien ne soit gardé.
  const p = await d.projets.lire(d.compte, id);
  if (!p.lu || !p.valeur) { console.log(`[contenu] ${id.slice(0, 8)} photo : projet illisible`); retour(id, { change: false, pourquoi: 'panne' }, 'photo', ecran, cible); }
  const magasin = magasinS3();
  if (!magasin.lu) { console.log(`[contenu] ${id.slice(0, 8)} photo : magasin non configuré`); retour(id, { change: false, pourquoi: 'panne', detail: 'le magasin des photos n’est pas configuré' }, 'photo', ecran, cible); }
  const octets = sansLesMetadonnees(brute, format!);
  const nomDuFichier = leFichierDeLaPhoto(octets, format!);
  const garde = await (magasin as Extract<typeof magasin, { lu: true }>).magasin.poser(laCleDeLaPhoto(id, nomDuFichier), Buffer.from(octets), { type: format!.type, cache: 'public, max-age=31536000, immutable' })
    .then(() => true, (e: unknown) => { console.error(`[contenu] ${id.slice(0, 8)} photo non gardée au magasin : ${(e as Error)?.message ?? e}`); return false; });
  if (!garde) retour(id, { change: false, pourquoi: 'panne', detail: 'la photo n’a pas pu être gardée' }, 'photo', ecran, cible);
  return { d, source: `${adresseDeLaPlateforme()}/photos/${id}/${nomDuFichier}`, largeur: format!.largeur, hauteur: format!.hauteur, ko: Math.round(octets.length / 1024) };
}

/**
 * « Référencement » : l'image de partage déposée par la personne (la sienne, pas seulement une photo déjà sur le site) :
 * gardée comme une photo fournie, elle devient l'image qui accompagne les liens partagés. Ce qu'il remplace : rien ; un
 * site sans photo n'avait pas d'image de partage possible (essai de la console du 26/11).
 */
export async function deposerLImageDePartage(id: string, f: FormData) {
  if (!ID.test(id)) redirect('/projets');
  const g = await garderLaPhotoEnvoyee(id, f, 'referencement', 'referencement', 'photo-de-partage');
  const actuel = await g.d.projets.fichiers(g.d.compte, id);
  const ref = leReferencementStocke(actuel.lu ? actuel.valeur.get(CHEMIN_DU_REFERENCEMENT) : undefined);
  const r = await changerLeReferencement(g.d, id, ref.pages, { image: g.source, ia: ref.ia });
  if (r.change) console.log(`[contenu] ${id.slice(0, 8)} image de partage déposée, ${g.ko} Ko (version ${r.version}, aperçu ${r.apercu})`);
  retour(id, r, 'partage', 'referencement', 'photo-de-partage');
}

/** « Gérer le contenu » : le logo déposé (gardé comme une photo fournie), montré par la marque et en icône d'onglet. */
export async function deposerLeLogo(id: string, f: FormData) {
  if (!ID.test(id)) redirect('/projets');
  const g = await garderLaPhotoEnvoyee(id, f, 'gerer', false, 'logo');
  const r = await changerLeLogo(g.d, id, g.source);
  if (r.change) console.log(`[contenu] ${id.slice(0, 8)} logo déposé, ${g.ko} Ko (version ${r.version}, aperçu ${r.apercu})`);
  retour(id, r, 'logo', 'gerer', 'logo');
}

export async function retirerLeLogo(id: string) {
  if (!ID.test(id)) redirect('/projets');
  const r = await changerLeLogo(await lesDependances(id), id, null);
  retour(id, r, 'logo', 'gerer');
}

/** « Revenir à la photo de la banque » : la photo fournie n'est plus montrée ; l'aperçu est rebâti. */
export async function rendreLaPhotoALaBanque(id: string, nom: string) {
  if (!ID.test(id) || !NOM_DE_PHOTO.test(nom)) redirect('/projets');
  const r = await changerLaPhotoFournie(await lesDependances(id, true), id, nom, null);
  if (r.change) console.log(`[contenu] ${id.slice(0, 8)} photo ${nom} rendue à la banque (version ${r.version}, aperçu ${r.apercu})`);
  retour(id, r, 'photo', 'gerer', `photo-${nom}`);
}

/** « Référencement » : le nom du site, ce qu'il fait, qui le publie (app.json) ; l'aperçu est rebâti. */
export async function enregistrerLeSite(id: string, f: FormData) {
  if (!ID.test(id)) redirect('/projets');
  const champ = (k: string) => String(f.get(k) ?? '');
  const r = await changerLeSite(await lesDependances(id, 'referencement'), id, {
    nom: champ('nom'), description: champ('description'),
    editeur: { nom: champ('editeur_nom'), adresse: champ('editeur_adresse'), telephone: champ('editeur_telephone'), courriel: champ('editeur_courriel'),
      immatriculation: champ('editeur_immatriculation'), tva: champ('editeur_tva'), horaires: champ('editeur_horaires').split('\n') },
  });
  if (r.change) console.log(`[contenu] ${id.slice(0, 8)} site (version ${r.version}, aperçu ${r.apercu})`);
  retour(id, r, 'site', 'referencement');
}

/** « Référencement » : l'image de partage (une photo de l'app, relue dans `src/images.json`) et le choix des robots d'IA. */
export async function enregistrerLePartage(id: string, f: FormData) {
  if (!ID.test(id)) redirect('/projets');
  const d = await lesDependances(id, 'referencement');
  const choisie = String(f.get('image') ?? '');
  let image: string | null | undefined;
  if (choisie === 'aucune') image = null;
  else if (choisie) {
    const fichiers = await d.projets.fichiers(d.compte, id);
    const photos = Object.values(lireLesImages(fichiers.lu ? fichiers.valeur.get(CHEMIN_DES_IMAGES) : undefined)).flatMap((i) => i?.sources?.map((s) => s[1]) ?? []);
    // L'image déposée ici n'est pas dans la banque : elle se garde telle qu'elle est.
    const deposee = leReferencementStocke(fichiers.lu ? fichiers.valeur.get(CHEMIN_DU_REFERENCEMENT) : undefined).image;
    if (!photos.includes(choisie) && choisie !== deposee) retour(id, { change: false, pourquoi: 'mal_forme', detail: 'cette photo n’est plus dans l’app' }, 'partage', 'referencement');
    image = choisie;
  }
  const r = await changerLeReferencement(d, id, (await lesPagesPosees(d, id)), { image, ia: { assistants: f.get('assistants') === 'oui', entrainement: f.get('entrainement') === 'oui' } });
  if (r.change) console.log(`[contenu] ${id.slice(0, 8)} partage et robots d’IA (version ${r.version}, aperçu ${r.apercu})`);
  retour(id, r, 'partage', 'referencement', 'photo-de-partage');
}

/** Les titres et descriptions déjà posés, gardés tels quels quand seul le partage change. */
async function lesPagesPosees(d: Awaited<ReturnType<typeof lesDependances>>, id: string) {
  const f = await d.projets.fichiers(d.compte, id);
  return leReferencementStocke(f.lu ? f.valeur.get(CHEMIN_DU_REFERENCEMENT) : undefined).pages;
}

/**
 * « Référencement » → l'agent SEO (`lib/veille-seo`) : la personne APPLIQUE une proposition de titre et de description,
 * écrite comme si elle l'avait tapée (`changerLeReferencement`), l'aperçu rebâti ; ou l'écarte. Une demande pour Claude
 * n'écrit rien : la personne la dit faite ou l'écarte.
 */
/** Le retour d'un geste de l'agent SEO : ce qui s'est passé, sans parler de l'aperçu quand rien n'y est écrit. */
const retourSeo = (id: string, o: { readonly fait: string } | { readonly erreur: string; readonly detail?: string }): never =>
  redirect(`/projets/${id}/referencement?${new URLSearchParams('fait' in o ? { fait: o.fait } : { erreur: o.erreur, ...(o.detail ? { detail: o.detail.slice(0, 300) } : {}) })}#agent-seo`);

export async function deciderUnePropositionSeo(id: string, proposition: string, geste: 'appliquer' | 'ecarter') {
  if (!ID.test(id) || !UUID.test(proposition) || !['appliquer', 'ecarter'].includes(geste)) redirect('/projets');
  const d = await lesDependances(id, 'referencement');
  const base = clientDeService();
  const p = await laPropositionAValider(base, id, proposition);
  if (!p) retourSeo(id, { erreur: 'mal_forme', detail: 'cette proposition n’est plus à valider' });
  if (geste === 'ecarter' || p!.proposition.genre === 'claude') {
    const ok = await deciderUneProposition(base, id, proposition, geste === 'ecarter' ? 'ecartee' : 'appliquee');
    retourSeo(id, ok ? { fait: geste === 'ecarter' ? 'seo_ecartee' : 'seo_faite' } : { erreur: 'panne' });
  }
  const x = p!.proposition as Extract<Proposition, { genre: 'referencement' }>;
  const pages = { ...(await lesPagesPosees(d, id)) };
  pages[x.page] = { ...pages[x.page], titre: x.apres.titre, description: x.apres.description };
  const r = await changerLeReferencement(d, id, pages);
  if (r.change) {
    await deciderUneProposition(base, id, proposition, 'appliquee');
    console.log(`[seo] ${id.slice(0, 8)} proposition appliquée ${x.page} (version ${r.version}, aperçu ${r.apercu})`);
  }
  retour(id, r, 'seo', 'referencement');
}

/** L'agent SEO coupé ou remis pour ce site. */
export async function reglerLAgentSeo(id: string, f: FormData) {
  if (!ID.test(id)) redirect('/projets');
  await lesDependances(id, 'referencement');
  const ok = await reglerLAgent(clientDeService(), id, f.get('actif') === 'oui');
  retourSeo(id, ok ? { fait: 'seo_regle' } : { erreur: 'panne' });
}

/** « Lancer maintenant » : le relevé et les propositions de la semaine, tout de suite ; trois fois par jour au plus. */
export async function lancerLAgentSeo(id: string) {
  if (!ID.test(id)) redirect('/projets');
  const d = await lesDependances(id, 'referencement');
  const p = await d.projets.lire(d.compte, id);
  if (!p.lu || !p.valeur) retourSeo(id, { erreur: 'panne' });
  const empreinte = p.lu ? p.valeur?.enLigneEmpreinte ?? null : null;
  if (!empreinte) retourSeo(id, { erreur: 'mal_forme', detail: 'publiez d’abord le site : l’agent lit le site en ligne' });
  const base = clientDeService();
  const plafond = await base.rpc('vavi_plafond', { p_cle: `agent-seo:${id}`, p_fenetre_s: 86_400, p_max: 3 });
  if (plafond.error || plafond.data !== true) retourSeo(id, { erreur: 'mal_forme', detail: 'l’agent a déjà tourné trois fois aujourd’hui : il repasse lundi, ou demain' });
  const r = await veillerSurLeReel(base, id, empreinte!);
  if (!r.fait) console.error(`[seo] ${id.slice(0, 8)} : ${r.pourquoi}`);
  retourSeo(id, r.fait ? { fait: 'seo_lance' } : { erreur: 'panne', detail: r.pourquoi });
}

/**
 * La mise en page d'une section, réglée dans l'aperçu (Antoine, 08/12 : photo à gauche ou à droite, colonnes, espacements ;
 * `lib/contenus/les-sections.ts`) ; `null` : la section revient à ce que la page a écrit. L'aperçu est rebâti. Ouvert à une
 * personne invitée qui change les textes et les photos.
 */
export async function reglerUneSection(id: string, nom: string, reglage: unknown, defauts: unknown): Promise<Changement> {
  if (!ID.test(id) || typeof nom !== 'string' || nom.length > 60) return { change: false, pourquoi: 'mal_forme' };
  const r = await changerLeReglageDeSection(await lesDependances(id, true), id, nom, reglage === null ? null : leReglageRelu(reglage), leReglageRelu(defauts));
  if (r.change) console.log(`[contenu] ${id.slice(0, 8)} section ${nom} (version ${r.version}, aperçu ${r.apercu})`);
  return r;
}

const ID_D_ARTICLE_SAISI = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;

/**
 * « Articles » (Antoine, 22/12) : un article écrit ou changé par la personne, sans Claude (`lib/contenus/les-articles.ts`).
 * `article` vide : un nouvel article. Sa photo : la sienne envoyée (gardée comme une photo fournie), une photo du site, ou
 * aucune. Le projet monte au gabarit qui sert et pré-rend les articles, dans la même version.
 */
export async function enregistrerUnArticle(id: string, article: string, f: FormData) {
  if (!ID.test(id) || (article !== '' && !ID_D_ARTICLE_SAISI.test(article))) redirect('/projets');
  const cible = article ? `article-${article}` : 'nouvel-article';
  const envoyee = f.get('photo');
  let photo: ArticleSaisi['photo'];
  let d: Awaited<ReturnType<typeof lesDependances>>;
  if (envoyee instanceof File && envoyee.size > 0) {
    const g = await garderLaPhotoEnvoyee(id, f, 'articles', true, cible);
    d = g.d;
    photo = { source: g.source, largeur: g.largeur, hauteur: g.hauteur, alt: String(f.get('alt') ?? '').trim().slice(0, 300) };
  } else {
    d = await lesDependances(id, true);
    const choisie = String(f.get('photo_du_site') ?? '');
    photo = choisie === '' ? undefined : choisie === '-' ? null : choisie;
  }
  const saisi: ArticleSaisi = { ...lArticleDuFormulaire(f), ...(photo !== undefined ? { photo } : {}) };
  const magasin = magasinS3();
  const gabarit = magasin.lu ? await garderLeGabaritCourant(magasin.magasin).catch(() => undefined) : undefined;
  let lId = article;
  const r = await changerLesArticles(d, id, (avant) => {
    const x = avecLArticle(avant, saisi, article || undefined);
    if (x.ok) lId = x.id;
    return x;
  }, article ? `article changé dans la console : « ${saisi.titre.slice(0, 60)} »` : `article ajouté dans la console : « ${saisi.titre.slice(0, 60)} »`, gabarit);
  console.log(`[contenu] ${id.slice(0, 8)} article ${lId || '(nouveau)'} ${r.change ? `enregistré (version ${r.version}, aperçu ${r.apercu})` : `refusé : ${r.pourquoi}${r.detail ? ` (${r.detail})` : ''}`}`);
  retour(id, r, article ? 'article' : 'article_ajoute', 'articles', r.change && lId ? `article-${lId}` : cible);
}

/** « Articles » : un article retiré du site par la personne ; l'aperçu est rebâti (la version d'avant le garde, dans « Versions »). */
export async function retirerUnArticle(id: string, article: string) {
  if (!ID.test(id) || !ID_D_ARTICLE_SAISI.test(article)) redirect('/projets');
  const r = await changerLesArticles(await lesDependances(id, true), id, (avant) => sansLArticle(avant, article), `article retiré dans la console : ${article}`);
  console.log(`[contenu] ${id.slice(0, 8)} article ${article} ${r.change ? `retiré (version ${r.version})` : `non retiré : ${r.pourquoi}`}`);
  retour(id, r, 'article_retire', 'articles');
}
