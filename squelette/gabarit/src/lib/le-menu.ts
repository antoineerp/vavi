/**
 * Un menu d'UNE entrée ne mène qu'à la page où l'on est : il n'en est pas un (Antoine, 25/11 : « une page hello, et un menu
 * créé pour une seule page »). Il est vide, et le chrome n'affiche que la marque. L'accueil de la VITRINE n'y est jamais :
 * la marque y mène (Antoine, 25/11 : « pas besoin du lien Accueil si on clique sur le logo »). Un écran de TRAVAIL à « / »
 * reste au menu : c'est un écran comme un autre, nommé par son titre (INCIDENT 25/11, « Cap Équipage » : la liste des
 * séjours, écran principal, avait disparu du menu de l'app). PURE.
 */
export const unMenuSeulementSIlChoisit = <T extends { readonly vers: string; readonly surface?: 'public' | 'travail' },>(entrees: readonly T[]): readonly T[] =>
  (entrees.length < 2 ? [] : entrees.filter((e) => e.vers !== '/' || e.surface === 'travail'));

/**
 * Le site offre-t-il d'entrer par un compte ? Seulement si une page demande un compte, ou si une personne peut obtenir un
 * rôle seule (en s'inscrivant, en l'achetant), ou si l'app vend (ses acheteurs ont un compte) : un site vitrine dont seul le propriétaire a un rôle (il reçoit les envois
 * de ses visiteurs, et gère tout depuis la console vavi) n'affiche pas « Se connecter » (Antoine, 26/11). La page de
 * connexion reste servie à son adresse. PURE.
 */
export const onEntreParUnCompte = (pages: readonly { readonly acces: { readonly nature: string } }[], roles: readonly { readonly obtenu: string }[], vend: boolean): boolean =>
  vend || (roles.length > 0 && (pages.some((p) => p.acces.nature !== 'public') || roles.some((r) => r.obtenu === 'inscription' || r.obtenu === 'paiement')));

/**
 * Les visiteurs du site ont-ils un compte à eux ? Seulement si un rôle s'obtient seul (inscription, paiement) ou se donne
 * à un client (son espace). Sinon, les comptes ne sont que ceux du propriétaire et de son équipe : ils entrent par
 * l'administration (`/manage`), et le site public ne montre aucun « Se connecter » (Antoine, 30/11 : « cette page devait
 * être sur une adresse différente se terminant par /manage »).
 *
 * Une app qui VEND (`vend` : `fonctions.panier`) a des visiteurs à compte : qui achète crée le sien à la porte, au courriel de
 * sa commande, et y retrouve ses commandes (« Mon compte », `les-commandes.ts`). INCIDENT 04/12 (Antoine, OneBotBike repris dans vavi :
 * « on ne voit pas le bouton de connexion ») : une boutique dont le seul rôle est le propriétaire n'avait ni « Se
 * connecter » dans l'en-tête, ni « Créer un compte » à la porte ; ses acheteurs ne pouvaient pas suivre leur commande.
 * Ce qu'elle remplace : la seule lecture des rôles. PURE.
 */
export const lesVisiteursOntUnCompte = (roles: readonly { readonly obtenu: string; readonly client?: boolean }[], vend: boolean): boolean =>
  vend || roles.some((r) => r.obtenu === 'inscription' || r.obtenu === 'paiement' || r.client === true);
