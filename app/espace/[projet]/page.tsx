/**
 * L'entrée de l'espace du client, à l'adresse du site suivie de `/manage` (`lib/projets/l-espace-du-client.ts`, 30/11) :
 * sans session, l'adresse à laquelle recevoir un lien ; avec, les écrans que le propriétaire a ouverts à cette personne,
 * la mise en ligne si elle en a le droit, et les écrans de gestion de l'app quand le site en a (sa porte, `/connexion`).
 */
import { notFound } from 'next/navigation';
import { lEspaceIci } from '@/app/_partage/la-console';
import { laLangue } from '@/app/_partage/la-langue';
import { desEcransDerriereUnCompte } from '@/lib/projets/l-espace-du-client';
import { projetsSurSupabase } from '@/lib/projets/les-projets';
import { MiseEnPageDeLEspace, leSiteDeLEspace, lesEcransOuverts } from '../la-mise-en-page';
import { demanderLeLien } from './gestes';
import { publier } from '@/app/projets/[id]/gestes';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ projet: string }> }) {
  const { projet } = await params;
  const s = await leSiteDeLEspace(projet, null);
  return { title: s?.nom ?? '', description: '', icons: { icon: s?.logo ?? 'data:,' }, robots: { index: false, follow: false } };
}

const MOTS = {
  fr: {
    entrer: 'Gérer', explication: 'Saisissez votre adresse : si elle a accès à cet espace, vous recevez un lien pour entrer, sans mot de passe.',
    courriel: 'Votre adresse de courriel', recevoir: 'Recevoir le lien',
    fait: { lien: 'Si cette adresse a accès à cet espace, un lien vient de partir : ouvrez-le depuis ce navigateur.', publie: 'Le site est en ligne avec vos changements.' } as Record<string, string>,
    erreurs: { adresse: 'Cette adresse ne se lit pas.', lien: 'Ce lien n’est plus valable : demandez-en un nouveau.', panne: 'Le lien n’a pas pu partir : réessayez plus tard.', autre: 'Cela n’a pas pu se faire : demandez à la personne qui gère le site.' } as Record<string, string>,
    bienvenue: 'Votre espace', que: 'Ce que vous pouvez faire ici :',
    ecrans: { contenu: ['Textes et photos', 'Cliquez sur un texte ou une photo du site pour le changer.'], visites: ['Visites', 'Combien de personnes viennent, d’où, et quelles pages elles lisent.'], referencement: ['Référencement', 'Le titre et la description de chaque page sur Google.'],
      messages: ['Messages', 'Les messages laissés par les formulaires du site : les lire, y répondre, trier le spam.'], donnees: ['Données', 'Les fiches du site (produits, prix, réservations…) : ajouter, modifier, supprimer, avec une corbeille.'],
      planning: ['Planning', 'Les réservations jour par jour.'], commandes: ['Commandes', 'Les commandes de la boutique : payées, à expédier, livrées ; expédier, livrer ou annuler.'], utilisateurs: ['Comptes', 'Les personnes inscrites sur le site : inviter, changer un rôle, déconnecter.'],
      valider: ['À valider', 'Ce que les agents du site ont préparé (lettre d’information, relance…) : relisez, corrigez, puis envoyez ou écartez.'], agents: ['Agents', 'Mettre un agent en pause, le lancer, suivre ce qu’il consomme et fixer un plafond.'],
      cles: ['Clés', 'Remplacer une clé du site quand vous en changez (IA, e-mails, SMS) : l’ancienne n’est jamais affichée.'], connecteurs: ['Connecteurs', 'Remplacer la clé d’un logiciel que le site appelle.'] } as Record<string, readonly [string, string]>,
    publier: 'Mettre en ligne', publierExplication: 'Vos changements se voient d’abord dans l’aperçu ; ce bouton les met sur le site.',
    autres: 'Écrans de gestion du site', autresExplication: 'Les écrans du site lui-même (réservations, commandes…), avec votre compte sur le site.', ouvrir: 'Ouvrir',
    rien: 'Aucun écran ne vous est encore ouvert ici : demandez à la personne qui gère le site.',
  },
  en: {
    entrer: 'Manage', explication: 'Enter your address: if it has access to this space, you get a link to sign in, with no password.',
    courriel: 'Your e-mail address', recevoir: 'Get the link',
    fait: { lien: 'If this address has access to this space, a link is on its way: open it in this browser.', publie: 'The site is online with your changes.' } as Record<string, string>,
    erreurs: { adresse: 'This address cannot be read.', lien: 'This link is no longer valid: ask for a new one.', panne: 'The link could not be sent: try again later.', autre: 'This could not be done: ask the person who manages the site.' } as Record<string, string>,
    bienvenue: 'Your space', que: 'What you can do here:',
    ecrans: { contenu: ['Texts and photos', 'Click a text or a photo of the site to change it.'], visites: ['Visits', 'How many people come, from where, and which pages they read.'], referencement: ['Search (SEO)', 'Each page’s title and description on Google.'],
      messages: ['Messages', 'Messages left through the site’s forms: read them, answer, sort the spam.'], donnees: ['Data', 'The site’s records (products, prices, bookings…): add, edit, delete, with a bin.'],
      planning: ['Schedule', 'Bookings day by day.'], commandes: ['Orders', 'The shop’s orders: paid, to ship, delivered; ship, deliver or cancel.'], utilisateurs: ['Accounts', 'People registered on the site: invite, change a role, sign out.'],
      valider: ['To approve', 'What the site’s agents prepared (newsletter, follow-up…): read, edit, then send or set aside.'], agents: ['Agents', 'Pause an agent, run it, follow what it uses and set a cap.'],
      cles: ['Keys', 'Replace one of the site’s keys when you change it (AI, emails, text messages): the old one is never shown.'], connecteurs: ['Connectors', 'Replace the key of a software the site calls.'] } as Record<string, readonly [string, string]>,
    publier: 'Put online', publierExplication: 'Your changes show in the preview first; this button puts them on the site.',
    autres: 'The site’s own screens', autresExplication: 'The site’s own screens (bookings, orders…), with your account on the site.', ouvrir: 'Open',
    rien: 'No screen is open to you here yet: ask the person who manages the site.',
  },
} as const;

export default async function Page({ params, searchParams }: { params: Promise<{ projet: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { projet } = await params;
  const q = await searchParams;
  const e = await lEspaceIci();
  // Servie à l'hôte du site seulement (le middleware y réécrit `/manage`) ; à la console, rien.
  if (!e || e.projet !== projet) notFound();
  const m = MOTS[await laLangue()];
  const message = q.fait ? m.fait[q.fait] : q.erreur ? m.erreurs[q.erreur] ?? m.erreurs.autre : null;
  if (!e.courriel) {
    return (
      <MiseEnPageDeLEspace projet={projet} courriel={null} ici="">
        <main className="console" style={{ maxWidth: 480, margin: '0 auto' }}>
          <h1>{m.entrer}</h1>
          {message && <div className="carte" role={q.erreur ? 'alert' : 'status'}>{message}</div>}
          <form action={demanderLeLien.bind(null, projet)} className="carte">
            <p className="attenue" style={{ marginTop: 0 }}>{m.explication}</p>
            <label htmlFor="courriel">{m.courriel}</label>
            <input id="courriel" name="courriel" type="email" autoComplete="email" required maxLength={254} style={{ width: '100%' }} />
            <button type="submit" style={{ marginTop: '0.75rem' }}>{m.recevoir}</button>
          </form>
        </main>
      </MiseEnPageDeLEspace>
    );
  }
  const s = await leSiteDeLEspace(projet, e.courriel);
  const droits = (s?.droits?.droits ?? []) as readonly string[];
  const f = s ? await projetsSurSupabase(s.base).fichiers(s.proprietaire, projet) : null;
  // Les écrans de l'app elle-même (derrière un compte de l'app) : sa porte, à la même adresse.
  const ecransDeLApp = f?.lu ? desEcransDerriereUnCompte(f.valeur) : false;
  const ouverts = lesEcransOuverts(droits, s?.sert ?? undefined);
  return (
    <MiseEnPageDeLEspace projet={projet} courriel={e.courriel} ici="">
      <main className="console" style={{ maxWidth: 900, margin: '0 auto' }}>
        <h1>{m.bienvenue}</h1>
        {message && <div className="carte" role={q.erreur ? 'alert' : 'status'}>{message}</div>}
        {ouverts.length === 0 && !droits.includes('publier') ? <p className="attenue">{m.rien}</p> : <p className="attenue">{m.que}</p>}
        <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
          {ouverts.map((d) => (
            <a key={d} href={`/manage/${d}`} className="carte" style={{ textDecoration: 'none', color: 'inherit', margin: 0 }}>
              <h2 style={{ marginTop: 0 }}>{m.ecrans[d]![0]}</h2><p className="attenue" style={{ marginBottom: 0 }}>{m.ecrans[d]![1]}</p>
            </a>
          ))}
        </div>
        {droits.includes('publier') && (
          <form action={publier.bind(null, projet)} className="carte" style={{ marginTop: '1rem' }}>
            <h2 style={{ marginTop: 0 }}>{m.publier}</h2>
            <p className="attenue">{m.publierExplication}</p>
            <button type="submit">{m.publier}</button>
          </form>
        )}
        {ecransDeLApp && (
          <section className="carte" style={{ marginTop: '1rem' }}>
            <h2 style={{ marginTop: 0 }}>{m.autres}</h2>
            <p className="attenue">{m.autresExplication}</p>
            <a className="bouton discret" href="/connexion">{m.ouvrir}</a>
          </section>
        )}
      </main>
    </MiseEnPageDeLEspace>
  );
}
