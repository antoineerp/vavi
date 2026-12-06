/**
 * /.well-known/oauth-protected-resource/api/mcp — les métadonnées du serveur MCP de vavi (RFC 9728) ; et celles d'un
 * branchement lié à un seul projet, `/.well-known/oauth-protected-resource/api/mcp/lien/<attache>` (06/12) : sa ressource
 * est sa propre adresse, que la page « Autoriser » lit pour lier l'accès.
 */
import { adresseDeLaPlateforme, adresseMcp } from '@/lib/mcp/l-adresse';
import { PORTEE } from '@/lib/mcp/les-jetons';
import { adresseDuBranchement, estUneAttache } from '@/lib/mcp/la-portee';

export async function GET(_: Request, { params }: { params: Promise<{ chemin?: string[] }> }) {
  const base = adresseDeLaPlateforme();
  const chemin = (await params).chemin ?? [];
  const attache = chemin.length === 4 && chemin[0] === 'api' && chemin[1] === 'mcp' && chemin[2] === 'lien' && estUneAttache(chemin[3]) ? chemin[3]! : null;
  return Response.json({
    resource: attache ? adresseDuBranchement(attache, base) : adresseMcp(base), authorization_servers: [base], bearer_methods_supported: ['header'], scopes_supported: [PORTEE],
    resource_name: 'vavi',
  }, { headers: { 'cache-control': 'public, max-age=300', 'access-control-allow-origin': '*' } });
}
