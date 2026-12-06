/**
 * /api/mcp — LE SERVEUR MCP DE VAVI (transport HTTP « streamable », réponses JSON, sans flux serveur).
 * POST : un message JSON-RPC ou un lot (`lib/mcp/le-serveur.ts`), derrière la porte et la portée (`lib/mcp/la-requete.ts`).
 */
import { repondreAuGet, repondreAuMcp } from '@/lib/mcp/la-requete';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
/** Un build tient en moins d'une minute une fois les paquets là ; la première installation, plus. */
export const maxDuration = 300;

export const POST = (requete: Request) => repondreAuMcp(requete, null);
export const GET = repondreAuGet;
