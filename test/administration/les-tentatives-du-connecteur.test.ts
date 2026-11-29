/**
 * Les tentatives de brancher vavi dans Claude (29/11) : le maillon entre la visite et le compte, que rien ne mesurait.
 * Une tentative autorisée par un administrateur ne compte pas ; une tentative sans accord compte toujours ; le compte créé
 * dans l'heure avant l'accord est « créé pour l'occasion ». Et l'adresse du connecteur ouverte dans un navigateur mène à
 * la page qui explique comment le brancher, au lieu d'une page vide.
 */
import { describe, expect, it, vi } from 'vitest';
import { lEmpreinteDeLaTentative, lesTentatives } from '@/lib/administration/les-tentatives-du-connecteur';

const A = 'aaaaaaaa-0000-4000-8000-000000000001', B = 'bbbbbbbb-0000-4000-8000-000000000002', MOI = 'cccccccc-0000-4000-8000-000000000003';
const comptes = [
  { id: A, courriel: 'a@x.fr', creeLe: '2026-11-29T08:00:00Z', derniereConnexion: null },
  { id: B, courriel: 'b@x.fr', creeLe: '2026-11-01T08:00:00Z', derniereConnexion: null },
  { id: MOI, courriel: 'moi@x.fr', creeLe: '2026-11-29T08:00:00Z', derniereConnexion: null },
];

describe('les tentatives de brancher vavi dans Claude', () => {
  it('ouvertes, autorisées, par un compte neuf, décrochées ; sans les administrateurs ni ce qui précède la période', () => {
    const t = lesTentatives([
      { jour: '2026-11-29', autorisee_le: '2026-11-29T08:10:00Z', compte: A },
      { jour: '2026-11-29', autorisee_le: '2026-11-29T09:00:00Z', compte: B },
      { jour: '2026-11-29', autorisee_le: null, compte: null },
      { jour: '2026-11-28', autorisee_le: null, compte: null },
      { jour: '2026-11-29', autorisee_le: '2026-11-29T08:05:00Z', compte: MOI },
      { jour: '2026-10-01', autorisee_le: null, compte: null },
    ], comptes, new Set([MOI]), '2026-10-31');
    expect(t).toEqual({ ouvertes: 4, autorisees: 2, parUnNouveauCompte: 1, decrochees: 2 });
  });
  it('rien d’ouvert : tout à zéro, jamais une division', () => {
    expect(lesTentatives([], comptes, new Set(), '2026-10-31')).toEqual({ ouvertes: 0, autorisees: 0, parUnNouveauCompte: 0, decrochees: 0 });
  });
  it('l’empreinte : la même pour la même demande, une autre pour un autre défi, rien pour une demande illisible', () => {
    const defi = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM';
    expect(lEmpreinteDeLaTentative('vavi.x', defi)).toMatch(/^[0-9a-f]{64}$/);
    expect(lEmpreinteDeLaTentative('vavi.x', defi)).toBe(lEmpreinteDeLaTentative('vavi.x', defi));
    expect(lEmpreinteDeLaTentative('vavi.x', defi.replace('E', 'F'))).not.toBe(lEmpreinteDeLaTentative('vavi.x', defi));
    for (const [c, d] of [[undefined, defi], ['vavi.x', undefined], ['vavi.x', 'court'], ['', defi], [['a'], defi]]) expect(lEmpreinteDeLaTentative(c, d)).toBeNull();
  });
});

vi.mock('@/lib/mcp/le-contexte-reel', () => ({ etatDeLAccesReel: () => ({}), leContexteReel: async () => ({}) }));

describe('l’adresse du connecteur ouverte dans un navigateur', () => {
  it('une personne (HTML) va à « Brancher vavi dans Claude » ; un client MCP garde son 405', async () => {
    process.env.VAVI_BASE_URL ??= 'https://www.vavi.dev';
    const { GET } = await import('@/app/api/mcp/route');
    const navigateur = GET(new Request('https://www.vavi.dev/api/mcp', { headers: { accept: 'text/html,application/xhtml+xml,*/*;q=0.8' } }));
    expect(navigateur.status).toBe(303);
    expect(new URL(navigateur.headers.get('location')!).pathname).toBe('/commencer');
    expect(GET(new Request('https://www.vavi.dev/api/mcp', { headers: { accept: 'application/json, text/event-stream' } })).status).toBe(405);
    expect(GET(new Request('https://www.vavi.dev/api/mcp')).status).toBe(405);
  });
});
