'use server';
/**
 * Le geste de l'écran « Commandes » (07/12) : expédier (avec une note de suivi), livrer ou annuler une commande. Le même
 * geste que celui de l'app (`faireUnGesteSurLaCommande`, `lib/vente/les-commandes.ts`) : la base fait la transition comme
 * le compte du propriétaire (la RLS, le rôle et l'état décident), puis l'acheteur est averti par courriel. Le propriétaire,
 * ou dans l'espace du client la personne qui a le droit `commandes`. Le paiement ne se fait jamais par un geste.
 */
import { redirect } from 'next/navigation';
import { laConsoleDuGeste } from '@/app/_partage/la-console';
import { lesCommandesReelles } from '@/app/_partage/la-vente-reelle';
import { faireUnGesteSurLaCommande } from '@/lib/vente/les-commandes';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const retour = (id: string, q: Record<string, string>): never => redirect(`/projets/${id}/commandes?${new URLSearchParams(q)}`);

export async function faireUnGeste(id: string, commande: string, geste: string, formulaire: FormData) {
  if (!ID.test(id) || !ID.test(commande) || !/^[a-z_]{1,40}$/.test(geste)) redirect('/projets');
  const { c, p } = await laConsoleDuGeste(id, `/projets/${id}/commandes`, 'commandes');
  if (!p.lu) return retour(id, { erreur: 'panne' });
  const note = String(formulaire.get('note') ?? '').slice(0, 500);
  const r = await faireUnGesteSurLaCommande(lesCommandesReelles(), id, c.compte, { id: commande, geste, note });
  if (r.statut !== 200) return retour(id, { erreur: 'geste', detail: String((r.corps as { error?: unknown }).error ?? r.statut).slice(0, 300) });
  const corps = r.corps as { etat?: string; averti?: boolean };
  console.log(`[commandes] ${id.slice(0, 8)} « ${geste} » sur ${commande.slice(0, 8)}`);
  return retour(id, { fait: corps.averti ? 'averti' : 'fait', etat: corps.etat ?? '' });
}
