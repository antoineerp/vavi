/**
 * POST /api/journal-du-navigateur — une erreur survenue dans le navigateur, sur un écran de la console, écrite au journal
 * du serveur (Antoine, 07/12 : un envoi de photo échouait par « Application error » sans qu'aucune trace n'en reste sur le
 * serveur). Rien n'est gardé en base ; le texte est borné, une seule ligne par erreur.
 */
import { NextResponse, type NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

const borne = (x: unknown, n: number) => String(x ?? '').replace(/[\r\n\t]+/g, ' ⏎ ').slice(0, n);

export async function POST(requete: NextRequest) {
  const texte = await requete.text().catch(() => '');
  if (texte.length > 20_000) return new NextResponse(null, { status: 413 });
  let e: Record<string, unknown> = {};
  try { e = JSON.parse(texte) as Record<string, unknown>; } catch { return new NextResponse(null, { status: 400 }); }
  console.error(`[navigateur] ${borne(e.ou, 200)} · ${borne(e.quoi, 40)} · ${borne(e.message, 600)} · ${borne(e.pile, 1500)} · ${borne(requete.headers.get('user-agent'), 160)}`);
  return new NextResponse(null, { status: 204 });
}
