/** La preuve qu'un domaine à soi est servi par vavi en HTTPS (`lib/domaines/par-caddy`) : l'hôte appelé, relu. */
import { NextResponse, type NextRequest } from 'next/server';
import { laPreuve } from '@/lib/domaines/par-caddy';

export const dynamic = 'force-dynamic';

export function GET(req: NextRequest) {
  return NextResponse.json(laPreuve(req.headers.get('host')), { headers: { 'cache-control': 'no-store' } });
}
