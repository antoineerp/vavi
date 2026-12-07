/**
 * /api/mcp/lien/<attache> — le serveur MCP de vavi pour UN branchement lié à un seul projet (`lib/mcp/la-portee.ts`) :
 * un connecteur à lui dans Claude.ai, un accès qui ne sert que lui.
 */
import { repondreAuGet, repondreAuMcp } from '@/lib/mcp/la-requete';
import { estUneAttache } from '@/lib/mcp/la-portee';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST(requete: Request, { params }: { params: Promise<{ attache: string }> }) {
  const { attache } = await params;
  if (!estUneAttache(attache)) return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32001, message: 'branchement inconnu' } }, { status: 404 });
  return repondreAuMcp(requete, attache);
}
export const GET = repondreAuGet;
