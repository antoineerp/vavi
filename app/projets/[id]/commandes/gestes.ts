'use server';
/**
 * Le geste de l'écran « Commandes » (07/12) : expédier (avec une note de suivi), livrer ou annuler une commande. Le même
 * geste que celui de l'app (`faireUnGesteSurLaCommande`, `lib/vente/les-commandes.ts`) : la base fait la transition comme
 * le compte du propriétaire (la RLS, le rôle et l'état décident), puis l'acheteur est averti par courriel. Le propriétaire,
 * ou dans l'espace du client la personne qui a le droit `commandes`. Le paiement ne se fait jamais par un geste.
 */
import { redirect } from 'next/navigation';
import { laConsoleDuGeste } from '@/app/_partage/la-console';
import { leRemboursementReel, lesCommandesReelles } from '@/app/_partage/la-vente-reelle';
import { rembourserUneCommande } from '@/lib/vente/le-remboursement';
import { masquerUnAvis } from '@/lib/vente/les-avis';
import { laVenteReelle } from '@/app/_partage/la-vente-reelle';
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

/**
 * Rembourser une commande payée, en tout ou en partie (Antoine, 09/12) : Stripe rembourse sur le compte relié, la commande
 * le garde, l'acheteur est prévenu ; « remettre en stock » pour le reste entier. Le montant se saisit en unités (12,50).
 */
export async function rembourser(id: string, commande: string, formulaire: FormData) {
  if (!ID.test(id) || !ID.test(commande)) redirect('/projets');
  // De l'argent rendu : dans l'espace du client, le droit « Paiements » (PR 271), pas seulement « Commandes ».
  await laConsoleDuGeste(id, `/projets/${id}/commandes`, 'paiements');
  const saisi = String(formulaire.get('montant') ?? '').trim().replace(/\s/g, '').replace(',', '.');
  const centimes = saisi === '' ? undefined : Number.isFinite(Number(saisi)) ? Math.round(Number(saisi) * 100) : NaN;
  const r = await rembourserUneCommande(leRemboursementReel(), id, { id: commande, centimes, motif: String(formulaire.get('motif') ?? ''), restock: formulaire.get('restock') === 'oui' });
  if (r.statut !== 200) return retour(id, { erreur: 'geste', detail: String((r.corps as { error?: unknown }).error ?? r.statut).slice(0, 300) });
  console.log(`[commandes] ${id.slice(0, 8)} remboursement de ${String(r.corps.rembourse)} sur ${commande.slice(0, 8)}`);
  return retour(id, { fait: r.corps.averti ? 'rembourse-averti' : 'rembourse' });
}

/**
 * Masquer l'avis d'un acheteur, avec son motif, ou le remontrer (Antoine, 09/12 : des avis vérifiés, jamais inventés).
 * La boutique ne réécrit jamais un avis ; le site dit combien elle en a masqués.
 */
export async function masquerOuRemontrerUnAvis(id: string, commande: string, table: string, article: string, formulaire: FormData) {
  if (!ID.test(id) || !ID.test(commande) || !ID.test(article) || !/^[a-z][a-z0-9_]{0,62}$/.test(table)) redirect('/projets');
  await laConsoleDuGeste(id, `/projets/${id}/commandes`, 'commandes');
  const motif = formulaire.has('motif') ? String(formulaire.get('motif') ?? '').trim() : null;
  if (motif !== null && motif.length < 3) return retour(id, { erreur: 'geste', detail: 'un motif est demandé pour masquer un avis' });
  const ok = await masquerUnAvis(laVenteReelle(), id, { commande, table, id: article, motif });
  if (!ok) return retour(id, { erreur: 'geste', detail: 'cet avis ne se trouve plus sur la commande' });
  console.log(`[commandes] ${id.slice(0, 8)} avis ${motif ? 'masqué' : 'remontré'} sur ${commande.slice(0, 8)}`);
  return retour(id, { fait: motif ? 'avis-masque' : 'avis-remontre' });
}
