/**
 * Le lien reçu par courriel (`/manage/entrer?j=…`, l'espace du client, 30/11) : un jeton d'une heure, pour ce projet,
 * échangé contre la session de l'espace (30 jours), posée à l'hôte du site, `HttpOnly` : le code de l'app,
 * servi à la même origine, ne la lit pas.
 */
import { NextResponse } from 'next/server';
import { lEspaceIci } from '@/app/_partage/la-console';
import { COOKIE_DE_L_ESPACE, DUREE_DE_LA_SESSION_S, laCleDeLEspace, leJeton, leJetonLu } from '@/lib/projets/l-espace-du-client';

export const dynamic = 'force-dynamic';

export async function GET(requete: Request, { params }: { params: Promise<{ projet: string }> }) {
  const { projet } = await params;
  const e = await lEspaceIci();
  const vers = (q: string) => new Response(null, { status: 303, headers: { location: `/manage${q}`, 'cache-control': 'no-store' } });
  if (!e || e.projet !== projet) return new NextResponse('introuvable', { status: 404 });
  const cle = laCleDeLEspace();
  const maintenant = Math.floor(Date.now() / 1000);
  const lu = cle ? leJetonLu(cle, 'lien', new URL(requete.url).searchParams.get('j'), maintenant) : null;
  if (!lu || lu.projet !== projet) return vers('?erreur=lien');
  const r = vers('');
  r.headers.append('set-cookie', `${COOKIE_DE_L_ESPACE}=${leJeton(cle!, 'session', { ...lu, expire: maintenant + DUREE_DE_LA_SESSION_S })}; Path=/; Max-Age=${DUREE_DE_LA_SESSION_S}; HttpOnly; Secure; SameSite=Lax`);
  return r;
}
