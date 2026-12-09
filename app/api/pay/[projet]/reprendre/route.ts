/** POST /api/pay/<projet>/reprendre — `{ reprendre }` : les articles d'un panier rappelé par courriel (`lib/vente/les-paniers-abandonnes.ts`). */
import { reprendreUnPanier } from '@/lib/vente/les-paniers-abandonnes';
import { laVenteReelle, leCorps } from '@/app/_partage/la-vente-reelle';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(requete: Request, { params }: { params: Promise<{ projet: string }> }) {
  const { projet } = await params;
  const r = await reprendreUnPanier(laVenteReelle(), projet.toLowerCase(), await leCorps(requete));
  return Response.json(r.corps, { status: r.statut, headers: { 'cache-control': 'no-store' } });
}
