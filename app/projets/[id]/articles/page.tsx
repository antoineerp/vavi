/**
 * /projets/<id>/articles — « Articles » (Antoine, 22/12 : « Oui, pour tous les projets ») : la personne écrit, change ou retire
 * les articles de son blog elle-même, sans Claude (`lib/contenus/les-articles.ts`). Chaque article enregistré rebâtit
 * l'aperçu et y est pré-rendu, lu par Google et les assistants IA ; il part en ligne avec « Publier ». Sert aussi l'invité
 * qui a le contenu (console, espace du client).
 */
import { adresseDeLApp } from '@/app/_partage/l-adresse-des-apps';
import { AllerALaCible, ChampPhoto } from '@/app/_partage/le-champ-photo';
import { sansLaPlateforme } from '@/lib/projets/l-espace-du-client';
import { CHEMIN_DES_IMAGES, lireLesImages } from '@/lib/images/la-banque';
import { lAdresseDeLArticle, lEtatDesArticles, type ArticleDuSite } from '@/lib/contenus/les-articles';
import { leProjet } from '../le-projet';
import { enregistrerUnArticle, retirerUnArticle } from '../contenu/gestes';

export const dynamic = 'force-dynamic';

const MOTS = {
  fr: {
    titre: 'Articles',
    explication: 'Les articles du blog de votre site. Écrivez-en un, enregistrez : l’aperçu est rebâti et l’article y a sa propre page, lue par Google et les assistants IA. Il part en ligne quand vous publiez.',
    sansPage: 'Votre site n’a pas encore de blog prêt pour cet écran. Demandez à Claude : « ajoute un blog dont j’écris les articles dans la console » ; il pose la liste des articles et la page de chacun, puis vous les écrivez ici.',
    illisible: 'Le fichier des articles ne se lit pas : demandez à Claude de le réparer. Détail :',
    nouveau: 'Écrire un nouvel article', aucun: 'Pas encore d’article : écrivez le premier ci-dessus.',
    champTitre: 'Titre', champChapeau: 'Introduction (deux ou trois phrases, montrées aussi sur la carte de l’article)', champRubrique: 'Rubrique (facultatif)',
    champDate: 'Date', champTexte: 'Texte',
    aideTexte: 'Laissez une ligne vide entre deux paragraphes. Une ligne qui commence par « ## » est un intertitre, par « - » un point de liste, par « 1. » une étape numérotée, par « > » une citation. **mot** met en gras ; [texte du lien](/tarifs) fait un lien vers une page du site.',
    champDescription: 'Description pour Google (facultatif, 160 caractères conseillés ; sinon l’introduction)',
    photo: 'Photo', photoGarder: 'Garder la photo actuelle', photoAucune: 'Aucune photo', photoDuSite: 'Ou une photo de votre site :', photoEnvoyer: 'Envoyez la vôtre (JPEG, PNG, WebP ; le lieu de la prise de vue est retiré) :',
    alt: 'Ce que montre votre photo (lu par les lecteurs d’écran et Google)', photoActuelle: 'Photo actuelle :', photoEnvoyee: 'votre photo',
    enregistrer: 'Enregistrer l’article', publierLArticle: 'Ajouter l’article', voir: 'Voir dans l’aperçu', retirer: 'Retirer cet article du site…', confirmer: 'Oui, retirer cet article',
    retirerDetail: 'Il disparaît de l’aperçu, puis du site en ligne à la prochaine publication. La version d’avant reste dans « Versions ».',
    fait: { article: 'Article enregistré.', article_ajoute: 'Article ajouté.', article_retire: 'Article retiré.' } as Record<string, string>,
    apercu: { a_jour: ' L’aperçu est à jour : publiez pour le mettre en ligne.', build_rouge: ' L’aperçu n’a pas pu être rebâti : l’article est gardé, demandez à Claude de regarder.', rien_change: ' Rien n’a changé.' } as Record<string, string>,
    erreurs: { chantier_ouvert: 'Claude travaille sur ce projet : réessayez quand il a fini.', conflit: 'Le projet a changé entre-temps : rechargez la page.', panne: 'vavi n’a pas répondu ; réessayez.', mal_forme: 'À corriger :' } as Record<string, string>,
  },
  en: {
    titre: 'Articles',
    explication: 'The blog articles of your site. Write one and save: the preview is rebuilt and the article gets its own page there, read by Google and AI assistants. It goes online when you publish.',
    sansPage: 'Your site has no blog ready for this screen yet. Ask Claude: “add a blog whose articles I write in the console”; it sets up the list of articles and the page of each, then you write them here.',
    illisible: 'The articles file cannot be read: ask Claude to fix it. Detail:',
    nouveau: 'Write a new article', aucun: 'No article yet: write the first one above.',
    champTitre: 'Title', champChapeau: 'Introduction (two or three sentences, also shown on the article card)', champRubrique: 'Section (optional)',
    champDate: 'Date', champTexte: 'Text',
    aideTexte: 'Leave an empty line between two paragraphs. A line starting with “##” is a subheading, with “-” a list item, with “1.” a numbered step, with “>” a quote. **word** is bold; [link text](/pricing) links to a page of the site.',
    champDescription: 'Description for Google (optional, 160 characters advised; otherwise the introduction)',
    photo: 'Photo', photoGarder: 'Keep the current photo', photoAucune: 'No photo', photoDuSite: 'Or a photo of your site:', photoEnvoyer: 'Send your own (JPEG, PNG, WebP; where it was taken is removed):',
    alt: 'What your photo shows (read by screen readers and Google)', photoActuelle: 'Current photo:', photoEnvoyee: 'your photo',
    enregistrer: 'Save the article', publierLArticle: 'Add the article', voir: 'See in the preview', retirer: 'Remove this article from the site…', confirmer: 'Yes, remove this article',
    retirerDetail: 'It leaves the preview, then the site online at the next publish. The version before stays in “Versions”.',
    fait: { article: 'Article saved.', article_ajoute: 'Article added.', article_retire: 'Article removed.' } as Record<string, string>,
    apercu: { a_jour: ' The preview is up to date: publish to put it online.', build_rouge: ' The preview could not be rebuilt: the article is kept, ask Claude to look.', rien_change: ' Nothing changed.' } as Record<string, string>,
    erreurs: { chantier_ouvert: 'Claude is working on this project: try again when it is done.', conflit: 'The project changed meanwhile: reload the page.', panne: 'vavi did not answer; try again.', mal_forme: 'To fix:' } as Record<string, string>,
  },
} as const;

const PLEINE = { width: '100%' } as const;
const aujourdhui = (): string => new Date().toISOString().slice(0, 10);

function Formulaire({ id, article, photos, rubriques, langue, m }: {
  readonly id: string; readonly article: ArticleDuSite | null; readonly photos: readonly (readonly [string, string])[];
  readonly rubriques: readonly string[]; readonly langue: 'fr' | 'en'; readonly m: { readonly [K in keyof (typeof MOTS)['fr']]: (typeof MOTS)['fr'][K] extends string ? string : (typeof MOTS)['fr'][K] };
}) {
  const cle = article?.id ?? 'nouveau';
  const actuelle = article?.photo ? (typeof article.photo === 'string' ? article.photo : m.photoEnvoyee) : null;
  return (
    <form action={enregistrerUnArticle.bind(null, id, article?.id ?? '')} style={{ display: 'grid', gap: '0.75rem', marginTop: '0.75rem' }}>
      <label>{m.champTitre}<input name="titre" required maxLength={160} defaultValue={article?.titre ?? ''} style={PLEINE} /></label>
      <label>{m.champChapeau}<textarea name="chapeau" required maxLength={500} rows={3} defaultValue={article?.chapeau ?? ''} style={PLEINE} /></label>
      <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
        <label style={{ flex: '1 1 14rem' }}>{m.champRubrique}<input name="rubrique" maxLength={60} list={`rubriques-${cle}`} defaultValue={article?.rubrique ?? ''} style={PLEINE} /></label>
        <datalist id={`rubriques-${cle}`}>{rubriques.map((r) => <option key={r} value={r} />)}</datalist>
        <label style={{ flex: '0 1 12rem' }}>{m.champDate}<input name="date" type="date" required defaultValue={article?.date ?? aujourdhui()} style={PLEINE} /></label>
      </div>
      <fieldset style={{ border: '1px solid var(--bordure, #e5e5e5)', borderRadius: 8, padding: '0.75rem' }}>
        <legend>{m.photo}</legend>
        {actuelle && <p className="attenue" style={{ margin: '0 0 0.5rem' }}>{m.photoActuelle} {actuelle}</p>}
        <label htmlFor={`photo-${cle}`} className="attenue" style={{ fontSize: '0.85rem' }}>{m.photoEnvoyer}</label>
        <ChampPhoto id={`photo-${cle}`} langue={langue} />
        <label className="attenue" style={{ fontSize: '0.85rem', display: 'block', marginTop: '0.5rem' }}>{m.alt}<input name="alt" maxLength={300} style={PLEINE} /></label>
        <label className="attenue" style={{ fontSize: '0.85rem', display: 'block', marginTop: '0.5rem' }}>{m.photoDuSite}
          <select name="photo_du_site" defaultValue="" style={PLEINE}>
            <option value="">{article ? m.photoGarder : m.photoAucune}</option>
            {article?.photo ? <option value="-">{m.photoAucune}</option> : null}
            {photos.map(([nom, alt]) => <option key={nom} value={nom}>{nom} · {alt.slice(0, 80)}</option>)}
          </select>
        </label>
      </fieldset>
      <label>{m.champTexte}<textarea name="texte" required maxLength={60000} rows={18} defaultValue={article?.texte ?? ''} style={{ ...PLEINE, fontFamily: 'inherit', lineHeight: 1.6 }} /></label>
      <p className="attenue" style={{ margin: '-0.5rem 0 0', fontSize: '0.85rem' }}>{m.aideTexte}</p>
      <label>{m.champDescription}<textarea name="description" maxLength={300} rows={2} defaultValue={article?.description ?? ''} style={PLEINE} /></label>
      <div><button type="submit">{article ? m.enregistrer : m.publierLArticle}</button></div>
    </form>
  );
}

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const q = await searchParams;
  const { c, t, p } = await leProjet(id, 'articles', { contenu: true });
  const m = c.espace ? sansLaPlateforme(MOTS[c.langue], c.qui, c.langue) : MOTS[c.langue];
  if (!p.lu) return <main className="console"><h1>{m.titre}</h1><p role="alert">{t.erreur} {p.pourquoi}</p></main>;
  const f = await c.projets.fichiers(c.compte, id);
  const etat = f.lu ? lEtatDesArticles(f.valeur) : { page: null, articles: [], illisible: null };
  const photos = Object.entries(lireLesImages(f.lu ? f.valeur.get(CHEMIN_DES_IMAGES) : undefined))
    .filter(([, i]) => i?.sources?.length && !i.fournie?.video).map(([nom, i]) => [nom, i.fournie?.alt ?? i.alt] as const);
  const rubriques = [...new Set(etat.articles.flatMap((a) => (a.rubrique ? [a.rubrique] : [])))];
  const apercu = adresseDeLApp(id, 'apercu').replace(/\/$/, '');
  const message = q.fait ? `${m.fait[q.fait] ?? ''}${q.apercu ? m.apercu[q.apercu] ?? '' : ''}` : q.erreur ? `${m.erreurs[q.erreur] ?? q.erreur}${q.detail ? ` ${q.detail}` : ''}` : null;
  const date = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(c.langue === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <main className="console">
      <h1>{m.titre}</h1>
      <p className="attenue">{m.explication}</p>
      {message && <div className="carte" role={q.erreur ? 'alert' : 'status'}>{message}</div>}
      {q.cible && <AllerALaCible cible={q.cible} />}
      {etat.illisible && <div className="carte" role="alert">{m.illisible} {etat.illisible}</div>}
      {!etat.page ? <section className="carte"><p>{m.sansPage}</p></section> : (
        <>
          <section className="carte" id="nouvel-article">
            <details open={etat.articles.length === 0 || q.cible === 'nouvel-article'}>
              <summary><strong>{m.nouveau}</strong></summary>
              <Formulaire id={id} article={null} photos={photos} rubriques={rubriques} langue={c.langue} m={m} />
            </details>
          </section>
          {etat.articles.length === 0 ? <p className="attenue">{m.aucun}</p> : etat.articles.map((a) => (
            <section key={a.id} className="carte" id={`article-${a.id}`}>
              <details open={q.cible === `article-${a.id}` && Boolean(q.erreur)}>
                <summary>
                  <strong>{a.titre}</strong>
                  <span className="attenue"> · {date(a.date)}{a.rubrique ? ` · ${a.rubrique}` : ''}</span>
                </summary>
                <p style={{ margin: '0.5rem 0' }}><a href={`${apercu}${lAdresseDeLArticle(etat.page!, a.id)}`} target="_blank" rel="noreferrer">{m.voir}</a></p>
                <Formulaire id={id} article={a} photos={photos} rubriques={rubriques} langue={c.langue} m={m} />
                <details style={{ marginTop: '1rem' }}>
                  <summary className="attenue">{m.retirer}</summary>
                  <p className="attenue">{m.retirerDetail}</p>
                  <form action={retirerUnArticle.bind(null, id, a.id)}><button type="submit" className="discret">{m.confirmer}</button></form>
                </details>
              </details>
              {message && q.cible === `article-${a.id}` && <p role={q.erreur ? 'alert' : 'status'} style={{ margin: '0.5rem 0 0', fontWeight: 600 }}>{message}</p>}
            </section>
          ))}
        </>
      )}
    </main>
  );
}
