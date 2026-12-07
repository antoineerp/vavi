import { NextResponse, type NextRequest } from 'next/server';
import { rafraichirLaSession } from '@/lib/supabase/session';
import { CORS_DES_APPS, estUneRouteDesApps, laDecision, leDomaineDesApps } from '@/lib/publication/les-adresses-des-apps';
import { adresseDeLaPlateforme } from '@/lib/mcp/l-adresse';
import { laCarteDesDomainesReelle } from '@/app/_partage/les-domaines-reels';
import { lesEntetesDeLaConsole } from '@/lib/les-entetes';
import { RETOUR_DE_LA_LIAISON } from '@/lib/connecteurs/l-autorisation';
import { CHEMIN_DE_LA_PREUVE } from '@/lib/domaines/par-caddy';

/**
 * D'abord l'hôte (`lib/publication/les-adresses-des-apps.ts`) : une app est servie à son hôte à elle, jamais à
 * l'origine de la console ; la session de la console ne se rafraîchit que pour la console.
 */
export async function middleware(requete: NextRequest) {
  // Un corps (une photo, une vidéo) se lit jusqu'au bout avant toute suite. En `runtime: 'nodejs'`, Next 15.5 clone le corps
  // pour le middleware et le rend à la route sans attendre sa fin (`finalize()` non attendu, next-server.js) : si le middleware
  // rend la main avant le dernier octet (session lue, envoi lent), la route reçoit un corps amputé et la photo arrive « sans
  // fichier » (TERAVELO, 07/12). Lire la copie ici garantit que le corps est arrivé en entier quand la route le lit.
  if (requete.method !== 'GET' && requete.method !== 'HEAD' && requete.body) await requete.arrayBuffer().catch(() => undefined);
  // La preuve d'un domaine à soi (`lib/domaines/par-caddy`) : à tout hôte, branché ou non, jamais réécrite vers le site.
  if (requete.nextUrl.pathname === CHEMIN_DE_LA_PREUVE) return NextResponse.next();
  const d = laDecision(requete.headers.get('host'), requete.nextUrl.pathname, requete.nextUrl.search,
    { console: adresseDeLaPlateforme(), domaine: leDomaineDesApps(process.env), domaines: await laCarteDesDomainesReelle(), renvoyes: [RETOUR_DE_LA_LIAISON] });
  if (d.faire === 'refuser') return new NextResponse('introuvable', { status: 404 });
  // Les routes des apps : à toute origine, sans la session de la console.
  if (estUneRouteDesApps(requete.nextUrl.pathname)) {
    if (requete.method === 'OPTIONS') return new NextResponse(null, { status: 204, headers: CORS_DES_APPS });
    const r = NextResponse.next();
    for (const [k, v] of Object.entries(CORS_DES_APPS)) r.headers.set(k, v);
    return r;
  }
  if (d.faire === 'rediriger') {
    // Une adresse relative (l'espace du client) : à l'hôte demandé.
    if (d.adresse.startsWith('/')) { const u = requete.nextUrl.clone(); const [chemin, q] = d.adresse.split('?'); u.pathname = chemin!; u.search = q ? `?${q}` : ''; return NextResponse.redirect(u, 308); }
    return NextResponse.redirect(d.adresse, 308);
  }
  // Une app (son hôte) : encadrable, son aperçu s'affiche dans la console et dans Claude.
  if (d.faire === 'reecrire') {
    const u = requete.nextUrl.clone();
    u.pathname = d.chemin;
    // L'espace du client (`/manage` du site, 30/11) : des écrans de la console, à l'hôte du site ; jamais encadrés.
    const ecran = /^\/(?:espace|projets)\/[0-9a-f-]{36}(?:\/([a-z-]+))?/.exec(d.chemin);
    if (!ecran) return NextResponse.rewrite(u);
    const entetes = new Headers(requete.headers);
    entetes.set('x-vavi-ecran', ecran[1] ?? '');
    const r = NextResponse.rewrite(u, { request: { headers: entetes } });
    r.headers.set('content-security-policy', "frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
    r.headers.set('x-frame-options', 'DENY');
    r.headers.set('cache-control', 'no-store');
    return r;
  }
  // L'hôte d'une app ne reçoit jamais la session de la console (elle n'y est pas posée) : rien à rafraîchir.
  if (leDomaineDesApps(process.env) && requete.headers.get('host')?.toLowerCase().split(':')[0]?.endsWith(`.${leDomaineDesApps(process.env)}`)) return NextResponse.next();
  // Chaque geste du serveur demandé par un écran de la console laisse une ligne au journal, même s'il n'arrive pas à son
  // code (bouton d'une page d'avant une mise à jour, corps refusé) : un échec ne reste jamais sans trace (Antoine, 07/12).
  const geste = requete.method === 'POST' ? requete.headers.get('next-action') : null;
  if (geste) console.log(`[geste] ${requete.nextUrl.pathname.slice(0, 120)} ${geste.slice(0, 10)} ${Math.round(Number(requete.headers.get('content-length') ?? 0) / 1024)} Ko`);
  // La console : jamais encadrée (`lib/les-entetes.ts`).
  return lesEntetesDeLaConsole(await rafraichirLaSession(requete), requete.nextUrl.pathname);
}

export const config = {
  runtime: 'nodejs',
  // Ni les fichiers statiques de Next, ni les images de la console.
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
