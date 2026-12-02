/**
 * LES ADMINISTRATEURS DE VAVI — les comptes que l'hébergeur pose dans `VAVI_ADMINS` (des adresses ou des identifiants de
 * compte, séparés par des virgules ; liste vide : personne). PUR.
 *
 * Ici plutôt que dans `administration` (qui dépend des abonnements) : un administrateur publie sans offre, avec
 * l'offert « sans limite » (Antoine, 02/12 : « je ne dois rien payer puisque je suis le créateur de vavi »).
 */
export const VARIABLE_DES_ADMINISTRATEURS = 'VAVI_ADMINS';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const lesEntrees = (liste: string | undefined): string[] => (liste ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);

/** PURE — le compte est-il administrateur ? Une adresse ne compte que confirmée par Supabase. */
export function estAdministrateur(liste: string | undefined, personne: { readonly id: string; readonly courriel: string | null; readonly confirme: boolean }): boolean {
  return lesEntrees(liste).some((e) => (UUID.test(e) ? e === personne.id.toLowerCase() : personne.confirme && !!personne.courriel && e === personne.courriel.trim().toLowerCase()));
}

/** PURE — la liste nomme-t-elle au moins une adresse (il faut alors lire celle du compte pour décider) ? */
export const laListeNommeDesAdresses = (liste: string | undefined): boolean => lesEntrees(liste).some((e) => !UUID.test(e));
