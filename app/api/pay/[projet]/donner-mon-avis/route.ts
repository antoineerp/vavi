/**
 * GET /api/pay/<projet>/donner-mon-avis?commande=&jeton= — la page où l'acheteur d'une commande payée note ce qu'il a
 * acheté ; POST (le formulaire de cette page) — l'avis déposé par la base au jeton de la commande (`lib/vente/les-avis.ts`).
 */
import { deposerUnAvis, laPageDesAvis } from '@/lib/vente/les-avis';
import { laVenteReelle } from '@/app/_partage/la-vente-reelle';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const PRIVE = { 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex' };
const introuvable = () => new Response('commande introuvable', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', ...PRIVE } });

export async function GET(requete: Request, { params }: { params: Promise<{ projet: string }> }) {
  const { projet } = await params;
  const q = new URL(requete.url).searchParams;
  const issue = q.get('issue');
  const html = await laPageDesAvis(laVenteReelle(), projet.toLowerCase(), q.get('commande') ?? '', q.get('jeton') ?? '', issue === 'merci' || issue === 'refus' ? issue : null);
  return html === null ? introuvable() : new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', ...PRIVE } });
}

export async function POST(requete: Request, { params }: { params: Promise<{ projet: string }> }) {
  const { projet } = await params;
  const f = await requete.formData().catch(() => null);
  const champ = (n: string): string => String(f?.get(n) ?? '').slice(0, 4000);
  const champs = { commande: champ('commande'), jeton: champ('jeton'), table: champ('table'), id: champ('id'), note: champ('note'), texte: champ('texte') };
  const issue = await deposerUnAvis(laVenteReelle(), projet.toLowerCase(), champs);
  if (issue === null) return introuvable();
  const ici = new URL(requete.url);
  const vers = new URL(`${ici.pathname}?${new URLSearchParams({ commande: champs.commande, jeton: champs.jeton, issue }).toString()}`, ici);
  return new Response(null, { status: 303, headers: { location: vers.pathname + vers.search, ...PRIVE } });
}
