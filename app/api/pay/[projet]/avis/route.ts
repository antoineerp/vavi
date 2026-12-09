/** POST /api/pay/<projet>/avis — `{ table, id }` : les avis d'acheteurs vérifiés d'un article (`lib/vente/les-avis.ts`). */
import { lireLesAvis } from '@/lib/vente/les-avis';
import { laVenteReelle, leCorps } from '@/app/_partage/la-vente-reelle';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(requete: Request, { params }: { params: Promise<{ projet: string }> }) {
  const { projet } = await params;
  const r = await lireLesAvis(laVenteReelle(), projet.toLowerCase(), await leCorps(requete));
  return Response.json(r.corps, { status: r.statut, headers: { 'cache-control': 'no-store' } });
}
