/**
 * PARLER À UN SERVEUR MCP (Antoine, 30/11 : « les apps faites avec vavi qui appellent d'autres MCP ») — un connecteur
 * branché par le propriétaire (console → Connecteurs, « autre logiciel » : l'adresse du serveur MCP et sa clé) devient un
 * serveur que l'agent interroge : la liste de ses outils, puis l'appel d'un outil. Le transport est celui de la
 * spécification MCP (« Streamable HTTP ») : du JSON-RPC envoyé en POST à l'adresse du serveur, la réponse en JSON ou en
 * flux d'évènements (SSE), la session tenue par l'en-tête `Mcp-Session-Id`. Chaque message sort par `appelerUnConnecteur` :
 * la même porte, la même clé scellée, le même hôte seul, les mêmes plafonds ; l'agent ne voit jamais la clé.
 *
 * L'ESSAI N'ÉCRIT RIEN : pendant `try_agent`, seul un outil que le serveur déclare en lecture seule (`readOnlyHint`) est
 * appelé ; tout autre rend `simule`, comme une écriture vers une API.
 *
 * Ce qu'il remplace : rien (un serveur MCP n'était joignable qu'en écrivant son JSON-RPC à la main dans l'agent, sans
 * session ni flux). Neuf dans vavi.
 */
import type { DemandeDAppel, IssueDeLAppel } from './les-connecteurs';

type Issue<T> = { readonly ok: true; readonly valeur: T } | { readonly ok: false; readonly raison: string };

/** La version du protocole que vavi parle (celle que le serveur accepte, il la redit à l'initialisation). */
export const VERSION_MCP = '2025-06-18';
export const OUTILS_AU_PLUS = 200;
const PAGES_AU_PLUS = 5;
const NOM_D_OUTIL = /^[A-Za-z0-9_.:/-]{1,128}$/;

export interface OutilMcp {
  readonly nom: string;
  readonly description: string;
  /** Le schéma JSON de ses arguments, tel que le serveur le donne. */
  readonly schema: unknown;
  /** Le serveur dit que l'outil ne change rien (`readOnlyHint`) : il est appelé pendant un essai. */
  readonly lecture: boolean;
}

export interface ResultatMcp {
  /** Le serveur dit que l'outil a échoué (`isError`) : son texte dit pourquoi. */
  readonly erreur: boolean;
  /** Les textes rendus, mis bout à bout. */
  readonly texte: string;
  /** Le résultat structuré, s'il en rend un (`structuredContent`). */
  readonly donnees?: unknown;
  /** Pendant un essai, un outil qui écrit n'est pas appelé. */
  readonly simule?: true;
}

export type DemandeMcp =
  | { readonly action: 'outils' }
  | { readonly action: 'appeler'; readonly outil: string; readonly arguments: Readonly<Record<string, unknown>>; readonly essai: boolean };

/** Un message JSON-RPC du serveur, ou plusieurs : un corps JSON (un objet ou une liste), ou un flux SSE (`data:`). PUR. */
export function lesMessages(corps: string, type: string | undefined): unknown[] {
  const lire = (t: string): unknown[] => { try { const v = JSON.parse(t) as unknown; return Array.isArray(v) ? v : [v]; } catch { return []; } };
  if (!/text\/event-stream/i.test(type ?? '') && !/^\s*(event|data|id|retry):/m.test(corps.slice(0, 200))) return lire(corps);
  const messages: unknown[] = [];
  for (const bloc of corps.split(/\r?\n\r?\n/)) {
    const donnees = bloc.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).replace(/^ /, '')).join('\n');
    if (donnees) messages.push(...lire(donnees));
  }
  return messages;
}

const objet = (x: unknown): x is Record<string, unknown> => Boolean(x) && typeof x === 'object' && !Array.isArray(x);

/** La liste des outils, relue : un nom, une description, un schéma, la lecture seule dite. PUR. */
export function lesOutils(brut: unknown): OutilMcp[] {
  const liste = objet(brut) && Array.isArray(brut.tools) ? brut.tools : [];
  return liste.filter(objet).filter((t) => typeof t.name === 'string' && NOM_D_OUTIL.test(t.name)).map((t) => ({
    nom: String(t.name),
    description: typeof t.description === 'string' ? t.description.slice(0, 2000) : '',
    schema: t.inputSchema ?? { type: 'object' },
    lecture: objet(t.annotations) && t.annotations.readOnlyHint === true,
  }));
}

/** Le résultat d'un appel d'outil, relu : ses textes, ses données, son échec dit. PUR. */
export function leResultat(brut: unknown): ResultatMcp {
  const o = objet(brut) ? brut : {};
  const contenu = Array.isArray(o.content) ? o.content.filter(objet) : [];
  const texte = contenu.map((c) => (c.type === 'text' && typeof c.text === 'string' ? c.text : c.type === 'resource' && objet(c.resource) && typeof c.resource.text === 'string' ? c.resource.text : '')).filter(Boolean).join('\n');
  return { erreur: o.isError === true, texte, ...(o.structuredContent !== undefined ? { donnees: o.structuredContent } : {}) };
}

/**
 * Parle au serveur MCP derrière le connecteur : l'initialisation, puis la liste des outils ou l'appel d'un outil.
 * `appeler` envoie UN message par la porte du connecteur (`appelerUnConnecteur`, nom et compte déjà choisis).
 */
export async function parlerAUnServeurMcp(demande: DemandeMcp, appeler: (d: DemandeDAppel) => Promise<IssueDeLAppel>): Promise<Issue<readonly OutilMcp[] | ResultatMcp>> {
  if (demande.action === 'appeler' && !NOM_D_OUTIL.test(demande.outil)) return { ok: false, raison: 'name a tool of the server (from ctx.connecteur.outils)' };
  let session: string | null = null;
  let version = VERSION_MCP;
  let numero = 0;
  const envoyer = async (methode: string, params: unknown, notification = false): Promise<Issue<unknown>> => {
    const id = notification ? undefined : ++numero;
    const r = await appeler({
      aLaBase: true, methode: 'POST',
      requete: { jsonrpc: '2.0', ...(id !== undefined ? { id } : {}), method: methode, ...(params !== undefined ? { params } : {}) },
      entetes: { accept: 'application/json, text/event-stream', ...(session ? { 'mcp-session-id': session } : {}), ...(numero > 1 || notification ? { 'mcp-protocol-version': version } : {}) },
    });
    if (!r.ok) return { ok: false, raison: `${r.erreur} — ${r.detail}` };
    if (!r.repondu) return { ok: false, raison: `the MCP server answered ${r.statut}${r.corps ? `: ${r.corps.slice(0, 300)}` : ''}` };
    const s = r.entetes?.['mcp-session-id'];
    if (s) session = s;
    if (notification) return { ok: true, valeur: null };
    const m = lesMessages(r.corps, r.entetes?.['content-type']).filter(objet).find((x) => x.id === id);
    if (!m) return { ok: false, raison: `the MCP server gave no answer to « ${methode} »` };
    if (objet(m.error)) return { ok: false, raison: `the MCP server refused « ${methode} »: ${String(m.error.message ?? m.error.code ?? '').slice(0, 300)}` };
    return { ok: true, valeur: m.result };
  };
  const init = await envoyer('initialize', { protocolVersion: VERSION_MCP, capabilities: {}, clientInfo: { name: 'vavi', version: '1' } });
  if (!init.ok) return init;
  if (objet(init.valeur) && typeof init.valeur.protocolVersion === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(init.valeur.protocolVersion)) version = init.valeur.protocolVersion;
  await envoyer('notifications/initialized', undefined, true);

  const lister = async (): Promise<Issue<OutilMcp[]>> => {
    const tous: OutilMcp[] = [];
    let curseur: string | undefined;
    for (let page = 0; page < PAGES_AU_PLUS && tous.length < OUTILS_AU_PLUS; page++) {
      const r = await envoyer('tools/list', curseur ? { cursor: curseur } : {});
      if (!r.ok) return r;
      tous.push(...lesOutils(r.valeur));
      curseur = objet(r.valeur) && typeof r.valeur.nextCursor === 'string' && r.valeur.nextCursor ? r.valeur.nextCursor : undefined;
      if (!curseur) break;
    }
    return { ok: true, valeur: tous.slice(0, OUTILS_AU_PLUS) };
  };
  if (demande.action === 'outils') return lister();

  // L'essai n'écrit rien : l'outil n'est appelé que si le serveur le dit en lecture seule.
  if (demande.essai) {
    const l = await lister();
    if (!l.ok) return l;
    const outil = l.valeur.find((t) => t.nom === demande.outil);
    if (!outil) return { ok: false, raison: `the MCP server has no tool « ${demande.outil} »: ${l.valeur.map((t) => t.nom).slice(0, 30).join(', ') || 'none'}` };
    if (!outil.lecture) return { ok: true, valeur: { erreur: false, texte: '', simule: true } };
  }
  const r = await envoyer('tools/call', { name: demande.outil, arguments: demande.arguments });
  if (!r.ok) return r;
  return { ok: true, valeur: leResultat(r.valeur) };
}
