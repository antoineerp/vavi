/**
 * La question de Caddy avant d'émettre le certificat d'un hôte inconnu (`on_demand_tls { ask … }`, OVH 02/12) : 200 si
 * l'hôte est demandé par un site dans `vavi_domaines` (branché ou en attente), 404 sinon. Rien d'autre n'obtient de
 * certificat : un inconnu qui fait pointer son domaine vers vavi n'en reçoit pas.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { cleDeService, configurationPublique } from '@/lib/supabase/configuration';
import { estDemande } from '@/lib/domaines/les-domaines';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const hote = (req.nextUrl.searchParams.get('domain') ?? '').trim().toLowerCase();
  const c = configurationPublique(process.env);
  const cle = cleDeService(process.env);
  if (!hote || !c.lue || !cle.lue) return new NextResponse(null, { status: 404 });
  const base = createClient(c.valeur.url, cle.valeur, { auth: { persistSession: false, autoRefreshToken: false } });
  const r = await estDemande(base, hote);
  // Une panne de la base : 503, Caddy réessaiera ; jamais un certificat sans preuve de la demande.
  return new NextResponse(null, { status: !r.lu ? 503 : r.valeur ? 200 : 404, headers: { 'cache-control': 'no-store' } });
}
