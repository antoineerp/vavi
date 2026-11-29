/**
 * La confirmation qu'un UTILISATEUR de l'app donne avant que son compte soit relié (28/11) : la page dit quel compte (une
 * boîte Gmail, une page Facebook, un profil LinkedIn : le fournisseur nommé, 29/11), à
 * quel compte, dans quelle app ; un seul bouton la garde (`/api/connecteurs/confirmer`). C'est ce qui empêche une liaison
 * commencée par quelqu'un d'autre, envoyée en lien, de relier la boîte de celui qui clique au compte d'un autre.
 */
import { NextResponse } from 'next/server';

const echapper = (t: string): string => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** L'adresse de l'app où revenir, avec ce qui s'est passé (l'app le lit : `vavi_relie`). PURE. */
export function retourDansLApp(retour: string, q: Record<string, string>): string {
  const u = new URL(retour);
  for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v);
  return u.toString();
}

const MOTS = {
  fr: {
    titre: (s: string) => `Relier votre ${s}`,
    question: (s: string, boite: string, courriel: string | null, app: string) =>
      `Relier le compte ${s} <strong>${boite}</strong> ${courriel ? `à votre compte <strong>${courriel}</strong> ` : ''}dans l’app <strong>${app}</strong> ?`,
    explication: (f: string) => `L’app pourra s’en servir comme vous l’avez accepté sur la page de ${f}. Vous pourrez retirer cet accès dans l’app, ou dans votre compte ${f}.`,
    autre: 'Si ce n’est pas votre compte, ou si vous n’avez rien demandé, annulez.',
    oui: 'Relier', non: 'Annuler',
  },
  en: {
    titre: (s: string) => `Connect your ${s}`,
    question: (s: string, boite: string, courriel: string | null, app: string) =>
      `Connect the ${s} account <strong>${boite}</strong> ${courriel ? `to your account <strong>${courriel}</strong> ` : ''}in the app <strong>${app}</strong>?`,
    explication: (f: string) => `The app will be able to use it as you accepted on the ${f} page. You can remove this access in the app, or in your ${f} account.`,
    autre: 'If this is not your account, or you did not ask for this, cancel.',
    oui: 'Connect', non: 'Cancel',
  },
} as const;

export function laPageDeLAccord(o: {
  readonly langue: 'fr' | 'en'; readonly app: string; readonly service: string; readonly fournisseur: string; readonly boite: string | null; readonly courriel: string | null;
  readonly accord: string; readonly annuler: string;
}): Response {
  const m = MOTS[o.langue];
  const html = `<!doctype html><html lang="${o.langue}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${echapper(m.titre(o.service))}</title>
<style>body{margin:0;font:16px/1.5 system-ui,sans-serif;background:#fff;color:#111}main{max-width:32rem;margin:12vh auto;padding:0 16px}
h1{font-size:1.4rem}p{margin:.8rem 0}.attenue{color:#555}form{display:flex;gap:.75rem;margin-top:1.5rem;flex-wrap:wrap}
button,a{font:inherit;padding:.6rem 1.2rem;border-radius:.5rem;border:1px solid #111;text-decoration:none;cursor:pointer}
button{background:#111;color:#fff}a{color:#111;background:#fff}</style></head><body><main>
<h1>${echapper(m.titre(o.service))}</h1>
<p>${m.question(echapper(o.service), echapper(o.boite ?? '—'), o.courriel ? echapper(o.courriel) : null, echapper(o.app || 'vavi'))}</p>
<p class="attenue">${echapper(m.explication(o.fournisseur))}</p><p class="attenue">${echapper(m.autre)}</p>
<form method="post" action="/api/connecteurs/confirmer"><input type="hidden" name="accord" value="${echapper(o.accord)}">
<button type="submit">${echapper(m.oui)}</button><a href="${echapper(o.annuler)}">${echapper(m.non)}</a></form>
</main></body></html>`;
  return new NextResponse(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer' } });
}
