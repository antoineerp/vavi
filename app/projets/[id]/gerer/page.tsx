/**
 * /projets/<id>/gerer — « Gérer le contenu » : ce que la personne gère elle-même, sans modèle, en un seul lieu (Antoine, 25/11 :
 * comme le /manage de constructor ; 26/11 : le seul écran du contenu). Les textes réécrits dans l'aperçu, les photos de
 * l'app (une autre de la banque, ou la sienne), l'apparence. Les données et les messages ont leurs écrans au menu.
 */
import { adresseDeLApp } from '@/app/_partage/l-adresse-des-apps';
import { banqueDeLaPlateforme, CHEMIN_DES_IMAGES, lireLesImages, type ImageTrouvee } from '@/lib/images/la-banque';
import { EditeurDeTextes } from '../editeur';
import { sansLaPlateforme } from '@/lib/projets/l-espace-du-client';
import { leManifesteStocke } from '@/lib/projets/l-arbre-d-un-projet';
import { Apparence } from './l-apparence';
import { Directions } from './les-directions';
import { leProjet } from '../le-projet';
import { chercherDesPhotos, choisirUnePhoto, fournirUnePhoto, rendreLaPhotoALaBanque } from '../contenu/gestes';
import { inviterUnClient, retirerUnInvite } from './gestes';
import { DROITS_D_UN_INVITE, INVITES_PAR_PROJET, lesInvites, type DroitDUnInvite } from '@/lib/projets/les-invites';

/** Ce que le propriétaire ouvre à son client dans l'espace du site (`/manage`). */
const DROITS: Record<'fr' | 'en', Record<DroitDUnInvite, string>> = {
  fr: { contenu: 'Textes et photos', visites: 'Visites', referencement: 'Référencement', publier: 'Mettre en ligne' },
  en: { contenu: 'Texts and photos', visites: 'Visits', referencement: 'Search (SEO)', publier: 'Put online' },
};

export const dynamic = 'force-dynamic';

const MOTS = {
  fr: { titre: 'Gérer le contenu', images: 'Images',
    imagesExplication: 'Les photos que montrent vos pages. Remplacez-en une par une autre de la banque, ou par la vôtre ; l’aperçu est rebâti.',
    aucune: 'Vos pages ne montrent pas encore de photo de la banque : demandez à Claude d’en ajouter.',
    sansBanque: 'La banque de photos n’est pas encore branchée sur vavi : le remplacement arrive dès qu’elle l’est.',
    banque: 'Image de la banque', par: 'Photo :', remplacer: 'Remplacer…', sujet: 'Ce que la photo doit montrer (en anglais, c’est plus précis)',
    choisir: 'Choisissez la nouvelle photo', alt: 'Ce que la photo montre (lu par les lecteurs d’écran et les moteurs)', utiliser: 'Utiliser cette photo',
    rien: 'La banque n’a rien trouvé : essayez un ou deux mots plus concrets.', panneBanque: 'La banque de photos n’a pas répondu ; réessayez.',
    fait: { photo: 'Photo remplacée.', apparence: 'Apparence enregistrée.', direction: 'Direction posée.', logo: 'Logo enregistré.', invite: 'Invitation envoyée par courriel.', invite_sans_courriel: 'Invitation enregistrée, mais le courriel n’a pas pu partir : envoyez-lui ce lien vous-même :', retire: 'Accès retiré.' } as Record<string, string>, apercu: { a_jour: 'L’aperçu est à jour : publiez pour mettre en ligne.', build_rouge: 'L’aperçu n’a pas pu être rebâti : le changement est gardé, demandez à Claude de regarder.', rien_change: 'Rien n’a changé.' } as Record<string, string>,
    votre: 'Votre photo', fournir: 'Ou mettez la vôtre (JPEG, PNG ou WebP, 8 Mo au plus ; le lieu de la prise de vue est retiré)', mettre: 'Mettre ma photo',
    altFournie: 'Ce que montre votre photo', revenir: 'Revenir à la photo de la banque',
    erreurs: { chantier_ouvert: 'Claude travaille sur ce projet : réessayez quand il a fini.', conflit: 'Le projet a changé entre-temps : rechargez la page.', panne: 'vavi n’a pas répondu ; réessayez.', mal_forme: 'À corriger :' } as Record<string, string> },
  en: { titre: 'Manage content', images: 'Images',
    imagesExplication: 'The photos your pages show. Replace one with another bank photo, or with your own; the preview is rebuilt.',
    aucune: 'Your pages do not show any bank photo yet: ask Claude to add some.',
    sansBanque: 'The photo bank is not connected to vavi yet: replacing comes as soon as it is.',
    banque: 'Bank image', par: 'Photo:', remplacer: 'Replace…', sujet: 'What the photo should show',
    choisir: 'Pick the new photo', alt: 'What the photo shows (read by screen readers and search engines)', utiliser: 'Use this photo',
    rien: 'The bank found nothing: try one or two more concrete words.', panneBanque: 'The photo bank did not answer; try again.',
    fait: { photo: 'Photo replaced.', apparence: 'Appearance saved.', direction: 'Direction set.', logo: 'Logo saved.', invite: 'Invitation sent by e-mail.', invite_sans_courriel: 'Invitation saved, but the e-mail could not be sent: send them this link yourself:', retire: 'Access removed.' } as Record<string, string>, apercu: { a_jour: 'The preview is up to date: publish to put it online.', build_rouge: 'The preview could not be rebuilt: the change is kept, ask Claude to look.', rien_change: 'Nothing changed.' } as Record<string, string>,
    votre: 'Your photo', fournir: 'Or use your own (JPEG, PNG or WebP, 8 MB at most; where it was taken is removed)', mettre: 'Use my photo',
    altFournie: 'What your photo shows', revenir: 'Back to the bank photo',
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
  const banque = banqueDeLaPlateforme();
  // Les photos proposées pour la photo en cours de remplacement : relues dans la banque à chaque affichage.
  let proposees: readonly ImageTrouvee[] | 'panne' = [];
  if (banque && q.photo && q.sujet && photos.some(([n]) => n === q.photo)) proposees = await banque.chercher(q.sujet.slice(0, 120), 8, new Set()).catch(() => 'panne' as const);
  const invites = c.invite ? null : await lesInvites(c.base, id);
  const message = q.fait ? `${m.fait[q.fait] ?? ''} ${q.fait === 'invite_sans_courriel' && q.lien ? q.lien : ''}${q.apercu ? m.apercu[q.apercu] ?? '' : ''}` : q.erreur ? `${m.erreurs[q.erreur] ?? q.erreur}${q.detail ? ` ${q.detail}` : ''}` : null;
  const lu = f.lu ? leManifesteStocke(f.valeur.get('app.json')) : null;
  return (
    <main className="console">
      <h1>{m.titre}</h1>
      {message && <div className="carte" role={q.erreur ? 'alert' : 'status'}>{message}</div>}

      <section className="carte">
        <h2>{t.textes}</h2>
        {!p.valeur!.apercuEmpreinte ? <p className="attenue">{t.pasDApercu}</p> : (
          <EditeurDeTextes espace={c.espace} id={id} apercu={adresseDeLApp(id, 'apercu')} projet={p.valeur!.nom} langue={c.langue} photos={photos.map(([nom, i]) => ({ nom, alt: i.fournie?.alt ?? i.alt }))} t={{ textes: t.textes, textesExplication: t.textesExplication, textesActif: t.textesActif, textesChoisir: t.textesChoisir,
            textesPasIci: t.textesPasIci, enregistrer: t.enregistrer, annuler: t.annuler, enCours: t.enCours, textesFait: t.textesFait, textesRouge: t.textesRouge, textesRefus: t.textesRefus }} />
        )}
      </section>

      <section className="carte">
        <h2>{m.images}</h2>
        <p className="attenue">{photos.length ? m.imagesExplication : m.aucune}</p>
        {photos.length > 0 && !banque && <p className="attenue">{m.sansBanque}</p>}
        <div style={GRILLE}>
          {photos.map(([nom, i]) => (
            <div key={nom} id={`photo-${nom}`} className="carte" style={{ margin: 0 }}>
              <img src={i.fournie?.source ?? i.sources[0]![1]} alt={i.fournie?.alt ?? i.alt} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 8 }} />
              <p style={{ margin: '0.5rem 0 0.25rem' }}>{i.fournie?.alt ?? i.alt}</p>
              <p className="attenue" style={{ margin: 0, fontSize: '0.85rem' }}>{i.fournie ? m.votre : `${m.banque}${i.auteur ? ` · ${m.par} ${i.auteur}, ${i.banque}` : ''}`}</p>
              {i.fournie && (
                <form action={rendreLaPhotoALaBanque.bind(null, id, nom)} style={{ marginTop: '0.5rem' }}>
                  <button type="submit" className="discret">{m.revenir}</button>
                </form>
              )}
              <form action={fournirUnePhoto.bind(null, id, nom)} style={{ marginTop: '0.5rem' }}>
                <label htmlFor={`fichier-${nom}`} className="attenue" style={{ fontSize: '0.85rem' }}>{m.fournir}</label>
                <input id={`fichier-${nom}`} name="photo" type="file" accept="image/jpeg,image/png,image/webp" required />
                <label htmlFor={`alt-${nom}`} className="attenue" style={{ fontSize: '0.85rem' }}>{m.altFournie}</label>
                <input id={`alt-${nom}`} name="alt" maxLength={300} defaultValue={i.fournie?.alt ?? i.alt} />
                <button type="submit" className="discret">{m.mettre}</button>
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

      {lu?.lu && !c.invite && <Directions id={id} direction={lu.manifeste.direction} autres={lu.manifeste.autresDirections} langue={c.langue} />}
      {lu?.lu && !c.invite && <Apparence id={id} d={lu.manifeste.direction} langue={c.langue} />}

      {/* INVITER SON CLIENT (30/11) : il entre par l'administration du site (`/manage`) et n'y voit que ce que le
          propriétaire coche ; le propriétaire seul voit cette carte. */}
      {invites && (
        <section className="carte" id="inviter">
          <h2>{c.langue === 'fr' ? 'Inviter votre client' : 'Invite your client'}</h2>
          <p className="attenue">{c.langue === 'fr'
            ? `Il entre par l’administration de son site (l’adresse du site suivie de /manage), avec un lien reçu par courriel au nom du site, ou de votre agence si vous l’avez nommée dans « Mon compte ». Il n’y voit que ce que vous cochez, jamais la console ni les réglages, et rien n’y parle de vavi ni de Claude. ${INVITES_PAR_PROJET} personnes au plus.`
            : `They enter through their site’s administration (the site’s address followed by /manage), with a link e-mailed in the site’s name, or your agency’s if you named it in “My account”. They only see what you tick, never the console or the settings, and nothing there mentions vavi or Claude. ${INVITES_PAR_PROJET} people at most.`}</p>
          {!invites.lu ? <p role="alert">{t.erreur}</p> : (
            <>
              {invites.valeur.length > 0 && <ul className="liste">{invites.valeur.map((x) => (
                <li key={x.courriel} className="ligne"><span style={{ flex: 1 }}>{x.courriel} <span className="attenue">· {x.droits.map((d) => DROITS[c.langue][d]).join(', ')}</span></span>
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
