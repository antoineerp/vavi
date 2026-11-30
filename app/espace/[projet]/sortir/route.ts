/** Sortir de l'espace du client (`/manage/sortir`, 30/11) : la session de l'espace est effacée. */
import { COOKIE_DE_L_ESPACE } from '@/lib/projets/l-espace-du-client';

export const dynamic = 'force-dynamic';

export function GET() {
  return new Response(null, { status: 303, headers: { location: '/manage', 'cache-control': 'no-store',
    'set-cookie': `${COOKIE_DE_L_ESPACE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax` } });
}
