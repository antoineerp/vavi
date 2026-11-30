/**
 * Un serveur MCP branché comme connecteur (30/11) : vavi l'initialise, lit ses outils (JSON ou flux SSE, sur plusieurs
 * pages), appelle un outil avec la session que le serveur a donnée, et pendant un essai n'appelle qu'un outil en lecture
 * seule. Chaque message sort par la porte du connecteur : son adresse exacte, sa clé, aucun en-tête hors de la liste.
 */
import { describe, expect, it } from 'vitest';
import { appelerUnConnecteur, type Connecteur, type DependancesDeLAppel } from '@/lib/connecteurs/les-connecteurs';
import { lesMessages, parlerAUnServeurMcp } from '@/lib/connecteurs/le-client-mcp';
import type { OptionsSortie } from '@/lib/connecteurs/la-sortie';

const SERVEUR: Connecteur = { nom: 'rendu3d', libelle: null, baseUrl: 'https://mcp.rendu.test/mcp', acces: { forme: 'bearer' }, cle: 'sk_3d' };

/** Un serveur MCP feint : il exige l'initialisation, puis sa session, et répond en SSE à `tools/list`. */
function unServeur() {
  const recus: { url: string; entetes: Record<string, string>; corps: { method: string; id?: number; params?: Record<string, unknown> } }[] = [];
  const sortir = async (url: string, o: OptionsSortie) => {
    const corps = JSON.parse(String(o.corps));
    const entetes = o.entetes ?? {};
    recus.push({ url, entetes, corps });
    const json = (result: unknown, en: Record<string, string> = {}) => ({ ok: true, statut: 200, hote: 'mcp.rendu.test', corps: JSON.stringify({ jsonrpc: '2.0', id: corps.id, result }), entetes: { 'content-type': 'application/json', ...en } });
    if (corps.method === 'initialize') return json({ protocolVersion: '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'rendu', version: '1' } }, { 'mcp-session-id': 'S-42' });
    if (entetes['mcp-session-id'] !== 'S-42') return { ok: false, statut: 400, hote: 'mcp.rendu.test', corps: 'session manquante' };
    if (corps.method === 'notifications/initialized') return { ok: true, statut: 202, hote: 'mcp.rendu.test', corps: '' };
    if (corps.method === 'tools/list') {
      const page = corps.params?.cursor === 'p2'
        ? { tools: [{ name: 'commander', description: 'Commande une impression', inputSchema: { type: 'object' }, annotations: { readOnlyHint: false } }] }
        : { tools: [{ name: 'devis', description: 'Prix d’une pièce', inputSchema: { type: 'object', properties: { volume: { type: 'number' } } }, annotations: { readOnlyHint: true } }], nextCursor: 'p2' };
      return { ok: true, statut: 200, hote: 'mcp.rendu.test', corps: `event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: corps.id, result: page })}\n\n`, entetes: { 'content-type': 'text/event-stream' } };
    }
    if (corps.method === 'tools/call') {
      const p = corps.params as { name: string; arguments: { volume?: number } };
      if (p.name === 'devis') return json({ content: [{ type: 'text', text: `Devis : ${(p.arguments.volume ?? 0) * 2} €` }], structuredContent: { prix: (p.arguments.volume ?? 0) * 2 } });
      return json({ content: [{ type: 'text', text: 'commandé' }] });
    }
    return { ok: true, statut: 200, hote: 'mcp.rendu.test', corps: JSON.stringify({ jsonrpc: '2.0', id: corps.id, error: { code: -32601, message: 'méthode inconnue' } }), entetes: { 'content-type': 'application/json' } };
  };
  const deps: DependancesDeLAppel = { noms: async () => ({ ok: true, valeur: ['rendu3d'] }), lire: async (n) => ({ ok: true, valeur: n === 'rendu3d' ? SERVEUR : null }), sortir };
  return { recus, appeler: (d: Parameters<typeof appelerUnConnecteur>[1]) => appelerUnConnecteur('rendu3d', d, deps) };
}

describe('un serveur MCP derrière un connecteur', () => {
  it('lit ses outils sur toutes les pages, en SSE, avec la session et la clé, à l’adresse exacte du serveur', async () => {
    const s = unServeur();
    const r = await parlerAUnServeurMcp({ action: 'outils' }, s.appeler);
    expect(r).toEqual({ ok: true, valeur: [
      { nom: 'devis', description: 'Prix d’une pièce', schema: { type: 'object', properties: { volume: { type: 'number' } } }, lecture: true },
      { nom: 'commander', description: 'Commande une impression', schema: { type: 'object' }, lecture: false },
    ] });
    expect(s.recus.map((x) => x.corps.method)).toEqual(['initialize', 'notifications/initialized', 'tools/list', 'tools/list']);
    expect(new Set(s.recus.map((x) => x.url))).toEqual(new Set(['https://mcp.rendu.test/mcp']));
    expect(s.recus[0]!.entetes).toMatchObject({ authorization: 'Bearer sk_3d', accept: 'application/json, text/event-stream' });
    expect(s.recus[0]!.entetes['mcp-protocol-version']).toBeUndefined();
    // La version que le serveur a choisie à l'initialisation est redite ensuite.
    expect(s.recus[2]!.entetes).toMatchObject({ 'mcp-session-id': 'S-42', 'mcp-protocol-version': '2025-03-26' });
  });
  it('appelle un outil : ses textes et ses données ; l’erreur JSON-RPC est dite', async () => {
    expect(await parlerAUnServeurMcp({ action: 'appeler', outil: 'devis', arguments: { volume: 60 }, essai: false }, unServeur().appeler))
      .toEqual({ ok: true, valeur: { erreur: false, texte: 'Devis : 120 €', donnees: { prix: 120 } } });
    const s = unServeur();
    expect(await parlerAUnServeurMcp({ action: 'appeler', outil: 'commander', arguments: {}, essai: false }, s.appeler)).toEqual({ ok: true, valeur: { erreur: false, texte: 'commandé' } });
    expect(s.recus.map((x) => x.corps.method)).toEqual(['initialize', 'notifications/initialized', 'tools/call']);
  });
  it('pendant un essai, n’appelle qu’un outil en lecture seule ; un outil qui écrit rend simule sans partir', async () => {
    const s = unServeur();
    expect(await parlerAUnServeurMcp({ action: 'appeler', outil: 'commander', arguments: {}, essai: true }, s.appeler)).toEqual({ ok: true, valeur: { erreur: false, texte: '', simule: true } });
    expect(s.recus.some((x) => x.corps.method === 'tools/call')).toBe(false);
    const l = unServeur();
    expect(await parlerAUnServeurMcp({ action: 'appeler', outil: 'devis', arguments: { volume: 1 }, essai: true }, l.appeler)).toMatchObject({ ok: true, valeur: { texte: 'Devis : 2 €' } });
    const absent = await parlerAUnServeurMcp({ action: 'appeler', outil: 'inconnu', arguments: {}, essai: true }, unServeur().appeler);
    expect(absent).toEqual({ ok: false, raison: 'the MCP server has no tool « inconnu »: devis, commander' });
  });
  it('un connecteur absent, un serveur qui refuse : la raison dite, jamais une exception', async () => {
    const deps: DependancesDeLAppel = { noms: async () => ({ ok: true, valeur: [] }), lire: async () => ({ ok: true, valeur: null }), sortir: async () => { throw new Error('jamais'); } };
    const r = await parlerAUnServeurMcp({ action: 'outils' }, (d) => appelerUnConnecteur('rendu3d', d, deps));
    expect(r.ok).toBe(false);
    const ferme: DependancesDeLAppel = { ...deps, lire: async () => ({ ok: true, valeur: SERVEUR }), sortir: async () => ({ ok: false, statut: 401, hote: 'mcp.rendu.test', corps: 'clé refusée' }) };
    expect(await parlerAUnServeurMcp({ action: 'outils' }, (d) => appelerUnConnecteur('rendu3d', d, ferme))).toEqual({ ok: false, raison: 'the MCP server answered 401: clé refusée' });
  });
  it('lit une réponse JSON, une liste, ou un flux SSE en plusieurs lignes', () => {
    expect(lesMessages('{"id":1}', 'application/json')).toEqual([{ id: 1 }]);
    expect(lesMessages('[{"id":1},{"id":2}]', undefined)).toEqual([{ id: 1 }, { id: 2 }]);
    expect(lesMessages('event: message\r\ndata: {"id":\r\ndata: 3}\r\n\r\n: ping\n\n', 'text/event-stream; charset=utf-8')).toEqual([{ id: 3 }]);
    expect(lesMessages('pas du json', 'application/json')).toEqual([]);
  });
  it('un en-tête hors de la liste ne sort pas ; la clé ne se remplace pas', async () => {
    let vus: Record<string, string> = {};
    const deps: DependancesDeLAppel = { noms: async () => ({ ok: true, valeur: [] }), lire: async () => ({ ok: true, valeur: SERVEUR }),
      sortir: async (_u, o) => { vus = o.entetes ?? {}; return { ok: true, statut: 200, hote: 'x', corps: '{}' }; } };
    await appelerUnConnecteur('rendu3d', { aLaBase: true, methode: 'POST', requete: {}, entetes: { accept: 'text/event-stream', 'mcp-session-id': 'a\r\nx: y', authorization: 'Bearer vol', cookie: 'c' } as never }, deps);
    expect(vus).toMatchObject({ accept: 'text/event-stream', authorization: 'Bearer sk_3d' });
    expect(vus['mcp-session-id']).toBeUndefined();
    expect(vus.cookie).toBeUndefined();
  });
});
