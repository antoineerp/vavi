/**
 * La mise en page d'un projet dans la console : la barre du compte (la même que partout), la barre du projet (le projet, son aperçu, « Gérer le contenu ») et le menu
 * latéral des écrans qui agissent (`la-navigation.ts`), comme le tableau de bord de constructor (Antoine, 25/11).
 */
import type { ReactNode } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { adressePubliqueDeLApp } from '@/app/_partage/l-adresse-des-apps';
import { lEspaceIci, laConsole, laConsoleDuContenu, laConsoleDuProjet } from '@/app/_partage/la-console';
import { redirect } from 'next/navigation';
import { MiseEnPageDeLEspace, leSiteDeLEspace } from '@/app/espace/la-mise-en-page';
import { TEXTES } from '@/app/_partage/textes';
import { BarreDuCompte } from '@/app/_partage/la-barre-du-compte';
import { Icone } from '@/app/_partage/les-icones';
import { lEtat, laTeinte } from '@/app/_partage/le-pilotage';
import { lEtatDesArticles } from '@/lib/contenus/les-articles';
import { leManifesteStocke } from '@/lib/projets/l-arbre-d-un-projet';
import { laBoutique } from '@/lib/vente/la-boutique';
import { BarreLaterale } from './la-barre-laterale';
import { laMarque, laMarqueSeMontre } from '@/lib/projets/la-marque';
import { lEtatDuCompte } from '@/lib/abonnements/l-abonnement';
import { lesAbonnementsReels } from '@/app/_partage/les-abonnements-reels';
import { leMenu } from './la-navigation';
import { lesComptesDeLApp } from '@/lib/comptes-a-creer/les-besoins';
import { lEtatDeLaMiseEnLigne } from '@/lib/projets/la-mise-en-ligne';
import { leDroitDePublier } from '@/lib/abonnements/l-abonnement';
import { publier } from './gestes';
import { REFUS_D_OFFRE } from './le-projet';
import { PublierFlottant } from './publier-flottant';
import { ResterAJour } from './rester-a-jour';
import { lEtatDuProjetEnUneLigne } from './l-etat-de-la-page';

export const dynamic = 'force-dynamic';

/** Dans l'espace du client (`/manage` du site) : le nom et le logo du site à l'onglet, jamais vavi. */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const e = await lEspaceIci();
  if (!e) return {};
  const s = await leSiteDeLEspace(e.projet, null);
  return { title: s?.nom ?? '', description: '', icons: { icon: s?.logo ?? 'data:,' }, robots: { index: false, follow: false } };
}

export default async function MiseEnPage({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) notFound();
  // L'espace du client, à l'hôte du site (30/11) : sa mise en page à lui ; l'écran vérifie ses droits.
  const e = await lEspaceIci();
  if (e) {
    if (e.projet !== id) notFound();
    if (!e.courriel) redirect(`/espace/${id}`);
    const { lEcranDeLEspace } = await import('@/lib/projets/l-espace-du-client');
    const ici = lEcranDeLEspace((await import('next/headers').then((h) => h.headers())).get('x-vavi-ecran') ?? '') ?? '';
    return <MiseEnPageDeLEspace projet={id} courriel={e.courriel} ici={ici}>{children}</MiseEnPageDeLEspace>;
  }
  const moi = await laConsoleDuProjet(id, `/projets/${id}`);
  const lePropre = await moi.projets.lire(moi.compte, id);
  // Une personne invitée au projet (30/11) : la mise en page au nom du propriétaire, et « Gérer le contenu » seul au menu.
  const c = lePropre.lu && !lePropre.valeur ? await laConsoleDuContenu(id, `/projets/${id}/gerer`) : { ...moi, invite: false as const };
  const t = TEXTES[c.langue];
  const [p, f] = await Promise.all([c.invite ? c.projets.lire(c.compte, id) : lePropre, c.projets.fichiers(c.compte, id)]);
  if (p.lu && !p.valeur) notFound();
  const m = f.lu ? leManifesteStocke(f.valeur.get('app.json')) : null;
  const vend = m?.lu ? laBoutique(m.manifeste) !== null : false;
  // « Utilisateurs » sert dès que l'app a des comptes, le propriétaire seul compris (Antoine, 27/11 : la gestion des
  // identifiants avait disparu d'une app personnelle, qui n'a que son rôle). Un site vitrine, sans rôle, n'en a pas.
  const comptes = m?.lu ? m.manifeste.roles.length > 0 : false;
  const donnees = m?.lu ? m.manifeste.tables.length > 0 : false;
  const planning = m?.lu ? m.manifeste.tables.some((x) => x.periode) : false;
  const calendriers = m?.lu ? m.manifeste.tables.some((x) => x.periode?.exclusive) : false;
  const agents = m?.lu ? m.manifeste.agents.length > 0 : false;
  // « À valider » dès qu'un message peut partir de l'app : ses agents, ses courriels, ses SMS (29/11).
  const demarchage = m?.lu ? agents || Boolean(m.manifeste.fonctions.courriel || m.manifeste.fonctions.sms) : false;
  // « Services extérieurs » dès que l'app demande un compte chez un autre service (Antoine, 04/12).
  const servicesExterieurs = m?.lu && f.lu ? lesComptesDeLApp({ manifeste: m.manifeste, fichiers: f.valeur, secrets: new Set(), stripeRelie: null, langue: c.langue }).length > 0 : false;
  // « Articles » dès qu'une page sert les articles du blog (Antoine, 22/12).
  const articles = f.lu ? lEtatDesArticles(f.valeur).page !== null : false;
  const projet = p.lu ? p.valeur : null;
  // La marque blanche (30/11) : l'invité d'une agence voit son nom, pas vavi.
  const marque = c.invite ? await Promise.all([laMarque(c.base, c.compte), lEtatDuCompte(lesAbonnementsReels(), c.compte)])
    .then(([n, e]) => (n.lu && n.valeur && e.lu && laMarqueSeMontre(e.valeur) ? n.valeur : null), () => null) : null;
  const etat = projet ? lEtat(projet) : null;
  // « PUBLIER » SUR TOUS LES ÉCRANS (Antoine, 14/12) : l'état et le droit de la vue d'ensemble, lus ici une fois.
  const aPublier = projet && !c.invite && lEtatDeLaMiseEnLigne(projet) === 'a_publier';
  const droit = aPublier ? await leDroitDePublier(lesAbonnementsReels(), c.compte, id, m?.lu ? m.manifeste : null).catch(() => null) : null;
  const refusDOffre = droit?.lu && !droit.valeur.permis && REFUS_D_OFFRE.includes(droit.valeur.pourquoi);
  const NOMS_D_ETAT = { fr: { en_ligne: 'En ligne', a_publier: 'Changements à publier', apercu: 'Aperçu, pas encore en ligne', vide: 'Pas encore d’aperçu' }, en: { en_ligne: 'Online', a_publier: 'Changes to publish', apercu: 'Preview, not online yet', vide: 'No preview yet' } }[c.langue];
  return (
    <div className="coquille projet">
      <BarreDuCompte langue={c.langue} courriel={c.courriel} ici="projets" marque={marque}>
        <BarreLaterale id={id} menu={c.invite ? [{ titre: c.langue === 'fr' ? 'Projet' : 'Project', ecrans: [{ ecran: 'gerer', nom: c.langue === 'fr' ? 'Gérer le contenu' : 'Manage content' }, ...(articles ? [{ ecran: 'articles' as const, nom: 'Articles' }] : [])] }] : leMenu(c.langue, { vend, comptes, donnees, planning, calendriers, agents, demarchage, servicesExterieurs, articles })} />
      </BarreDuCompte>
      <div className="pilote">
        <header className="bandeau-projet" style={{ ['--teinte' as string]: laTeinte(id) }}>
          <Link href="/projets" className="bandeau-retour" aria-label={t.retour} title={t.retour}><Icone nom="retour" /></Link>
          <span className="bandeau-initiale" aria-hidden="true">{[...(projet?.nom ?? '·').trim()][0]?.toUpperCase() ?? '·'}</span>
          <div className="bandeau-titre">
            <strong className="projet-nom">{projet?.nom ?? '…'}</strong>
            {projet && etat && <span className="bandeau-etat"><span className={`diode ${etat}`} aria-hidden="true" />{NOMS_D_ETAT[etat]}<span className="mono attenue">· v{projet.version}</span></span>}
          </div>
          <span className="projet-haut-droite">
            {projet?.apercuEmpreinte && !c.invite && <a className="bouton discret petit" href={`/projets/${id}/entrer`} target="_blank" rel="noreferrer"><Icone nom="oeil" taille={16} />{t.voirLApercu}</a>}
            {projet?.enLigneEmpreinte && <a className="bouton discret petit" href={await adressePubliqueDeLApp(id)} target="_blank" rel="noreferrer"><Icone nom="globe" taille={16} />{t.voirLeSite}</a>}
            <Link className="bouton pastille petit" href={`/projets/${id}/gerer`}>{c.langue === 'fr' ? 'Gérer le contenu' : 'Manage content'}</Link>
          </span>
        </header>
        {children}
        {/* Chaque écran suit ce que Claude fait au projet : « Publier » paraît sans recharger (Antoine, 02/12 et 14/12). */}
        {projet && !c.invite && <ResterAJour id={id} etat={lEtatDuProjetEnUneLigne(projet)} />}
        {aPublier && <PublierFlottant publier={publier.bind(null, id)} offre={refusDOffre ? `/abonnement?projet=${id}#offres` : null}
          t={{ aPublier: t.aPublier, publier: t.publier, enCours: c.langue === 'fr' ? 'Mise en ligne…' : 'Publishing…', offre: c.langue === 'fr' ? 'Choisir une offre pour publier' : 'Choose a plan to publish' }} />}
      </div>
    </div>
  );
}
