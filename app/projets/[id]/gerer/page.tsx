/**
 * /projets/<id>/gerer — « Gérer le contenu » : ce que la personne gère elle-même, sans modèle, en un seul lieu (Antoine, 25/11 :
 * comme le /manage de constructor ; 26/11 : le seul écran du contenu). Les textes réécrits dans l'aperçu, les photos de
 * l'app (une autre de la banque, ou la sienne), l'apparence. Les données et les messages ont leurs écrans au menu.
 */
import { adresseDeLApp } from '@/app/_partage/l-adresse-des-apps';
import { banqueDeLaPlateforme, CHEMIN_DES_IMAGES, lireLesImages, type ImageTrouvee } from '@/lib/images/la-banque';
import { EditeurDeTextes } from '../editeur';
import { AllerALaCible, ChampPhoto } from '@/app/_partage/le-champ-photo';
import { sansLaPlateforme } from '@/lib/projets/l-espace-du-client';
import { leManifesteStocke } from '@/lib/projets/l-arbre-d-un-projet';
import { Apparence } from './l-apparence';
import { Directions } from './les-directions';
import { leProjet } from '../le-projet';
import { chercherDesPhotos, choisirUnePhoto, decrireLaPhotoFournie, enregistrerLesTraductions, fournirUnePhoto, fournirUneVideo, rendreLaPhotoALaBanque, retirerUneVideo } from '../contenu/gestes';
import { lesTraductions } from '@/lib/contenus/les-traductions';
import { CHEMIN_DES_VIDEOS, TAILLE_MAX_D_UNE_VIDEO, lireLesVideos } from '@/lib/images/la-video';
import { inviterUnClient, retirerUnInvite } from './gestes';
import { DROITS_D_UN_INVITE, INVITES_PAR_PROJET, lesInvites, type DroitDUnInvite } from '@/lib/projets/les-invites';

/** Ce que le propriétaire ouvre à son client dans l'espace du site (`/manage`). */
const DROITS: Record<'fr' | 'en', Record<DroitDUnInvite, string>> = {
  fr: { contenu: 'Textes et photos', visites: 'Visites', referencement: 'Référencement', publier: 'Mettre en ligne', messages: 'Messages reçus', donnees: 'Données', commandes: 'Commandes', paiements: 'Relier son compte Stripe (encaisser)', utilisateurs: 'Comptes de l’app', agents: 'Piloter les agents', a_valider: 'Valider le travail des agents', cles: 'Remplacer les clés', claude: 'Toute la console et son propre Claude' },
  en: { contenu: 'Texts and photos', visites: 'Visits', referencement: 'Search (SEO)', publier: 'Put online', messages: 'Messages received', donnees: 'Data', commandes: 'Orders', paiements: 'Connect their Stripe account (take payments)', utilisateurs: 'App accounts', agents: 'Run the agents', a_valider: 'Approve the agents’ work', cles: 'Replace the keys', claude: 'The whole console and their own Claude' },
};

export const dynamic = 'force-dynamic';

const MO = TAILLE_MAX_D_UNE_VIDEO / 1024 / 1024;

const MOTS = {
  fr: { titre: 'Gérer le contenu', images: 'Images',
    imagesExplication: 'Les photos que montrent vos pages. Remplacez-en une par une autre de la banque, ou par la vôtre ; l’aperçu est rebâti.',
    aucune: 'Vos pages ne montrent pas encore de photo de la banque : demandez à Claude d’en ajouter.',
    sansBanque: 'La banque de photos n’est pas encore branchée sur vavi : le remplacement arrive dès qu’elle l’est.',
    banque: 'Image de la banque', par: 'Photo :', remplacer: 'Remplacer…', sujet: 'Ce que la photo doit montrer (en anglais, c’est plus précis)',
    choisir: 'Choisissez la nouvelle photo', alt: 'Ce que la photo montre (lu par les lecteurs d’écran et les moteurs)', utiliser: 'Utiliser cette photo',
    rien: 'La banque n’a rien trouvé : essayez un ou deux mots plus concrets.', panneBanque: 'La banque de photos n’a pas répondu ; réessayez.',
    fait: { photo: 'Photo remplacée : vérifiez ci-dessous ce qu’elle montre.', description: 'Description enregistrée.', apparence: 'Apparence enregistrée.', direction: 'Direction posée.', logo: 'Logo enregistré.', invite: 'Invitation envoyée par courriel à', invite_renvoyee: 'Cette adresse était déjà invitée : ses droits sont à jour et le courriel vient de repartir à', invite_sans_courriel: 'Invitation enregistrée, mais le courriel n’a pas pu partir : envoyez-lui ce lien vous-même :', retire: 'Accès retiré.', video: 'Vidéo enregistrée.', video_retiree: 'Vidéo retirée : sa photo d’attente revient.', video_a_la_place: 'Vidéo mise à la place de la photo : elle se lit seule, sans le son, en boucle.', traductions: 'Textes enregistrés.' } as Record<string, string>, apercu: { a_jour: 'L’aperçu est à jour : publiez pour mettre en ligne.', build_rouge: 'L’aperçu n’a pas pu être rebâti : le changement est gardé, demandez à Claude de regarder.', rien_change: 'Rien n’a changé.' } as Record<string, string>,
    votre: 'Votre photo', votreVideo: 'Votre vidéo, à la place de la photo', fournir: `Ou mettez la vôtre, photo ou vidéo : elle part dès que vous la choisissez (une photo trop lourde est réduite avant ; une vidéo en MP4 ou WebM, ${MO} Mo au plus, se lit seule, sans le son, en boucle ; le lieu de la prise de vue est retiré)`, decrire: 'Enregistrer la description',
    altFournie: 'Ce que montre votre photo ou votre vidéo', revenir: 'Revenir à la photo de la banque',
    videos: 'Vidéos', videosExplication: `Les vidéos que vos pages montrent. Déposez le fichier de chacune (MP4 ou WebM, ${MO} Mo au plus) ; tant qu’il manque, sa photo d’attente se montre à sa place.`,
    traductions: 'Textes dans chaque langue', traductionsExplication: 'Votre site parle plusieurs langues : chaque texte et sa traduction, rangés par page. Corrigez ce que vous voulez, puis enregistrez ; l’aperçu est rebâti. Un texte vide reste comme il était : demandez à Claude d’ajouter une langue ou un texte.', manque: 'pas encore traduit : demandez à Claude', enregistrerTextes: 'Enregistrer les textes de cette page',
    sansFichier: 'En attente de votre fichier', deposer: 'Déposer la vidéo', remplacerVideo: 'Remplacer la vidéo', retirerVideo: 'Retirer la vidéo', choisirVideo: 'Fichier MP4 ou WebM (un .mov d’iPhone : exportez-le d’abord en MP4)', reprise: 'Reprise de',
    erreurs: { chantier_ouvert: 'Claude travaille sur ce projet : réessayez quand il a fini.', conflit: 'Le projet a changé entre-temps : rechargez la page.', panne: 'vavi n’a pas répondu ; réessayez.', mal_forme: 'À corriger :' } as Record<string, string> },
  en: { titre: 'Manage content', images: 'Images',
    imagesExplication: 'The photos your pages show. Replace one with another bank photo, or with your own; the preview is rebuilt.',
    aucune: 'Your pages do not show any bank photo yet: ask Claude to add some.',
    sansBanque: 'The photo bank is not connected to vavi yet: replacing comes as soon as it is.',
    banque: 'Bank image', par: 'Photo:', remplacer: 'Replace…', sujet: 'What the photo should show',
    choisir: 'Pick the new photo', alt: 'What the photo shows (read by screen readers and search engines)', utiliser: 'Use this photo',
    rien: 'The bank found nothing: try one or two more concrete words.', panneBanque: 'The photo bank did not answer; try again.',
    fait: { photo: 'Photo replaced: check below what it shows.', description: 'Description saved.', apparence: 'Appearance saved.', direction: 'Direction set.', logo: 'Logo saved.', invite: 'Invitation e-mailed to', invite_renvoyee: 'This address was already invited: its rights are up to date and the e-mail was just sent again to', invite_sans_courriel: 'Invitation saved, but the e-mail could not be sent: send them this link yourself:', retire: 'Access removed.', video: 'Video saved.', video_retiree: 'Video removed: its waiting photo is back.', video_a_la_place: 'Video put in place of the photo: it plays by itself, muted, in a loop.', traductions: 'Texts saved.' } as Record<string, string>, apercu: { a_jour: 'The preview is up to date: publish to put it online.', build_rouge: 'The preview could not be rebuilt: the change is kept, ask Claude to look.', rien_change: 'Nothing changed.' } as Record<string, string>,
    votre: 'Your photo', votreVideo: 'Your video, in place of the photo', fournir: `Or use your own, photo or video: it is sent as soon as you choose it (a photo that is too heavy is reduced first; an MP4 or WebM video, ${MO} MB at most, plays by itself, muted, in a loop; where it was taken is removed)`, decrire: 'Save the description',
    altFournie: 'What your photo or video shows', revenir: 'Back to the bank photo',
    videos: 'Videos', videosExplication: `The videos your pages show. Drop the file of each one (MP4 or WebM, ${MO} MB at most); until it is there, its waiting photo shows in its place.`,
    traductions: 'Texts in each language', traductionsExplication: 'Your site speaks several languages: each text and its translation, page by page. Fix what you want, then save; the preview is rebuilt. Ask Claude to add a language or a text.', manque: 'not translated yet: ask Claude', enregistrerTextes: 'Save the texts of this page',
    sansFichier: 'Waiting for your file', deposer: 'Upload the video', remplacerVideo: 'Replace the video', retirerVideo: 'Remove the video', choisirVideo: 'MP4 or WebM file (an iPhone .mov: export it as MP4 first)', reprise: 'Taken from',
    erreurs: { chantier_ouvert: 'Claude is working on this project: try again when it is done.', conflit: 'The project changed meanwhile: reload the page.', panne: 'vavi did not answer; try again.', mal_forme: 'To fix:' } as Record<string, string> },
} as const;

const GRILLE = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '1rem' } as const;

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const q = await searchParams;
  const { c, t, p } = await leProjet(id, 'gerer', { contenu: true });
  const m = c.espace ? sansLaPlateforme(MOTS[c.langue], c.qui, c.langue) : MOTS[c.langue];
  if (!p.lu) return <main className="console"><h1>{m.titre}</h1><p role="alert">{t.erreur} {p.pourquoi}</p></main>;
  const f = await c.projets.fichiers(c.compte, id);
  const photos = Object.entries(lireLesImages(f.lu ? f.valeur.get(CHEMIN_DES_IMAGES) : undefined)).filter(([, i]) => i?.sources?.length);
  const videos = Object.entries(lireLesVideos(f.lu ? f.valeur.get(CHEMIN_DES_VIDEOS) : undefined)).filter(([, v]) => v && typeof v.alt === 'string');
  const banque = banqueDeLaPlateforme();
  // Les photos proposées pour la photo en cours de remplacement : relues dans la banque à chaque affichage.
  let proposees: readonly ImageTrouvee[] | 'panne' = [];
  if (banque && q.photo && q.sujet && photos.some(([n]) => n === q.photo)) proposees = await banque.chercher(q.sujet.slice(0, 120), 8, new Set()).catch(() => 'panne' as const);
  const invites = c.invite ? null : await lesInvites(c.base, id);
  const message = q.fait ? `${m.fait[q.fait] ?? ''} ${q.fait === 'invite_sans_courriel' && q.lien ? q.lien : ''}${(q.fait === 'invite' || q.fait === 'invite_renvoyee') && q.a ? `${q.a}.` : ''}${q.apercu ? m.apercu[q.apercu] ?? '' : ''}` : q.erreur ? `${m.erreurs[q.erreur] ?? q.erreur}${q.detail ? ` ${q.detail}` : ''}` : null;
  const lu = f.lu ? leManifesteStocke(f.valeur.get('app.json')) : null;
  const langues = lu?.lu ? [lu.manifeste.langues.principale, ...lu.manifeste.langues.autres] : [];
  const traductions = f.lu && langues.length > 1 ? lesTraductions(f.valeur, langues) : [];
  const parFichier = [...new Set(traductions.map((x) => x.fichier))].map((fichier) => ({ fichier, textes: traductions.filter((x) => x.fichier === fichier) }));
  return (
    <main className="console">
      <h1>{m.titre}</h1>
      {message && <div className="carte" role={q.erreur ? 'alert' : 'status'}>{message}</div>}
      {q.cible && <AllerALaCible cible={q.cible} />}

      <section className="carte">
        <h2>{t.textes}</h2>
        {!p.valeur!.apercuEmpreinte ? <p className="attenue">{t.pasDApercu}</p> : (
          <EditeurDeTextes espace={c.espace} id={id} apercu={adresseDeLApp(id, 'apercu')} projet={p.valeur!.nom} langue={c.langue} photos={photos.map(([nom, i]) => ({ nom, alt: i.fournie?.alt ?? i.alt }))} t={{ textes: t.textes, textesExplication: t.textesExplication, textesActif: t.textesActif, textesChoisir: t.textesChoisir,
            textesPasIci: t.textesPasIci, enregistrer: t.enregistrer, annuler: t.annuler, enCours: t.enCours, textesFait: t.textesFait, textesRouge: t.textesRouge, textesRefus: t.textesRefus }} />
        )}
      </section>

      {parFichier.length > 0 && (
        <section className="carte" id="traductions">
          <h2>{m.traductions}</h2>
          <p className="attenue">{m.traductionsExplication}</p>
          {parFichier.map(({ fichier, textes }) => (
            <details key={fichier} style={{ marginTop: '0.75rem' }}>
              <summary>{fichier.replace(/^src\/(pages\/)?/, '').replace(/\.tsx?$/, '')} <span className="attenue">· {textes.length}</span></summary>
              <form action={enregistrerLesTraductions.bind(null, id, fichier)}>
                {textes.map((x) => (
                  <fieldset key={x.cle} style={{ border: 0, padding: 0, margin: '0.75rem 0 0' }}>
                    <legend className="attenue" style={{ fontSize: '0.85rem' }}>{x.cle}</legend>
                    {langues.map((l) => {
                      const t = x.langues[l];
                      if (!t) return <p key={l} className="attenue" style={{ margin: '0.25rem 0', fontSize: '0.85rem' }}>{l.toUpperCase()} · {m.manque}</p>;
                      const k = `${t.debut}-${t.fin}`;
                      return (
                        <label key={l} style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start', margin: '0.25rem 0' }}>
                          <span style={{ minWidth: '2rem', fontWeight: 600 }}>{l.toUpperCase()}</span>
                          <input type="hidden" name={`o:${k}`} value={t.texte} />
                          {t.texte.length > 80
                            ? <textarea name={`t:${k}`} defaultValue={t.texte} rows={3} maxLength={2000} lang={l} style={{ flex: 1 }} />
                            : <input name={`t:${k}`} defaultValue={t.texte} maxLength={2000} lang={l} style={{ flex: 1 }} />}
                        </label>
                      );
                    })}
                  </fieldset>
                ))}
                <button type="submit" className="discret" style={{ marginTop: '0.75rem' }}>{m.enregistrerTextes}</button>
              </form>
            </details>
          ))}
        </section>
      )}

      <section className="carte">
        <h2>{m.images}</h2>
        <p className="attenue">{photos.length ? m.imagesExplication : m.aucune}</p>
        {photos.length > 0 && !banque && <p className="attenue">{m.sansBanque}</p>}
        <div style={GRILLE}>
          {photos.map(([nom, i]) => (
            <div key={nom} id={`photo-${nom}`} className="carte" style={{ margin: 0 }}>
              {i.fournie?.video
                ? <video src={i.fournie.source} poster={i.sources[0]![1]} aria-label={i.fournie.alt} muted loop autoPlay playsInline preload="metadata" style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 8, background: '#000' }} />
                : <img src={i.fournie?.source ?? i.sources[0]![1]} alt={i.fournie?.alt ?? i.alt} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 8 }} />}
              <p style={{ margin: '0.5rem 0 0.25rem' }}>{i.fournie?.alt ?? i.alt}</p>
              <p className="attenue" style={{ margin: 0, fontSize: '0.85rem' }}>{i.fournie ? (i.fournie.video ? m.votreVideo : m.votre) : `${m.banque}${i.auteur ? ` · ${m.par} ${i.auteur}, ${i.banque}` : ''}`}</p>
              {message && q.cible === `photo-${nom}` && <p role={q.erreur ? 'alert' : 'status'} style={{ margin: '0.5rem 0 0', fontWeight: 600 }}>{message}</p>}
              {i.fournie && (
                <>
                  <form key={i.fournie.source} action={decrireLaPhotoFournie.bind(null, id, nom)} style={{ marginTop: '0.5rem' }}>
                    <label htmlFor={`alt-${nom}`} className="attenue" style={{ fontSize: '0.85rem' }}>{m.altFournie}</label>
                    <input id={`alt-${nom}`} name="alt" maxLength={300} required defaultValue={i.fournie.alt} />
                    <button type="submit" className="discret">{m.decrire}</button>
                  </form>
                  <form action={rendreLaPhotoALaBanque.bind(null, id, nom)} style={{ marginTop: '0.5rem' }}>
                    <button type="submit" className="discret">{m.revenir}</button>
                  </form>
                </>
              )}
              <form action={fournirUnePhoto.bind(null, id, nom)} style={{ marginTop: '0.5rem' }}>
                <label htmlFor={`fichier-${nom}`} className="attenue" style={{ fontSize: '0.85rem' }}>{m.fournir}</label>
                <ChampPhoto id={`fichier-${nom}`} langue={c.langue} required auChoix video />
              </form>
              {banque && (
                <form action={chercherDesPhotos.bind(null, id, nom)} style={{ marginTop: '0.5rem' }}>
                  <label htmlFor={`sujet-${nom}`} className="attenue" style={{ fontSize: '0.85rem' }}>{m.sujet}</label>
                  <input id={`sujet-${nom}`} name="sujet" maxLength={120} required defaultValue={q.photo === nom ? q.sujet : ''} />
                  <button type="submit" className="discret">{m.remplacer}</button>
                </form>
              )}
            </div>
          ))}
        </div>
        {q.photo && q.sujet && photos.some(([n]) => n === q.photo) && (
          <form action={choisirUnePhoto.bind(null, id, q.photo)} className="carte" style={{ marginTop: '1rem' }}>
            <h3>{m.choisir}</h3>
            {proposees === 'panne' ? <p role="alert">{m.panneBanque}</p> : proposees.length === 0 ? <p className="attenue">{m.rien}</p> : (
              <>
                <input type="hidden" name="sujet" value={q.sujet} />
                <div style={GRILLE}>
                  {proposees.map((x, n) => (
                    <label key={x.source} style={{ display: 'block', cursor: 'pointer' }}>
                      <img src={`${x.source}?w=640&q=70&auto=format&fit=crop`} alt={x.decrit} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 8 }} />
                      <span><input type="radio" name="source" value={x.source} defaultChecked={n === 0} required /> {x.auteur}</span>
                    </label>
                  ))}
                </div>
                <label htmlFor="alt">{m.alt}</label>
                <input id="alt" name="alt" maxLength={300} defaultValue={photos.find(([n]) => n === q.photo)?.[1].alt ?? ''} />
                <button type="submit">{m.utiliser}</button>
              </>
            )}
          </form>
        )}
      </section>

      {videos.length > 0 && (
        <section className="carte" id="videos">
          <h2>{m.videos}</h2>
          <p className="attenue">{m.videosExplication}</p>
          <div style={GRILLE}>
            {videos.map(([nom, v]) => (
              <div key={nom} id={`video-${nom}`} className="carte" style={{ margin: 0 }}>
                {v.source
                  ? <video src={v.source} controls muted playsInline preload="metadata" style={{ width: '100%', aspectRatio: '16 / 9', objectFit: 'cover', borderRadius: 8, background: '#000' }} />
                  : <div className="attenue" style={{ width: '100%', aspectRatio: '16 / 9', borderRadius: 8, display: 'grid', placeItems: 'center', border: '1px dashed currentColor' }}>{m.sansFichier}</div>}
                <p style={{ margin: '0.5rem 0 0.25rem' }}>{v.alt}</p>
                {v.reprise && <p className="attenue" style={{ margin: 0, fontSize: '0.85rem' }}>{m.reprise} {v.reprise.depuis.slice(0, 80)}</p>}
                <form action={fournirUneVideo.bind(null, id, nom)} style={{ marginTop: '0.5rem' }}>
                  <label htmlFor={`video-fichier-${nom}`} className="attenue" style={{ fontSize: '0.85rem' }}>{m.choisirVideo}</label>
                  <input id={`video-fichier-${nom}`} name="video" type="file" accept="video/mp4,video/webm" required />
                  <button type="submit" className="discret">{v.source ? m.remplacerVideo : m.deposer}</button>
                </form>
                {v.source && (
                  <form action={retirerUneVideo.bind(null, id, nom)} style={{ marginTop: '0.5rem' }}>
                    <button type="submit" className="discret">{m.retirerVideo}</button>
                  </form>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {lu?.lu && !c.invite && <Directions id={id} direction={lu.manifeste.direction} autres={lu.manifeste.autresDirections} langue={c.langue} />}
      {lu?.lu && !c.invite && <Apparence id={id} d={lu.manifeste.direction} langue={c.langue} message={message && q.cible === 'logo' ? { texte: message, alerte: Boolean(q.erreur) } : undefined} />}

      {/* INVITER SON CLIENT (30/11) : il entre par l'administration du site (`/manage`) et n'y voit que ce que le
          propriétaire coche ; le propriétaire seul voit cette carte. */}
      {invites && (
        <section className="carte" id="inviter">
          <h2>{c.langue === 'fr' ? 'Inviter votre client' : 'Invite your client'}</h2>
          {message && q.cible === 'inviter' && <p role={q.erreur ? 'alert' : 'status'} style={{ fontWeight: 600 }}>{message}</p>}
          <p className="attenue">{c.langue === 'fr'
            ? `Il entre par l’administration de son site (l’adresse du site suivie de /manage), avec un lien reçu par courriel au nom du site, ou de votre agence si vous l’avez nommée dans « Mon compte ». Il n’y voit que ce que vous cochez, jamais la console ni les réglages, et rien n’y parle de vavi ni de Claude. ${INVITES_PAR_PROJET} personnes au plus.`
            : `They enter through their site’s administration (the site’s address followed by /manage), with a link e-mailed in the site’s name, or your agency’s if you named it in “My account”. They only see what you tick, never the console or the settings, and nothing there mentions vavi or Claude. ${INVITES_PAR_PROJET} people at most.`}</p>
          {/* L'invité avec son Claude (Antoine, 20/12). */}
          <p className="attenue">{c.langue === 'fr'
            ? `Avec « ${DROITS.fr.claude} », la personne se connecte à vavi avec cette adresse, branche vavi dans SON compte Claude (Claude.ai ou Claude Code) depuis « Mes projets », et demande elle-même les changements de ce projet, mise en ligne comprise. Sa conversation est sur son abonnement Claude ; l’hébergement reste sur votre offre. Elle voit aussi la console de ce projet comme vous, et peut tout y changer ; elle ne voit ni votre compte, ni votre offre, ni vos autres projets, n’en crée aucun et ne peut pas le mettre à la corbeille. L’historique des versions montre ce que son Claude a fait. Retirer l’accès coupe son Claude aussitôt.`
            : `With “${DROITS.en.claude}”, the person signs in to vavi with this address, connects vavi to THEIR own Claude account (Claude.ai or Claude Code) from “My projects”, and asks for the changes to this project themselves, putting it online included. Their conversation runs on their Claude plan; hosting stays on your plan. They also see this project’s console as you do, and can change anything there; they see neither your account, your plan nor your other projects, create none and cannot bin it. The version history shows what their Claude did. Removing access cuts their Claude off at once.`}</p>
          {/* Deux sortes de comptes (18/12) : la gestion du site ici ; un rôle DANS l'app, à l'écran Utilisateurs. */}
          {lu?.lu && lu.manifeste.roles.length > 0 && <p className="attenue">{c.langue === 'fr' ? 'Pour un compte dans l’app elle-même, avec un rôle (équipe, gérant…), c’est l’écran ' : 'For an account in the app itself, with a role (team, manager…), use the '}
            <a href={`/projets/${id}/utilisateurs`}>{c.langue === 'fr' ? 'Utilisateurs' : 'Users'}</a>{c.langue === 'fr' ? '.' : ' screen.'}</p>}
          {!invites.lu ? <p role="alert">{t.erreur}</p> : (
            <>
              {invites.valeur.length > 0 && <ul className="liste">{invites.valeur.map((x) => (
                <li key={x.courriel} className="ligne"><span style={{ flex: 1 }}>{x.courriel} <span className="attenue">· {x.droits.map((d) => DROITS[c.langue][d]).join(', ')}</span></span>
                  {/* Renvoyer le courriel, mêmes droits (18/12 : « réinviter ne fait rien, sans le dire »). */}
                  <form action={inviterUnClient.bind(null, id)}><input type="hidden" name="courriel" value={x.courriel} />{x.droits.map((d) => <input key={d} type="hidden" name="droits" value={d} />)}
                    <button type="submit" className="discret petit">{c.langue === 'fr' ? 'Renvoyer le courriel' : 'Send the e-mail again'}</button></form>
                  <form action={retirerUnInvite.bind(null, id, x.courriel)}><button type="submit" className="discret petit">{c.langue === 'fr' ? 'Retirer l’accès' : 'Remove access'}</button></form></li>
              ))}</ul>}
              {invites.valeur.length < INVITES_PAR_PROJET && (
                <form action={inviterUnClient.bind(null, id)} autoComplete="off">
                  <div className="ligne">
                    <input type="email" name="courriel" required maxLength={254} placeholder={c.langue === 'fr' ? 'adresse@de-votre-client.fr' : 'your-client@example.com'} aria-label={c.langue === 'fr' ? 'Adresse de votre client' : 'Your client’s address'} style={{ flex: 1 }} />
                    <button type="submit">{c.langue === 'fr' ? 'Inviter' : 'Invite'}</button>
                  </div>
                  <fieldset className="ligne" style={{ border: 0, padding: 0, margin: '0.5rem 0 0', flexWrap: 'wrap' }}>
                    <legend className="attenue">{c.langue === 'fr' ? 'Ce qu’il voit (réinviter une adresse change ses droits) :' : 'What they see (inviting an address again changes its rights):'}</legend>
                    {DROITS_D_UN_INVITE.map((d) => (
                      <label key={d} style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center' }}>
                        <input type="checkbox" name="droits" value={d} defaultChecked={d === 'contenu'} /> {DROITS[c.langue][d]}
                      </label>
                    ))}
                  </fieldset>
                </form>
              )}
            </>
          )}
        </section>
      )}
    </main>
  );
}
