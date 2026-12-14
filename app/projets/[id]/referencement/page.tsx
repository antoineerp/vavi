/**
 * /projets/<id>/referencement — le référencement du site, pour les moteurs de recherche et les assistants IA : ce que vavi
 * sert de lui-même, la note de chaque page publique (lue sur le build, `lib/seo/la-note`), ce qui la ferait monter, et la
 * balise Google Search Console du propriétaire. Demande d'Antoine du 25/11 (le SEO de constructor, repris).
 * Complété le 25/11 (« la console est bien moins fournie que constructor ») de ce que `ReferencementDeLApp` de
 * constructor-v13@32d18f3 tenait : « Être trouvé » (`lib/seo/etre-trouve.ts`), le nom, la description et l'éditeur du
 * site, le titre et la description de chaque page sur place, l'image de partage, le choix des robots d'IA, les visites
 * venues des moteurs et des assistants.
 */
import Link from 'next/link';
import { magasinS3 } from '@/lib/publication/le-magasin';
import { racineDuBuild } from '@/lib/publication/publier';
import { FICHIER_DE_DECOUVERTE, lireLaDecouverte, type Decouverte } from '@/lib/seo/la-decouverte';
import { DESCRIPTION, lesNotes, laNoteDuSite, TEXTE_MIN, TITRE, type Critere, type Point } from '@/lib/seo/la-note';
import { CHEMIN_DU_REFERENCEMENT, leReferencementStocke, lesRedirectionsEnTexte } from '@/lib/contenus/le-contenu';
import { CHEMIN_DES_IMAGES, lireLesImages } from '@/lib/images/la-banque';
import { leManifesteStocke } from '@/lib/projets/l-arbre-d-un-projet';
import { lesVisites } from '@/lib/formulaires/sur-supabase';
import { depuisLaRecherche } from '@/lib/formulaires/l-audience';
import { lesPassages, resumerLesPassages } from '@/lib/seo/les-passages-des-robots';
import { lesCoordonneesManquantes, pourEtreTrouve, type EtatDUnPas } from '@/lib/seo/etre-trouve';
import { adresseDeLApp } from '@/app/_partage/l-adresse-des-apps';
import { leDomaineDuProjet } from '@/lib/domaines/les-domaines';
import { reglerGoogle } from '../gestes';
import { deposerLImageDePartage, enregistrerLePartage, enregistrerLesRedirections, enregistrerLeReferencement, enregistrerLeSite } from '../contenu/gestes';
import { ApercuGoogle } from './l-apercu-google';
import { BoutonPhoto, ChampPhoto } from '@/app/_partage/le-champ-photo';
import { LAgentSeo } from './l-agent-seo';
import { lAgentEstActif, lesPropositions, lesReleves } from '@/lib/veille-seo/sur-supabase';
import { leSecretScelle } from '@/lib/projets/les-projets';
import { SECRET_DE_L_IA } from '@/lib/capacites/l-ia';
import { secretDuConnecteur } from '@/lib/connecteurs/les-connecteurs';
import { leProjet, ERREURS } from '../le-projet';
import { sansLaPlateforme } from '@/lib/projets/l-espace-du-client';

export const dynamic = 'force-dynamic';

const MOTS = {
  fr: {
    trouve: 'Être trouvé sur Google et les IA', chezGoogle: 'chez Google', ouvrir: 'Ouvrir',
    site: 'Le site', siteExplication: 'Ce que Google, les assistants IA et les mentions légales disent de votre site. Enregistrez : l’aperçu est rebâti, puis « Publier » le met en ligne.',
    nom: 'Nom du site', description: 'Ce que fait le site (une ou deux phrases)', editeur: 'Qui publie le site', editeurNom: 'Nom ou raison sociale', adresse: 'Adresse',
    telephone: 'Téléphone', courriel: 'Courriel', immatriculation: 'Immatriculation (SIRET…)', tva: 'N° de TVA intracommunautaire', horaires: 'Horaires (une ligne par plage)',
    pageTitre: 'Titre dans Google', pageDescription: 'Description dans Google', conseil: (n: number, max: number) => `${n}/${max} caractères conseillés`,
    enregistrerPages: 'Enregistrer les titres et descriptions',
    partage: 'Image de partage et assistants IA', image: 'L’image qui accompagne vos liens partagés', aucuneImage: 'Aucune', sansPhoto: 'Votre site n’a pas encore de photo : déposez la vôtre ci-dessous, ou demandez à Claude d’en poser.',
    deposee: 'Votre image déposée', deposer: 'Ou déposez votre image (JPEG, PNG ou WebP, 8 Mo au plus ; idéalement 1200 × 630)', deposerBouton: 'Déposer et utiliser cette image',
    resultat: 'Dans Google, à peu près :',
    cacher: 'Cacher cette page de Google (elle reste ouverte à qui a le lien)', cachee: 'cachée de Google',
    redirections: 'Redirections', redirectionsExplication: 'Une ancienne adresse de votre site, ou de votre ancien site, qui doit mener à une page d’aujourd’hui : une par ligne, l’ancienne puis la nouvelle. Google suit et garde le référencement acquis. Effectives après « Publier ».',
    redirectionsExemple: '/ancienne-page /nouvelle-page\n/tarifs.html /cours', enregistrerRedirections: 'Enregistrer les redirections',
    assistants: 'Les assistants IA (ChatGPT, Claude, Perplexity…) peuvent lire le site pour le citer avec son lien',
    entrainement: 'Les robots qui collectent pour entraîner des modèles d’IA peuvent lire le site', robotsMoteurs: 'Google et les autres moteurs de recherche ne sont jamais concernés.',
    enregistrerPartage: 'Enregistrer', depuis: 'Venus de la recherche (30 jours)', moteurs: 'depuis un moteur de recherche', depuisAssistants: 'depuis un assistant IA',
    fait: { site: 'Le site est enregistré.', referencement: 'Titres et descriptions enregistrés.', partage: 'Enregistré.', redirections: 'Redirections enregistrées.', seo: 'Proposition appliquée.', seo_ecartee: 'Proposition écartée.', seo_faite: 'Noté comme fait.', seo_regle: 'Agent SEO réglé.', seo_lance: 'L’agent est passé : ce qu’il a fait et trouvé est dans « Agent SEO ».' } as Record<string, string>,
    apercu: { a_jour: 'L’aperçu est à jour : publiez pour mettre en ligne.', build_rouge: 'L’aperçu n’a pas pu être rebâti : le changement est gardé, demandez à Claude de regarder.', rien_change: 'Rien n’a changé.' } as Record<string, string>,
    titre: 'Référencement (SEO)',
    servi: 'Ce que vavi fait pour chaque site, sans rien à régler',
    servis: ['Chaque page publique est pré-rendue : Google et les assistants IA la lisent sans JavaScript.', 'Plan du site (sitemap.xml) et robots.txt, à jour à chaque publication.',
      'llms.txt et llms-full.txt : le résumé et le texte du site, que lisent ChatGPT, Claude ou Perplexity pour le citer.', 'Adresse canonique et données structurées (schema.org) sur chaque page.',
      'L’aperçu n’est jamais référencé : seul le site en ligne l’est.'],
    voir: 'Voir',
    note: 'Note du site', pages: 'Note de chaque page publique', sansPages: 'Les pages publiques apparaissent ici après un premier aperçu construit.',
    lu: (enLigne: boolean, aPublier = false) => (enLigne ? `Lu sur le site en ligne.${aPublier ? ' Vos derniers changements n’y sont pas encore : publiez pour que la note les compte.' : ''}` : 'Lu sur l’aperçu : le site n’est pas encore en ligne.'),
    criteres: {
      titre: (m?: number) => `Titre de ${TITRE.min} à ${TITRE.max} caractères${m !== undefined ? ` (${m})` : ''}`,
      titre_unique: () => 'Titre propre à cette page',
      description: (m?: number) => `Description de ${DESCRIPTION.min} à ${DESCRIPTION.max} caractères${m !== undefined ? ` (${m})` : ''}`,
      texte: (m?: number) => `Au moins ${TEXTE_MIN} caractères de texte lisible${m !== undefined ? ` (${m})` : ''}`,
      image: () => 'Image de partage (réseaux sociaux, messageries)',
      editeur: () => 'Qui publie le site (nom, coordonnées) : utile à Google et aux IA',
    } as Record<Critere, (m?: number) => string>,
    gestes: {
      titre: 'Changez-le juste en dessous.', titre_unique: 'Changez-le juste en dessous.', description: 'Écrivez-la juste en dessous.',
      texte: 'Demandez à Claude d’écrire plus de contenu sur cette page.', image: 'Choisissez-la ou déposez-la dans « Image de partage » plus bas.', editeur: 'Remplissez « Qui publie le site » plus haut, puis publiez.',
    } as Record<Critere, string>,
    google: 'Google Search Console', googleExplication: 'Pour suivre vos positions et vos clics dans Google : ajoutez votre site dans Search Console (méthode « Balise HTML »), collez ici la balise qu’il affiche, enregistrez, puis cliquez sur « Valider » dans Search Console.',
    googlePose: 'Balise posée sur le site en ligne.', enregistrer: 'Enregistrer', googleSansBase: 'La balise Google arrive avec la prochaine mise à jour de la base.',
    lus: 'Lu par Google et les IA (30 jours)', lusAssistants: 'lectures par un assistant IA qui répond à quelqu’un', lusMoteurs: 'par un moteur de recherche', lusEntrainement: 'par un robot qui entraîne une IA',
    lusPages: 'Les pages que les assistants lisent le plus', lusAucun: 'Aucun passage compté pour l’instant. Le compte commence à la mise en ligne.',
    lusDernier: (j: string) => `dernier passage d’un assistant le ${j}`, lusNote: 'Chaque robot donne lui-même son nom : vavi le compte tel quel, sans vérifier d’où il vient.',
    googleFait: 'Balise enregistrée : elle est sur le site en ligne, sans republier.', visites: 'Les visites de votre site se suivent dans « Visites ».', modifier: 'Changer les titres et descriptions',
  },
  en: {
    trouve: 'Being found on Google and AI', chezGoogle: 'at Google', ouvrir: 'Open',
    site: 'The site', siteExplication: 'What Google, AI assistants and the legal notice say about your site. Save: the preview is rebuilt, then “Publish” puts it online.',
    nom: 'Site name', description: 'What the site does (one or two sentences)', editeur: 'Who publishes the site', editeurNom: 'Name or company name', adresse: 'Address',
    telephone: 'Phone', courriel: 'E-mail', immatriculation: 'Registration number', tva: 'EU VAT number', horaires: 'Opening hours (one line per range)',
    pageTitre: 'Title in Google', pageDescription: 'Description in Google', conseil: (n: number, max: number) => `${n}/${max} characters advised`,
    enregistrerPages: 'Save titles and descriptions',
    partage: 'Sharing image and AI assistants', image: 'The image that comes with your shared links', aucuneImage: 'None', sansPhoto: 'Your site has no photo yet: upload yours below, or ask Claude to add some.',
    deposee: 'Your uploaded image', deposer: 'Or upload your image (JPEG, PNG or WebP, 8 MB max; ideally 1200 × 630)', deposerBouton: 'Upload and use this image',
    resultat: 'In Google, roughly:',
    cacher: 'Hide this page from Google (it stays open to anyone with the link)', cachee: 'hidden from Google',
    redirections: 'Redirects', redirectionsExplication: 'An old address of your site, or of your former site, that should lead to a current page: one per line, the old one then the new one. Google follows and keeps the ranking earned. Effective after “Publish”.',
    redirectionsExemple: '/old-page /new-page\n/prices.html /classes', enregistrerRedirections: 'Save redirects',
    assistants: 'AI assistants (ChatGPT, Claude, Perplexity…) may read the site to cite it with its link',
    entrainement: 'Robots that collect data to train AI models may read the site', robotsMoteurs: 'Google and other search engines are never affected.',
    enregistrerPartage: 'Save', depuis: 'From search (30 days)', moteurs: 'from a search engine', depuisAssistants: 'from an AI assistant',
    fait: { site: 'The site is saved.', referencement: 'Titles and descriptions saved.', partage: 'Saved.', redirections: 'Redirects saved.', seo: 'Proposal applied.', seo_ecartee: 'Proposal dismissed.', seo_faite: 'Marked as done.', seo_regle: 'SEO agent updated.', seo_lance: 'The agent ran: what it did and found is under “SEO agent”.' } as Record<string, string>,
    apercu: { a_jour: 'The preview is up to date: publish to put it online.', build_rouge: 'The preview could not be rebuilt: the change is kept, ask Claude to look.', rien_change: 'Nothing changed.' } as Record<string, string>,
    titre: 'Search (SEO)',
    servi: 'What vavi does for every site, with nothing to set',
    servis: ['Every public page is pre-rendered: Google and AI assistants read it without JavaScript.', 'Sitemap (sitemap.xml) and robots.txt, updated at every publication.',
      'llms.txt and llms-full.txt: the site’s summary and text, which ChatGPT, Claude or Perplexity read to cite it.', 'Canonical address and structured data (schema.org) on every page.',
      'The preview is never indexed: only the live site is.'],
    voir: 'View',
    note: 'Site score', pages: 'Score of each public page', sansPages: 'Public pages appear here after a first preview is built.',
    lu: (enLigne: boolean, aPublier = false) => (enLigne ? `Read from the live site.${aPublier ? ' Your latest changes are not there yet: publish so the score counts them.' : ''}` : 'Read from the preview: the site is not online yet.'),
    criteres: {
      titre: (m?: number) => `Title of ${TITRE.min} to ${TITRE.max} characters${m !== undefined ? ` (${m})` : ''}`,
      titre_unique: () => 'Title unique to this page',
      description: (m?: number) => `Description of ${DESCRIPTION.min} to ${DESCRIPTION.max} characters${m !== undefined ? ` (${m})` : ''}`,
      texte: (m?: number) => `At least ${TEXTE_MIN} characters of readable text${m !== undefined ? ` (${m})` : ''}`,
      image: () => 'Sharing image (social networks, messaging apps)',
      editeur: () => 'Who publishes the site (name, contact): useful to Google and AI',
    } as Record<Critere, (m?: number) => string>,
    gestes: {
      titre: 'Change it just below.', titre_unique: 'Change it just below.', description: 'Write it just below.',
      texte: 'Ask Claude to write more content on this page.', image: 'Pick it in “Sharing image” below.', editeur: 'Fill in “Who publishes the site” above, then publish.',
    } as Record<Critere, string>,
    google: 'Google Search Console', googleExplication: 'To follow your positions and clicks in Google: add your site in Search Console (“HTML tag” method), paste the tag it shows here, save, then click “Verify” in Search Console.',
    googlePose: 'Tag set on the live site.', enregistrer: 'Save', googleSansBase: 'The Google tag comes with the next database update.',
    lus: 'Read by Google and AI (30 days)', lusAssistants: 'reads by an AI assistant answering someone', lusMoteurs: 'by a search engine', lusEntrainement: 'by a robot training an AI',
    lusPages: 'Pages AI assistants read most', lusAucun: 'No visit counted yet. Counting starts once the site is online.',
    lusDernier: (j: string) => `last read by an assistant on ${j}`, lusNote: 'Each robot gives its own name: vavi counts it as given, without checking where it comes from.',
    googleFait: 'Tag saved: it is on the live site, no need to publish again.', visites: 'Your site’s visits are in “Visits”.', modifier: 'Change titles and descriptions',
  },
} as const;

async function laDecouverte(projet: string, empreinte: string | null): Promise<Decouverte | null> {
  const magasin = magasinS3();
  if (!empreinte || !magasin.lu) return null;
  const o = await magasin.magasin.lire(`${racineDuBuild(projet, empreinte)}/${FICHIER_DE_DECOUVERTE}`).catch(() => 'absent' as const);
  return o === 'absent' ? null : lireLaDecouverte(o.octets.toString('utf8'));
}

const couleur = (note: number): string => (note >= 80 ? 'var(--vert)' : note >= 50 ? 'var(--accent)' : 'var(--alerte)');

function Ligne({ p, m }: { p: Point; m: (typeof MOTS)['fr' | 'en'] }) {
  return (
    <li style={{ display: 'block', border: 0, padding: '0.15rem 0' }}>
      <span aria-hidden="true" style={{ color: p.ok ? 'var(--vert)' : 'var(--alerte)', fontWeight: 700 }}>{p.ok ? '✓' : '✗'}</span>{' '}
      {m.criteres[p.critere](p.mesure)}{!p.ok && <span className="attenue"> · {m.gestes[p.critere]}</span>}
    </li>
  );
}

const MARQUE: Record<EtatDUnPas, { readonly signe: string; readonly teinte: string }> = {
  fait: { signe: '✓', teinte: 'var(--vert)' }, 'a-faire': { signe: '○', teinte: 'var(--alerte)' }, 'chez-google': { signe: '→', teinte: 'var(--accent)' },
};
const GRILLE = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '0.75rem' } as const;

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const q = await searchParams;
  const { c, t, p } = await leProjet(id, 'referencement', { droit: 'referencement' });
  const m = c.espace ? sansLaPlateforme(MOTS[c.langue], c.qui, c.langue) : MOTS[c.langue];
  const erreurs = c.espace ? sansLaPlateforme(ERREURS, c.qui, c.langue) : ERREURS;
  if (!p.lu) return <main className="console"><h1>{m.titre}</h1><p role="alert">{t.erreur} {erreurs.panne![c.langue]}</p></main>;
  const projet = p.valeur!;
  const enLigne = Boolean(projet.enLigneEmpreinte);
  const [d, f, reglages, visites] = await Promise.all([laDecouverte(id, projet.enLigneEmpreinte ?? projet.apercuEmpreinte), c.projets.fichiers(c.compte, id),
    c.projets.reglages(c.compte, id), lesVisites(c.base, id, 30)]);
  const passages = await lesPassages(c.base, id, 30);
  const lus = passages ? resumerLesPassages(passages) : null;
  const [seoActif, seoReleves, seoPropositions, cle, google] = await Promise.all([lAgentEstActif(c.base, id), lesReleves(c.base, id, 12),
    lesPropositions(c.base, id, ['a_valider']), leSecretScelle(c.base, id, SECRET_DE_L_IA),
    leSecretScelle(c.base, id, secretDuConnecteur('search_console'))]);
  const fichiers = f.lu ? f.valeur : new Map<string, string>();
  const ref = leReferencementStocke(fichiers.get(CHEMIN_DU_REFERENCEMENT));
  const lu = leManifesteStocke(fichiers.get('app.json'));
  const app = lu.lu ? lu.manifeste : null;
  const editeur = app?.editeur ?? {};
  const photos = Object.entries(lireLesImages(fichiers.get(CHEMIN_DES_IMAGES))).filter(([, i]) => i?.sources?.length)
    .map(([nom, i]) => ({ nom, alt: i.alt, vignette: i.sources[0]![1], partage: i.sources[i.sources.length - 1]![1] }));
  const deposee = ref.image && !photos.some((x) => x.partage === ref.image) ? ref.image : null;
  const notes = d ? lesNotes(d, { image: Boolean(ref.image) }) : [];
  const site = laNoteDuSite(notes);
  const branche = await leDomaineDuProjet(c.base, id);
  const domaineActif = branche.lu && Boolean(branche.valeur?.actifLe);
  const racine = !enLigne ? '' : domaineActif && branche.lu ? `https://${branche.valeur!.hote}` : adresseDeLApp(id, 'en_ligne').replace(/\/$/, '');
  const pagesPubliques = (d?.pages ?? []).map((x) => x.adresse);
  const pas = pourEtreTrouve({
    publie: enLigne && d !== null, adresse: racine, domaineActif, jetonGoogle: reglages.lu && Boolean(reglages.valeur.verificationGoogle),
    pages: pagesPubliques, pagesDecrites: (d?.pages ?? []).filter((x) => Boolean(ref.pages[x.adresse]?.description) || (x.description && x.description !== d!.description)).map((x) => x.adresse), imageDePartage: Boolean(ref.image),
    coordonneesManquantes: lesCoordonneesManquantes(editeur), adressePostale: Boolean(editeur.adresse), assistantsAutorises: ref.ia?.assistants !== false,
  });
  const recherche = visites.lu ? depuisLaRecherche(visites.valeur) : null;
  const message = q.fait === 'google' ? m.googleFait : q.fait ? `${m.fait[q.fait] ?? ''} ${q.apercu ? m.apercu[q.apercu] ?? '' : ''}`
    : q.erreur ? `${t.erreur} ${erreurs[q.erreur]?.[c.langue] ?? q.erreur}${q.detail ? ` ${q.detail}` : ''}` : null;
  return (
    <main className="console">
      <h1>{m.titre}</h1>
      {message && <div className="carte" role={q.erreur ? 'alert' : 'status'}>{message}</div>}

      <section className="carte">
        <h2>{m.trouve}</h2>
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {pas.map((x) => (
            <li key={x.id} style={{ display: 'flex', gap: '0.5rem', border: 0, padding: '0.3rem 0' }}>
              <span aria-hidden="true" style={{ width: '1rem', fontWeight: 700, color: MARQUE[x.etat].teinte }}>{MARQUE[x.etat].signe}</span>
              <span><strong>{x.titre}</strong>{x.etat === 'chez-google' && <span className="attenue"> ({m.chezGoogle})</span>}<br /><span className="attenue">{x.aide}</span>
                {x.lien && <> <a href={x.lien} target="_blank" rel="noreferrer">{m.ouvrir}</a></>}</span>
            </li>
          ))}
        </ul>
      </section>

      {!c.espace && (
        <LAgentSeo id={id} langue={c.langue} site={app?.nom ?? d?.nom ?? ''} actif={seoActif} enLigne={enLigne} cleIA={cle.lu && cle.valeur !== null}
          searchConsole={google.lu && google.valeur !== null} releves={seoReleves} propositions={seoPropositions} />
      )}

      {app && (
        <form action={enregistrerLeSite.bind(null, id)} className="carte" id="site">
          <h2>{m.site}</h2>
          <p className="attenue">{m.siteExplication}</p>
          <label htmlFor="nom">{m.nom}</label>
          <input id="nom" name="nom" required maxLength={120} defaultValue={app.nom} />
          <label htmlFor="description">{m.description}</label>
          <textarea id="description" name="description" rows={2} maxLength={400} defaultValue={app.description} />
          <h3>{m.editeur}</h3>
          <div style={GRILLE}>
            {([['editeur_nom', m.editeurNom, editeur.nom], ['editeur_adresse', m.adresse, editeur.adresse], ['editeur_telephone', m.telephone, editeur.telephone],
              ['editeur_courriel', m.courriel, editeur.courriel], ['editeur_immatriculation', m.immatriculation, editeur.immatriculation], ['editeur_tva', m.tva, editeur.tva]] as const).map(([n, l, v]) => (
              <div key={n}><label htmlFor={n}>{l}</label><input id={n} name={n} maxLength={300} defaultValue={v ?? ''} type={n === 'editeur_courriel' ? 'email' : n === 'editeur_telephone' ? 'tel' : 'text'} /></div>
            ))}
          </div>
          <label htmlFor="editeur_horaires">{m.horaires}</label>
          <textarea id="editeur_horaires" name="editeur_horaires" rows={3} defaultValue={(editeur.horaires ?? []).join('\n')} />
          <button type="submit">{m.enregistrer}</button>
        </form>
      )}

      <section className="carte" id="pages">
        <div className="entete" style={{ marginBottom: 0 }}>
          <h2>{m.pages}</h2>
          {site !== null && <strong style={{ fontSize: '1.4rem', color: couleur(site) }} aria-label={m.note}>{site}/100</strong>}
        </div>
        {notes.length === 0 ? <p className="attenue">{m.sansPages}</p> : (
          <form action={enregistrerLeReferencement.bind(null, id)}>
            <input type="hidden" name="retour" value="referencement" />
            <p className="attenue">{m.lu(enLigne, enLigne && projet.enLigneEmpreinte !== projet.apercuEmpreinte)}</p>
            {notes.map((n) => {
              const choisi = ref.pages[n.adresse] ?? {};
              return (
                <div key={n.adresse} style={{ borderTop: '1px solid var(--bord)', padding: '0.8rem 0' }}>
                  {/* INCIDENT 14/12 (La Beauté du Geste) : les champs étaient dans un bloc replié dès 4 pages ; Antoine ne les trouvait pas. */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
                    <span><strong>{n.titre || n.adresse}</strong> <span className="attenue">{n.adresse}{choisi.cachee ? ` · ${m.cachee}` : ''}</span></span>
                    <strong style={{ color: couleur(n.note) }}>{n.note}/100</strong>
                  </div>
                  <ul style={{ listStyle: 'none', padding: 0, margin: '0.4rem 0' }}>{n.points.filter((x) => !x.ok).map((x) => <Ligne key={x.critere} p={x} m={m} />)}</ul>
                  <input type="hidden" name="adresse" value={n.adresse} />
                  <label htmlFor={`titre:${n.adresse}`}>{m.pageTitre} <span className="attenue">({m.conseil(TITRE.min, TITRE.max)})</span></label>
                  <input id={`titre:${n.adresse}`} name={`titre:${n.adresse}`} maxLength={70} defaultValue={choisi.titre ?? ''} placeholder={n.titre} style={{ width: '100%' }} />
                  <label htmlFor={`description:${n.adresse}`}>{m.pageDescription} <span className="attenue">({m.conseil(DESCRIPTION.min, DESCRIPTION.max)})</span></label>
                  <textarea id={`description:${n.adresse}`} name={`description:${n.adresse}`} rows={2} maxLength={200} style={{ width: "100%" }} defaultValue={choisi.description ?? ''} placeholder={n.description} />
                  <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start', marginTop: '0.6rem' }}><input type="checkbox" name={`cachee:${n.adresse}`} value="oui" defaultChecked={choisi.cachee === true} /> {m.cacher}</label>
                  <ApercuGoogle adresse={n.adresse} racine={racine || adresseDeLApp(id, 'en_ligne').replace(/\/$/, '')} titre={n.titre} description={n.description} legende={m.resultat} />
                </div>
              );
            })}
            <button type="submit">{m.enregistrerPages}</button>
          </form>
        )}
      </section>

      <form action={enregistrerLePartage.bind(null, id)} className="carte" id="partage">
        <h2>{m.partage}</h2>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend>{m.image}</legend>
          {photos.length === 0 && !deposee ? <p className="attenue">{m.sansPhoto}</p> : (
            <div style={GRILLE}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}><input type="radio" name="image" value="aucune" defaultChecked={!ref.image} /> {m.aucuneImage}</label>
              {deposee && (
                <label style={{ display: 'block', cursor: 'pointer' }}>
                  <img src={deposee} alt="" style={{ width: '100%', aspectRatio: '1.91 / 1', objectFit: 'cover', borderRadius: 8 }} />
                  <span><input type="radio" name="image" value={deposee} defaultChecked /> {m.deposee}</span>
                </label>
              )}
              {photos.map((x) => (
                <label key={x.nom} style={{ display: 'block', cursor: 'pointer' }}>
                  <img src={x.vignette} alt={x.alt} style={{ width: '100%', aspectRatio: '1.91 / 1', objectFit: 'cover', borderRadius: 8 }} />
                  <span><input type="radio" name="image" value={x.partage} defaultChecked={ref.image === x.partage} /> {x.alt}</span>
                </label>
              ))}
            </div>
          )}
          <label htmlFor="photo-de-partage" style={{ marginTop: '0.8rem' }}>{m.deposer}</label>
          {message && q.cible === 'photo-de-partage' && <p role={q.erreur ? 'alert' : 'status'} style={{ fontWeight: 600 }}>{message}</p>}
          <ChampPhoto id="photo-de-partage" langue={c.langue} />
          <BoutonPhoto langue={c.langue} formAction={deposerLImageDePartage.bind(null, id)} className="discret petit">{m.deposerBouton}</BoutonPhoto>
        </fieldset>
        <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start', marginTop: '1rem' }}><input type="checkbox" name="assistants" value="oui" defaultChecked={ref.ia?.assistants !== false} /> {m.assistants}</label>
        <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start' }}><input type="checkbox" name="entrainement" value="oui" defaultChecked={ref.ia?.entrainement !== false} /> {m.entrainement}</label>
        <p className="attenue">{m.robotsMoteurs}</p>
        <button type="submit">{m.enregistrerPartage}</button>
      </form>

      <form action={enregistrerLesRedirections.bind(null, id)} className="carte" id="redirections">
        <h2>{m.redirections}</h2>
        <p className="attenue" style={{ marginTop: 0 }}>{m.redirectionsExplication}</p>
        <textarea name="redirections" aria-label={m.redirections} rows={4} style={{ width: '100%', fontFamily: 'ui-monospace, monospace' }} defaultValue={lesRedirectionsEnTexte(ref.redirections)} placeholder={m.redirectionsExemple} />
        <button type="submit">{m.enregistrerRedirections}</button>
      </form>

      <section className="carte">
        <h2>{m.servi}</h2>
        <ul style={{ paddingLeft: '1.1rem', margin: 0 }}>{m.servis.map((x) => <li key={x}>{x}</li>)}</ul>
        {racine && <p className="attenue" style={{ marginBottom: 0 }}>{m.voir} : {['sitemap.xml', 'robots.txt', 'llms.txt'].map((n, i) => <span key={n}>{i > 0 && ' · '}<a href={`${racine}/${n}`} target="_blank" rel="noreferrer">{n}</a></span>)}</p>}
      </section>

      <form action={reglerGoogle.bind(null, id)} className="carte" autoComplete="off">
        <label htmlFor="google">{m.google}</label>
        <p className="attenue" style={{ marginTop: 0 }}>{m.googleExplication} <a href="https://search.google.com/search-console" target="_blank" rel="noreferrer">search.google.com/search-console</a></p>
        {reglages.lu ? (
          <>
            <input id="google" name="google" maxLength={1000} defaultValue={reglages.valeur.verificationGoogle ?? ''} placeholder='<meta name="google-site-verification" content="…">' style={{ width: '100%' }} />
            {reglages.valeur.verificationGoogle && <p className="attenue">{m.googlePose}</p>}
            <button type="submit">{m.enregistrer}</button>
          </>
        ) : <p className="attenue">{m.googleSansBase}</p>}
      </form>

      <section className="carte">
        <h2>{m.depuis}</h2>
        {recherche === null ? <p className="attenue">{t.erreur}</p> : (
          <>
            <p style={{ margin: 0 }}><strong>{recherche.moteurs}</strong> {m.moteurs} · <strong>{recherche.assistants}</strong> {m.depuisAssistants}</p>
            {recherche.parAssistant.length > 0 && <p className="attenue">{recherche.parAssistant.map((x) => `${x.hote} : ${x.visites}`).join(' · ')}</p>}
          </>
        )}
        <p className="attenue" style={{ marginBottom: 0 }}><Link href={`/projets/${id}/visites`}>{m.visites}</Link></p>
      </section>

      <section className="carte">
        <h2>{m.lus}</h2>
        {lus === null ? <p className="attenue">{t.erreur}</p> : lus.total === 0 ? <p className="attenue">{m.lusAucun}</p> : (
          <>
            <p style={{ margin: 0 }}><strong>{lus.parFamille.assistant}</strong> {m.lusAssistants} · <strong>{lus.parFamille.moteur}</strong> {m.lusMoteurs} · <strong>{lus.parFamille.entrainement}</strong> {m.lusEntrainement}</p>
            <p className="attenue">{lus.parRobot.map((x) => `${x.robot} : ${x.nombre}`).join(' · ')}{lus.dernierPassage.assistant ? ` — ${m.lusDernier(lus.dernierPassage.assistant)}` : ''}</p>
            {lus.pagesLuesParLesAssistants.length > 0 && (
              <>
                <h3>{m.lusPages}</h3>
                <ul>{lus.pagesLuesParLesAssistants.map((x) => <li key={x.chemin}>{x.chemin} : {x.nombre}</li>)}</ul>
              </>
            )}
          </>
        )}
        <p className="attenue" style={{ marginBottom: 0 }}>{m.lusNote}</p>
      </section>
    </main>
  );
}
