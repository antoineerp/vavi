/**
 * LE REMBOURSEMENT D'UNE COMMANDE, DEPUIS LA CONSOLE (Antoine, 09/12 : combler les manques face à Shopify). Qui gère la
 * boutique rembourse une commande payée, en tout ou en partie, sans ouvrir Stripe : vavi demande le remboursement à Stripe
 * sur le compte relié du propriétaire (le paiement direct : l'argent part de chez lui), l'inscrit sur la commande
 * (`vente_remboursements`, une fois par remboursement Stripe), remet les articles en stock s'il le demande pour un
 * remboursement du reste entier, et prévient l'acheteur par courriel. Jamais plus que ce qui a été payé ; une commande non
 * payée ne se rembourse pas.
 *
 * Ce qu'il remplace : la phrase de l'écran « Commandes » qui renvoyait au tableau de bord Stripe.
 * Ce module ne lit ni le réseau ni les secrets lui-même : ses dépendances le font, l'écran les branche.
 */
import { lireLeManifeste } from '@/lib/backend/app/manifeste';
import { schemaDuProjet } from '@/lib/relais/le-schema-d-une-app';
import { laBoutique } from './la-boutique';
import { enDevise } from './la-facture';
import { rembourserUnPaiement } from './stripe';
import type { DependancesDeLaVente } from './la-vente';

export type DependancesDuRemboursement = Pick<DependancesDeLaVente, 'rpc' | 'leProjet' | 'leCompte' | 'stripe' | 'journal'> & {
  /** Le courrier de la plateforme ; `null` : il n'est pas configuré. `false` : le courriel n'est pas parti. */
  readonly courrier: ((m: { readonly a: string; readonly sujet: string; readonly texte: string }) => Promise<boolean>) | null;
};
export type Reponse = { readonly statut: number; readonly corps: Record<string, unknown> };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Les états d'une commande payée : elle se rembourse (une commande annulée après paiement aussi). */
export const ETATS_REMBOURSABLES: readonly string[] = ['payee', 'expediee', 'livree', 'annulee'];

interface RemboursementInscrit { readonly centimes?: unknown }
/** Ce qui a déjà été rendu, et ce qui reste à rendre, d'une commande lue. PURE. */
export function ceQuiResteARembourser(c: Readonly<Record<string, unknown>>): { readonly deja: number; readonly reste: number } {
  const liste = Array.isArray(c.vente_remboursements) ? c.vente_remboursements as RemboursementInscrit[] : [];
  const deja = liste.reduce((t, r) => t + (typeof r.centimes === 'number' ? r.centimes : 0), 0);
  const montant = typeof c.vente_montant_centimes === 'number' ? c.vente_montant_centimes : 0;
  return { deja, reste: Math.max(0, montant - deja) };
}

const AVIS = {
  fr: { sujet: (b: string) => `${b} — votre remboursement`, texte: (b: string, n: string, m: string, motif: string) =>
    `Bonjour,\n\n${b} vous rembourse ${m} sur votre commande ${n}. Le montant revient sur le moyen de paiement utilisé, en général sous 5 à 10 jours.${motif ? `\n\n${motif}` : ''}\n\nCe courriel vous est envoyé par ${b}.` },
  en: { sujet: (b: string) => `${b} — your refund`, texte: (b: string, n: string, m: string, motif: string) =>
    `Hello,\n\n${b} is refunding ${m} on your order ${n}. The amount goes back to the payment method you used, usually within 5 to 10 days.${motif ? `\n\n${motif}` : ''}\n\nThis email is sent on behalf of ${b}.` },
} as const;

/**
 * `{ id, centimes?, motif?, restock? }` : la commande, le montant à rendre (absent : tout le reste), un mot pour
 * l'acheteur, et la remise en stock des articles (seulement pour le reste entier).
 */
export async function rembourserUneCommande(d: DependancesDuRemboursement, projet: string, corps: Record<string, unknown>): Promise<Reponse> {
  const non = (statut: number, error: string): Reponse => ({ statut, corps: { error } });
  const schema = schemaDuProjet(projet);
  const commande = typeof corps.id === 'string' && ID.test(corps.id) ? corps.id : null;
  if (!schema || !commande) return non(400, 'la commande');
  const p = await d.leProjet(projet);
  if (!p.lu) return non(503, 'try again in a moment');
  let json: unknown = null;
  try { json = JSON.parse(p.valeur?.appJson ?? 'null'); } catch { json = null; }
  const m = lireLeManifeste(json);
  const b = m.ok ? laBoutique(m.manifeste) : null;
  if (!b) return non(404, 'this app does not sell');
  const fr = b.langue === 'fr';
  const lue = await d.rpc('app_lire_une_commande', { p_schema: schema, p_id: commande });
  const c = (lue.data ?? null) as Record<string, unknown> | null;
  if (lue.error) return non(503, 'try again in a moment');
  if (!c) return non(404, fr ? 'Cette commande n’existe pas.' : 'This order does not exist.');
  if (!ETATS_REMBOURSABLES.includes(String(c.etat)) || typeof c.vente_session !== 'string' || !c.vente_session) {
    return non(409, fr ? 'Cette commande n’a pas été payée : il n’y a rien à rembourser.' : 'This order was not paid: there is nothing to refund.');
  }
  const { deja, reste } = ceQuiResteARembourser(c);
  const demande = corps.centimes === undefined || corps.centimes === null || corps.centimes === '' ? reste : Number(corps.centimes);
  if (!Number.isInteger(demande) || demande <= 0 || demande > reste) {
    const montant = enDevise(b.langue, b.devise)(reste);
    return non(400, reste === 0 ? (fr ? 'Cette commande est déjà entièrement remboursée.' : 'This order is already fully refunded.')
      : (fr ? `Le montant va de 0,01 à ${montant}.` : `The amount is from 0.01 to ${montant}.`));
  }
  const compte = await d.leCompte(projet);
  if (!compte) return non(409, fr ? 'Le compte Stripe de la boutique n’est pas relié : reliez-le dans « Encaisser ».' : 'The shop’s Stripe account is not linked: link it in “Payments”.');
  const motif = typeof corps.motif === 'string' ? corps.motif.trim().slice(0, 500) : '';
  const r = await rembourserUnPaiement(d.stripe, compte.cle, compte.compte, { session: c.vente_session, centimes: demande,
    idempotence: `vavi-remboursement-${commande}-${deja}-${demande}`, metadonnees: { vavi_projet: projet, vavi_commande: commande } });
  if (!r.fait) { d.journal(`[remboursement] ${schema} — ${commande.slice(0, 8)} : ${r.pourquoi}`); return non(409, r.pourquoi); }
  const inscrit = await d.rpc('app_rembourser_une_commande', { p_schema: schema, p_id: commande, p_remboursement: r.id, p_centimes: r.centimes, p_motif: motif || null });
  // L'argent est rendu : une trace manquée est dite au journal, jamais un échec à la personne.
  if (inscrit.error) d.journal(`[remboursement] ${schema} — ${commande.slice(0, 8)} remboursée chez Stripe (${r.id}) mais non inscrite : ${inscrit.error.message}`);
  let restock = false;
  if (corps.restock === true && demande === reste) {
    for (const l of Array.isArray(c.vente_lignes) ? c.vente_lignes as { table?: unknown; id?: unknown; quantite?: unknown }[] : []) {
      const a = typeof l.table === 'string' ? b.articles.get(l.table) : undefined;
      if (!a?.stock || typeof l.id !== 'string' || typeof l.quantite !== 'number') continue;
      const s = await d.rpc('app_decompter_le_stock', { p_schema: schema, p_table: a.table, p_stock: a.stock, p_id: l.id, p_quantite: -l.quantite });
      if (s.error) d.journal(`[remboursement] ${schema} — stock de ${a.table} non remis : ${s.error.message}`); else restock = true;
    }
  }
  const courriel = typeof c.vente_courriel === 'string' && c.vente_courriel.includes('@') ? c.vente_courriel : null;
  const L = AVIS[fr ? 'fr' : 'en'];
  const vendeur = b.vendeur[0] ?? '';
  const numero = ((c.vente_facture ?? null) as { numero?: unknown } | null)?.numero;
  const averti = courriel && d.courrier
    ? await d.courrier({ a: courriel, sujet: L.sujet(vendeur), texte: L.texte(vendeur, typeof numero === 'string' ? numero : commande.slice(0, 8), enDevise(b.langue, b.devise)(r.centimes), motif) }).catch(() => false)
    : false;
  return { statut: 200, corps: { fait: true, rembourse: r.centimes, reste: reste - r.centimes, restock, averti } };
}
