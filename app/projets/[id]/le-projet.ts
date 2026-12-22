/** Ce que chaque écran d'un projet lit d'abord : le compte connecté, le projet à lui, ses textes. */
import 'server-only';
import { notFound } from 'next/navigation';
import { laConsole, laConsoleDuContenu, laConsoleDuProjet } from '@/app/_partage/la-console';
import { TEXTES } from '@/app/_partage/textes';
import { sansLaPlateforme } from '@/lib/projets/l-espace-du-client';
import type { DroitDUnInvite } from '@/lib/projets/les-invites';

export const ID_DE_PROJET = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** `contenu`, `droit` : l'écran sert aussi une personne invitée au projet (`laConsoleDuContenu`, l'espace du client). */
export async function leProjet(id: string, ecran: string, o: { readonly contenu?: boolean; readonly droit?: Exclude<DroitDUnInvite, 'contenu' | 'publier'> } = {}) {
  if (!ID_DE_PROJET.test(id)) notFound();
  const suite = `/projets/${id}${ecran ? `/${ecran}` : ''}`;
  // L'écran sert aussi l'espace du client (`/manage` du site, 30/11) : le contenu, les visites, le référencement ; les
  // agents, le travail à valider, les clés (07/12).
  const c = o.contenu || o.droit ? await laConsoleDuContenu(id, suite, o.droit ?? 'contenu') : { ...(await laConsoleDuProjet(id, suite)), invite: false as const, espace: false as const, qui: null };
  const p = await c.projets.lire(c.compte, id);
  if (p.lu && !p.valeur) notFound();
  // Dans l'espace du client : ni vavi ni Claude dans les mots de l'écran.
  const t = c.espace ? sansLaPlateforme(TEXTES[c.langue], c.qui, c.langue) : TEXTES[c.langue];
  const date = (iso: string) => new Date(iso).toLocaleString(c.langue === 'fr' ? 'fr-FR' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  return { c, t, p, date };
}

/** Les refus de « Publier » que lève une offre : le geste devient « Choisir une offre pour publier » (vue d'ensemble, bouton flottant). */
export const REFUS_D_OFFRE: readonly string[] = ['aucune_offre', 'suspendu', 'nature', 'quota'];

/** Les erreurs que les gestes rendent par l'adresse (`?erreur=`). */
export const ERREURS: Record<string, { fr: string; en: string }> = {
  rien_a_publier: { fr: 'il n’y a pas encore d’aperçu.', en: 'there is no preview yet.' },
  build_rouge: { fr: 'l’aperçu n’est pas un build réussi.', en: 'the preview is not a successful build.' },
  conflit: { fr: 'le projet a changé pendant le retour ; réessayez.', en: 'the project changed meanwhile; try again.' },
  notes_changees: { fr: 'Claude a changé les notes pendant que vous les corrigiez ; voici les siennes, refaites votre correction.', en: 'Claude changed the notes while you edited them; here they are now, redo your edit.' },
  stripe_non_relie: { fr: 'vavi n’est pas encore relié à Stripe.', en: 'vavi is not connected to Stripe yet.' },
  stripe_refuse: { fr: 'Stripe a refusé d’ouvrir le compte ; réessayez, ou écrivez-nous.', en: 'Stripe refused to open the account; try again, or write to us.' },
  panne: { fr: 'vavi n’a pas répondu ; réessayez.', en: 'vavi did not answer; try again.' },
  mal_forme: { fr: 'à corriger :', en: 'to fix:' },
  chantier_ouvert: { fr: 'Claude travaille sur ce projet : réessayez quand il a fini.', en: 'Claude is working on this project: try again when it is done.' },
  aucune_offre: { fr: 'les 30 jours en ligne de l’essai gratuit ont déjà servi : choisissez une offre pour publier.', en: 'the free trial’s 30 days online are used: choose an offer to publish.' },
  suspendu: { fr: 'un paiement de votre abonnement manque : réglez-le pour publier.', en: 'a payment of your subscription is missing: settle it to publish.' },
  nature: { fr: 'votre offre publie des sites vitrines ; une boutique ou une app demande l’offre Boutique ou app.', en: 'your offer publishes showcase sites; a shop or an app needs the Shop or app offer.' },
  quota: { fr: 'votre offre a déjà tous ses projets en ligne : ajoutez-lui un projet.', en: 'your offer already has all its projects online: add a project to it.' },
  google_mal_forme: { fr: 'ce n’est pas une balise de vérification Google : collez la balise <meta> que Search Console affiche.', en: 'this is not a Google verification tag: paste the <meta> tag that Search Console shows.' },
  liaison_indisponible: { fr: 'collez d’abord votre client Google ci-dessous.', en: 'paste your Google client below first.' },
  client_mal_forme: { fr: 'le client n’est pas gardé :', en: 'the client is not saved:' },
  liaison_refusee: { fr: 'le compte n’est pas relié :', en: 'the account is not connected:' },
  connecteur_mal_forme: { fr: 'le connecteur n’est pas branché :', en: 'the connector is not plugged in:' },
  secret_d_un_connecteur: { fr: 'un nom qui commence par CONNECTEUR_ est celui d’un connecteur : branchez-le dans « Connecteurs ».', en: 'a name starting with CONNECTEUR_ belongs to a connector: plug it in under “Connectors”.' },
  secret_des_appels_entrants: { fr: 'WEBHOOK_CLE est la clé des appels entrants : vavi la crée dans l’écran « Agents ».', en: 'WEBHOOK_CLE is the incoming key: vavi makes it in the “Agents” screen.' },
  secret_d_un_calendrier: { fr: 'un nom qui commence par CALENDRIER_ est celui d’un calendrier : branchez-le dans « Synchroniser les calendriers ».', en: 'a name starting with CALENDRIER_ belongs to a calendar: plug it in under “Calendar sync”.' },
  courriel_mal_forme: { fr: 'cette adresse de courriel ne se lit pas.', en: 'this e-mail address cannot be read.' },
  secret_inconnu: { fr: 'ici, une clé se remplace seulement : celle-ci n’est pas posée.', en: 'here, a key can only be replaced: this one is not set.' },
  secret_mal_forme: { fr: 'le nom s’écrit en MAJUSCULES_ET_SOULIGNÉS, et la valeur ne peut pas être vide.', en: 'the name is UPPER_CASE_WITH_UNDERSCORES and the value cannot be empty.' },
};
