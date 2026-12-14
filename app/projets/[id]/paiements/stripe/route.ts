/**
 * GET /projets/<id>/paiements/stripe — ouvrir (ou reprendre) l'inscription Stripe de celui qui encaisse : le compte relié
 * du projet, créé prérempli la première fois (`lib/stripe-connect`), puis l'adresse de l'inscription hébergée par Stripe.
 * Stripe y revient sur l’écran des paiements (`?stripe=retour`), ou ici quand l'adresse a expiré.
 *
 * Aussi dans l'espace du client (`/manage/paiements/stripe`), pour qui a le droit `paiements` (Antoine, 09/12 : le client
 * relie SON compte, à SON adresse, l'argent de ses ventes va chez lui) : le compte est prérempli à l'adresse du client, et
 * Stripe le ramène dans son espace, à l'adresse du site. Ce qu'il remplace : `/projets/<id>/stripe`, au propriétaire seul,
 * prérempli à l'adresse du prestataire (gardé, il mène ici).
 */
import { adressePubliqueDeLApp } from '@/app/_partage/l-adresse-des-apps';
import { redirect } from 'next/navigation';
import { laConsoleDuGeste } from '@/app/_partage/la-console';
import { leManifesteStocke } from '@/lib/projets/l-arbre-d-un-projet';
import { laBoutique } from '@/lib/vente/la-boutique';
import { adresseDeLaPlateforme } from '@/lib/mcp/l-adresse';
import { CLE_DE_VAVI, leCompteDuProjet, lesRetoursDeStripe, lInscription } from '@/lib/stripe-connect/le-compte';
import { comptesSurSupabase } from '@/lib/stripe-connect/sur-supabase';

export const dynamic = 'force-dynamic';

export async function GET(r: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) redirect('/projets');
  const { c, p } = await laConsoleDuGeste(id, `/projets/${id}/paiements`, 'paiements');
  const f = await c.projets.fichiers(c.compte, id);
  const m = f.lu ? leManifesteStocke(f.valeur.get('app.json')) : null;
  const b = m?.lu ? laBoutique(m.manifeste) : null;
  const cle = process.env[CLE_DE_VAVI]?.trim();
  if (!p.lu || !p.valeur || !b || !cle) redirect(`/projets/${id}/paiements?erreur=${!cle ? 'stripe_non_relie' : 'panne'}`);
  const adresse = adresseDeLaPlateforme();
  const d = { appel: (u: string, i: { method: 'POST' | 'GET'; headers: Record<string, string>; body?: string }) => fetch(u, i), cle, comptes: comptesSurSupabase(c.base) };
  const compte = await leCompteDuProjet(d, id, { courriel: c.courriel || null, pays: b.pays, site: await adressePubliqueDeLApp(id), nom: p.valeur.nom });
  // Un refus revient sur l'écran des paiements, avec ce que Stripe en dit (Antoine, 25/11 : il retombait sur la vue
  // d'ensemble, sans savoir pourquoi).
  const refuse = (pourquoi: string): never => redirect(`/projets/${id}/paiements?erreur=stripe_refuse&detail=${encodeURIComponent(pourquoi.slice(0, 240))}`);
  if (!compte.lu) { console.error(`[stripe] ${id.slice(0, 8)} compte non ouvert : ${compte.pourquoi}`); return refuse(compte.pourquoi); }
  const vers = lesRetoursDeStripe(id, adresse, c.espace, r.headers.get('host'));
  const lien = await lInscription(d, compte.valeur, vers.retour, vers.reprise);
  if (!lien.lu) { console.error(`[stripe] ${id.slice(0, 8)} inscription non ouverte : ${lien.pourquoi}`); return refuse(lien.pourquoi); }
  redirect(lien.valeur);
}
