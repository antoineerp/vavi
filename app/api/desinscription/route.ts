/**
 * /api/desinscription?p=<projet>&a=<adresse>&s=<signe> — le lien « ne plus recevoir » que vavi ajoute à chaque courriel de
 * démarchage d'une app (`lib/demarchage`).
 *
 *   · GET : une page qui dit de quelle app il s'agit, et un bouton. Un GET n'inscrit rien : les messageries et les
 *     antivirus ouvrent les liens d'un courriel, ils ne désinscriraient personne à sa place ;
 *   · POST : l'adresse entre dans la liste d'opposition de l'app ; c'est aussi le désabonnement en un clic des messageries
 *     (RFC 8058, `List-Unsubscribe-Post`).
 * Un lien altéré ne fait rien.
 */
import { NextResponse } from 'next/server';
import { laCleDesLiens, lireLeLien, lAdresse } from '@/lib/demarchage/la-desinscription';
import { lOppositionSurSupabase } from '@/lib/demarchage/l-envoi-garde';
import { clientDeService } from '@/lib/supabase/service';

export const dynamic = 'force-dynamic';

const echapper = (t: string): string => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const MOTS = {
  fr: {
    titre: 'Ne plus recevoir de messages', question: (app: string, a: string) => `Ne plus recevoir de messages de « ${app} » à l’adresse ${a} ?`,
    bouton: 'Ne plus recevoir', fait: (app: string) => `C’est noté : « ${app} » ne vous écrira plus à cette adresse.`,
    faux: 'Ce lien n’est pas valable. Il a peut-être été coupé : ouvrez le lien entier du message.', panne: 'Le service n’a pas répondu. Réessayez dans un instant.',
  },
  en: {
    titre: 'Stop receiving messages', question: (app: string, a: string) => `Stop receiving messages from “${app}” at ${a}?`,
    bouton: 'Unsubscribe', fait: (app: string) => `Done: “${app}” will no longer write to this address.`,
    faux: 'This link is not valid. It may have been cut: open the full link of the message.', panne: 'The service did not answer. Try again in a moment.',
  },
} as const;

function laPage(langue: 'fr' | 'en', corps: string, statut: number): NextResponse {
  const html = `<!doctype html><html lang="${langue}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">`
    + `<title>${MOTS[langue].titre}</title><style>body{font-family:system-ui,sans-serif;background:#fff;color:#1a1a1a;margin:0;padding:2rem 1rem}`
    + `main{max-width:32rem;margin:0 auto}button{font:inherit;padding:.7rem 1.2rem;border-radius:.5rem;border:0;background:#1a1a1a;color:#fff;cursor:pointer}</style></head>`
    + `<body><main><h1>${MOTS[langue].titre}</h1>${corps}</main></body></html>`;
  return new NextResponse(html, { status: statut, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

const laLangue = (r: Request): 'fr' | 'en' => (/^en\b/i.test(r.headers.get('accept-language') ?? '') ? 'en' : 'fr');

async function lire(requete: Request) {
  const u = new URL(requete.url);
  const cle = laCleDesLiens();
  const lien = cle ? lireLeLien(cle, { p: u.searchParams.get('p'), a: u.searchParams.get('a'), s: u.searchParams.get('s') }) : null;
  if (!lien) return null;
  const base = clientDeService();
  const p = await base.from('vavi_projets').select('nom').eq('id', lien.projet).maybeSingle<{ nom: string }>();
  return { ...lien, base, app: p.error || !p.data ? null : p.data.nom, query: u.search };
}

export async function GET(requete: Request) {
  const langue = laLangue(requete);
  const m = MOTS[langue];
  const l = await lire(requete);
  if (!l || !l.app) return laPage(langue, `<p>${m.faux}</p>`, 400);
  return laPage(langue, `<p>${echapper(m.question(l.app, l.adresse))}</p><form method="post" action="/api/desinscription${echapper(l.query)}"><button type="submit">${m.bouton}</button></form>`, 200);
}

export async function POST(requete: Request) {
  const langue = laLangue(requete);
  const m = MOTS[langue];
  const l = await lire(requete);
  if (!l || !l.app) return laPage(langue, `<p>${m.faux}</p>`, 400);
  const canal = lAdresse(l.adresse)?.canal ?? 'courriel';
  const r = await lOppositionSurSupabase(l.base).ajouter(l.projet, l.adresse, canal, 'lien');
  if (!r.lu) { console.error(`[desinscription] ${l.projet.slice(0, 8)} : ${r.pourquoi}`); return laPage(langue, `<p>${m.panne}</p>`, 503); }
  console.log(`[desinscription] ${l.projet.slice(0, 8)} : une adresse ne veut plus recevoir`);
  return laPage(langue, `<p>${echapper(m.fait(l.app))}</p>`, 200);
}
