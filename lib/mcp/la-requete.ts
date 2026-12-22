/**
 * UNE REQUÊTE AU SERVEUR MCP — la porte, la révocation, la portée, la limite, puis le serveur. Servie à deux adresses :
 * `/api/mcp` (le connecteur commun : la portée vient du jeton, s'il en porte une) et `/api/mcp/lien/<attache>` (un
 * branchement lié à un seul projet, `la-portee.ts` : le jeton doit porter CETTE attache).
 */
import { passerLaPorte } from './la-porte';
import { adresseDeLaPlateforme, metadonneesDeLaRessource } from './l-adresse';
import { servirLeMcp } from './le-serveur';
import { etatDeLAccesReel, leContexteReel, leCourrielDuCompte, leProprietaireReel, lesBranchementsReels, lesDroitsDInviteReels } from './le-contexte-reel';
import { estRevoque } from './l-etat-de-l-acces';
import { LIMITES, LOT_AU_PLUS, tropDAppels, uneFenetre } from './les-limites';
import { lInviteSurLeConnecteurCommun, leCompteQuiAgit, type Portee } from './la-portee';
import type { ReponseRpc } from './le-serveur';

const FENETRE = uneFenetre(LIMITES.mcp);

export async function repondreAuMcp(requete: Request, attacheDeLAdresse: string | null): Promise<Response> {
  const base = adresseDeLaPlateforme();
  const metadonnees = attacheDeLAdresse ? `${base}/.well-known/oauth-protected-resource/api/mcp/lien/${attacheDeLAdresse}` : metadonneesDeLaRessource(base);
  const p = passerLaPorte(requete.headers.get('authorization'), Date.now(), metadonnees);
  const nonAutorise = (message: string, entete: string) =>
    Response.json({ jsonrpc: '2.0', id: null, error: { code: -32001, message } }, { status: 401, headers: { 'WWW-Authenticate': entete } });
  if (!p.passe) return nonAutorise(p.message, p.entete);
  // Claude déconnecté de ce compte par la personne : l'accès émis avant tombe, Claude.ai redemande l'autorisation.
  const depuis = await etatDeLAccesReel().revoqueDepuis(p.compte);
  if (typeof depuis === 'object' && depuis !== null) {
    console.error(`[MCP] la révocation n'a pas pu être lue : ${depuis.panne}`);
    return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32603, message: 'vavi could not check this access; try again in a moment.' } }, { status: 503 });
  }
  if (estRevoque(p.acces, depuis)) return nonAutorise('accès retiré par la personne', p.refuser('accès retiré par la personne'));
  // Un connecteur lié n'accepte que l'accès donné pour lui ; un accès lié ne sort jamais de son projet, à aucune adresse.
  if (attacheDeLAdresse && p.acces.attache !== attacheDeLAdresse) return nonAutorise('cet accès n’a pas été donné pour ce branchement', p.refuser('cet accès n’a pas été donné pour ce branchement'));
  let portee: Portee | undefined;
  // Le compte au nom duquel les outils jouent : le sien ; pour un invité avec son Claude (20/12), le propriétaire du projet.
  let compte = p.compte;
  if (p.acces.attache) {
    const b = await lesBranchementsReels().lire(p.acces.attache);
    if (!b.lu) {
      console.error(`[MCP] le branchement n'a pas pu être lu : ${b.pourquoi}`);
      return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32603, message: 'vavi could not check this access; try again in a moment.' } }, { status: 503 });
    }
    if (!b.valeur || b.valeur.compte !== p.compte) return nonAutorise('branchement retiré par la personne', p.refuser('branchement retiré par la personne'));
    const qui = await leCompteQuiAgit(b.valeur, lesDroitsDInviteReels);
    if (!qui.passe) {
      if (qui.panne) {
        console.error(`[MCP] l'invitation n'a pas pu être relue : ${qui.panne}`);
        return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32603, message: 'vavi could not check this access; try again in a moment.' } }, { status: 503 });
      }
      return nonAutorise(qui.pourquoi, p.refuser(qui.pourquoi));
    }
    compte = qui.compte;
    portee = { attache: b.valeur.attache, projet: b.valeur.projet, ...(qui.invite ? { invite: qui.invite } : {}) };
  }
  const limite = FENETRE.passe(p.compte);
  if (!limite.passe) return tropDAppels(limite.apres, { jsonrpc: '2.0', id: null, error: { code: -32000, message: `Too many calls: try again in ${limite.apres} s.` } });
  let corps: unknown;
  try { corps = await requete.json(); } catch { return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, { status: 400 }); }
  const courriel = await leCourrielDuCompte(p.compte).catch(() => null);
  // Au connecteur commun, un appel qui nomme un projet partagé avec ce compte (droit `claude`) joue comme un branchement
  // d'invité (22/12) ; chaque message d'un lot a donc son contexte.
  type Contexte = { readonly panne: string } | { readonly ctx: Awaited<ReturnType<typeof leContexteReel>>; readonly invite: boolean };
  const contexteDe = async (m: unknown): Promise<Contexte> => {
    const appelDOutil = m && typeof m === 'object' && (m as { method?: unknown }).method === 'tools/call';
    if (!p.acces.attache && appelDOutil) {
      const x = await lInviteSurLeConnecteurCommun(p.compte, courriel, (m as { params?: { arguments?: unknown } }).params?.arguments,
        { proprietaireDe: leProprietaireReel, lireLesDroits: lesDroitsDInviteReels });
      if (x && 'panne' in x) return { panne: x.panne };
      if (x) return { ctx: await leContexteReel(x.compte, x.portee, { courriel }), invite: true };
    }
    return { ctx: await leContexteReel(compte, portee, { courriel }), invite: Boolean(portee?.invite) };
  };
  const enPanne = (panne: string) => {
    console.error(`[MCP] l'invitation n'a pas pu être relue : ${panne}`);
    return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32603, message: 'vavi could not check this access; try again in a moment.' } }, { status: 503 });
  };
  let r: ReponseRpc | ReponseRpc[] | null;
  let parInvite = false;
  if (Array.isArray(corps) && corps.length > 0 && corps.length <= LOT_AU_PLUS) {
    const reponses: ReponseRpc[] = [];
    for (const m of corps) {
      const x = await contexteDe(m);
      if ('panne' in x) return enPanne(x.panne);
      parInvite ||= x.invite;
      const un = await servirLeMcp(m, x.ctx);
      if (un !== null) reponses.push(...(Array.isArray(un) ? un : [un]));
    }
    r = reponses.length ? reponses : null;
  } else {
    const x = await contexteDe(corps);
    if ('panne' in x) return enPanne(x.panne);
    parInvite = x.invite;
    r = await servirLeMcp(corps, x.ctx);
  }
  if (r === null) return new Response(null, { status: 202 });
  const appel = !Array.isArray(corps) && (corps as { method?: unknown })?.method === 'tools/call' ? String((corps as { params?: { name?: unknown } }).params?.name) : null;
  if (appel) console.log(`[MCP] ${appel} par ${p.compte.slice(0, 8)}${parInvite ? ' (invité, au nom du propriétaire)' : portee ? ' (branchement lié)' : ''}`);
  return Response.json(r, { headers: { 'cache-control': 'no-store' } });
}

/**
 * GET : un client MCP n'en fait rien (405). Une PERSONNE qui clique l'adresse du connecteur (un message de forum, un
 * courriel) tombait sur une page vide ; son navigateur demande du HTML : elle va à « Brancher vavi dans Claude ».
 */
export function repondreAuGet(requete: Request): Response {
  const accepte = requete.headers.get('accept') ?? '';
  if (accepte.includes('text/html') && !accepte.includes('text/event-stream')) {
    return new Response(null, { status: 303, headers: { Location: new URL('/commencer', adresseDeLaPlateforme()).toString(), 'cache-control': 'no-store' } });
  }
  return new Response(null, { status: 405, headers: { Allow: 'POST' } });
}
