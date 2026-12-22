/**
 * UN BRANCHEMENT LIÉ À UN PROJET NE LIT RIEN D'UN AUTRE (Antoine, 06/12 : un freelance qui lance un projet pour un client
 * ne doit repartir avec rien d'un autre client, « sûr par des moyens techniques »).
 *
 * Deux projets du même compte, A et B. Un accès lié à A : chaque outil qui nomme B est refusé et aucune lecture de B n'a
 * lieu ; la liste ne montre que A ; un projet ne se crée qu'au branchement vide, qui s'y lie ; l'accès porte son attache du
 * code au renouvellement ; un branchement d'un autre compte ne s'autorise pas. Rougit sur le code d'avant : `list_projects`
 * rendait A et B, et `read_files` sur B lisait B.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lesPaquetsDuGabarit, type Refus } from '@/lib/consignes';
import { schemaDuProjet } from '@/lib/relais/le-schema-d-une-app';
import { appelerUnOutil, DEFINITIONS, DEFINITIONS_DE_LA_VUE } from '@/lib/mcp/les-outils';
import type { Contexte } from '@/lib/mcp/les-gestes';
import { EXEMPLE_D_APP_JSON } from '@/lib/backend/app/l-exemple-d-app-json';
import { CHEMIN_DE_LA_MIGRATION_DES_BRANCHEMENTS, dansLaPortee, horsDeLaPortee, lAttacheDeLAdresse, laMigrationDesBranchements, type Branchement, type Branchements, type Portee } from '@/lib/mcp/la-portee';
import { defiDe, delivrer, echangerUnCode, inscrireUnClient, lireUnAcces, renouveler } from '@/lib/mcp/les-jetons';
import { autoriser } from '@/lib/mcp/l-autorisation';
import type { Projets } from '@/lib/projets/les-projets';
import { desProjetsEnMemoire } from '../aides/des-projets-en-memoire';
import { unMagasinEnMemoire } from '../aides/un-magasin-en-memoire';

const GABARIT = readFileSync(join(__dirname, '../../squelette/gabarit/package.json'), 'utf8');
const MOI = 'aaaaaaaa-0000-4000-8000-00000000000a';
const AUTRE = 'bbbbbbbb-0000-4000-8000-00000000000b';
const BASE = 'https://vavi.test';
const RETOUR = 'https://claude.ai/api/mcp/auth_callback';
const VERIFICATEUR = 'v'.repeat(50);

beforeAll(() => { process.env.VAVI_CLE_DES_JETONS = randomBytes(32).toString('base64'); });

/** Les branchements en mémoire, la même règle que `branchementsSurSupabase`. */
function desBranchementsEnMemoire(): Branchements & { readonly lignes: Map<string, Branchement> } {
  const lignes = new Map<string, Branchement>();
  return {
    lignes,
    async creer(compte, projet) { const attache = randomUUID(); lignes.set(attache, { attache, compte, projet, creeLe: new Date().toISOString(), invite: null }); return { lu: true, valeur: attache }; },
    async creerPourUnInvite(compte, courriel, projet) { const attache = randomUUID(); lignes.set(attache, { attache, compte, projet, creeLe: new Date().toISOString(), invite: courriel }); return { lu: true, valeur: attache }; },
    async lire(attache) { return { lu: true, valeur: lignes.get(attache) ?? null }; },
    async lister(compte) { return { lu: true, valeur: [...lignes.values()].filter((b) => b.compte === compte) }; },
    async lier(attache, projet) { const b = lignes.get(attache); if (!b || b.projet !== null) return { lu: true, valeur: false }; lignes.set(attache, { ...b, projet }); return { lu: true, valeur: true }; },
    async retirer(compte, attache) { if (lignes.get(attache)?.compte === compte) lignes.delete(attache); return { lu: true, valeur: true }; },
  };
}

/** Les projets, et chaque projet qu'un geste a nommé (le deuxième argument de chaque méthode). */
function espionne(p: Projets): { projets: Projets; nommes: Set<string> } {
  const nommes = new Set<string>();
  const projets = new Proxy(p, { get(cible, nom, r) {
    const f = Reflect.get(cible, nom, r) as unknown;
    return typeof f === 'function' ? (...a: unknown[]) => { if (typeof a[1] === 'string') nommes.add(a[1]); return (f as (...x: unknown[]) => unknown).apply(cible, a); } : f;
  } });
  return { projets, nommes };
}

const contexte = (projets: Projets, portee?: Portee, branchements?: Branchements): Contexte => ({
  compte: MOI, projets: dansLaPortee(projets, portee), magasin: unMagasinEnMemoire(), permis: lesPaquetsDuGabarit(GABARIT),
  adresse: BASE, refusPrecedents: new Map<string, Refus>(), scellerUnSecret: () => 'scelle',
  base: { rpc: async (f: string, a: Record<string, unknown>) => (f === 'create_app_schema' ? { data: schemaDuProjet(String(a.project_id)), error: null } : { data: null, error: null }) },
  construire: async () => { throw new Error('pas de build ici'); }, preRendre: async () => null,
  ...(portee ? { portee } : {}), ...(branchements ? { branchements } : {}),
} as unknown as Contexte);

const deuxProjets = async () => {
  const memoire = desProjetsEnMemoire();
  const a = await memoire.creer(MOI, 'Client A', JSON.stringify(EXEMPLE_D_APP_JSON));
  const b = await memoire.creer(MOI, 'Client B', JSON.stringify({ ...EXEMPLE_D_APP_JSON, nom: 'Client B' }));
  if (!a.lu || !b.lu) throw new Error('projets non créés');
  await memoire.ecrireLesNotes(MOI, b.valeur.id, '## Client\n- Secret de B', null);
  return { memoire, A: a.valeur.id, B: b.valeur.id };
};

const rendu = async (c: Contexte, outil: string, args: Record<string, unknown>) => {
  const r = await appelerUnOutil(c, outil, args);
  if (!r.connu || 'invalide' in r) throw new Error(`${outil} : ${'invalide' in r ? r.invalide : 'inconnu'}`);
  return r.rendu as Record<string, unknown>;
};

const TOUS = { ...DEFINITIONS, ...DEFINITIONS_DE_LA_VUE } as Record<string, { entree: { shape?: Record<string, unknown> } }>;
const AVEC_UN_PROJET = Object.keys(TOUS).filter((n) => 'project' in (TOUS[n]!.entree.shape ?? {}));

describe('un branchement lié à un seul projet', () => {
  it('les seuls outils sans champ « project » sont la liste et la création', () => {
    expect(Object.keys(TOUS).filter((n) => !AVEC_UN_PROJET.includes(n)).sort()).toEqual(['create_project', 'list_projects']);
  });

  it('chaque outil qui nomme un autre projet est refusé, et cet autre projet n’est jamais lu', async () => {
    const { memoire, A, B } = await deuxProjets();
    const { projets, nommes } = espionne(memoire);
    const c = contexte(projets, { attache: randomUUID(), projet: A });
    for (const outil of AVEC_UN_PROJET) {
      const r = await rendu(c, outil, { project: B });
      expect(r, outil).toMatchObject({ refuse: true, code: 'hors_du_branchement' });
      expect(JSON.stringify(r)).not.toMatch(/Client B|Secret de B/);
    }
    expect(nommes.has(B)).toBe(false);
  });

  it('la liste ne montre que son projet ; son projet se lit, ses notes comprises', async () => {
    const { memoire, A, B } = await deuxProjets();
    const c = contexte(memoire, { attache: randomUUID(), projet: A });
    const l = await rendu(c, 'list_projects', {});
    expect((l.projects as { id: string }[]).map((p) => p.id)).toEqual([A]);
    const f = await rendu(c, 'read_files', { project: A, paths: ['app.json'] });
    expect(f.ok).toBe(true);
    // Sans portée (le connecteur commun), comme avant : les deux.
    const tous = await rendu(contexte(memoire), 'list_projects', {});
    expect((tous.projects as { id: string }[]).map((p) => p.id).sort()).toEqual([A, B].sort());
  });

  it('les projets vus à travers la portée : tout autre se dit inconnu, quel que soit le geste', async () => {
    const { memoire, A, B } = await deuxProjets();
    const p = dansLaPortee(memoire, { attache: randomUUID(), projet: A });
    expect((await p.fichiers(MOI, B)).lu).toBe(false);
    expect((await p.notes(MOI, B)).lu).toBe(false);
    expect((await p.lire(MOI, B)).lu).toBe(false);
    expect((await p.notes(MOI, A)).lu).toBe(true);
  });

  it('un branchement lié ne crée pas un deuxième projet, et ne dit jamais le nom d’un autre', async () => {
    const { memoire, A } = await deuxProjets();
    const c = contexte(memoire, { attache: randomUUID(), projet: A }, desBranchementsEnMemoire());
    const r = await rendu(c, 'create_project', { app_json: { ...EXEMPLE_D_APP_JSON, nom: 'Client B' } });
    expect(r).toMatchObject({ refuse: true, code: 'hors_du_branchement' });
    const l = await memoire.lister(MOI);
    expect(l.lu && l.valeur.length).toBe(2);
  });

  it('un branchement vide crée son projet sans regarder les autres, et s’y lie', async () => {
    const { memoire } = await deuxProjets();
    const b = desBranchementsEnMemoire();
    const attache = (await b.creer(MOI, null) as { valeur: string }).valeur;
    const c = contexte(memoire, { attache, projet: null }, b);
    expect((await rendu(c, 'list_projects', {})).projects).toEqual([]);
    // Le même nom qu'un projet du compte : aucun refus « projet du même nom », qui dirait l'autre projet.
    const r = await rendu(c, 'create_project', { app_json: { ...EXEMPLE_D_APP_JSON, nom: 'Client B' } });
    expect(r.ok).toBe(true);
    expect(b.lignes.get(attache)?.projet).toBe(r.project);
  });
});

describe('l’accès porte son branchement', () => {
  const unCode = async (resource: string, portee?: string, b = desBranchementsEnMemoire()) => {
    const client = inscrireUnClient({ redirect_uris: [RETOUR], client_name: 'Claude' });
    if (!client.lu) throw new Error(client.pourquoi);
    const a = await autoriser({ client_id: client.valeur.client_id, redirect_uri: RETOUR, code_challenge: defiDe(VERIFICATEUR), code_challenge_method: 'S256',
      resource, jeton: 'session', ...(portee ? { portee } : {}) }, { compteDeLaSession: async () => MOI, branchements: b }, Date.now(), BASE);
    return { a, client: client.valeur.client_id };
  };

  it('du code au renouvellement, pour l’adresse d’un branchement de ce compte', async () => {
    const b = desBranchementsEnMemoire();
    const attache = (await b.creer(MOI, null) as { valeur: string }).valeur;
    const { a, client } = await unCode(`${BASE}/api/mcp/lien/${attache}`, undefined, b);
    if (!a.lu) throw new Error(a.pourquoi);
    const acces = echangerUnCode(new URL(a.valeur.redirection).searchParams.get('code'), client, RETOUR, VERIFICATEUR);
    if (!acces.lu) throw new Error(acces.pourquoi);
    expect(acces.valeur.attache).toBe(attache);
    const jetons = delivrer(acces.valeur);
    expect(lireUnAcces(jetons.access_token)).toMatchObject({ lu: true, valeur: { attache } });
    const r = renouveler(jetons.refresh_token, client);
    expect(r).toMatchObject({ lu: true, valeur: { attache } });
    expect(delivrer((r as { valeur: Parameters<typeof delivrer>[0] }).valeur).access_token).toBeTruthy();
  });

  it('jamais pour le branchement d’un autre compte', async () => {
    const b = desBranchementsEnMemoire();
    const attache = (await b.creer(AUTRE, null) as { valeur: string }).valeur;
    const { a } = await unCode(`${BASE}/api/mcp/lien/${attache}`, undefined, b);
    expect(a.lu).toBe(false);
  });

  it('le choix « un nouveau projet seulement » de la page crée un branchement vide de ce compte', async () => {
    const b = desBranchementsEnMemoire();
    const { a } = await unCode(`${BASE}/api/mcp`, 'nouveau', b);
    expect(a.lu).toBe(true);
    expect([...b.lignes.values()]).toMatchObject([{ compte: MOI, projet: null }]);
  });

  it('l’adresse d’un branchement se lit, une autre non ; sans portée rien n’est refusé', () => {
    const x = randomUUID();
    expect(lAttacheDeLAdresse(`${BASE}/api/mcp/lien/${x}/`, BASE)).toBe(x);
    expect(lAttacheDeLAdresse(`${BASE}/api/mcp`, BASE)).toBeNull();
    expect(lAttacheDeLAdresse(`https://ailleurs.test/api/mcp/lien/${x}`, BASE)).toBeNull();
    expect(horsDeLaPortee(undefined, { project: x })).toBeNull();
  });

  it('la migration écrite est celle de la source', () => {
    expect(readFileSync(join(process.cwd(), CHEMIN_DE_LA_MIGRATION_DES_BRANCHEMENTS), 'utf8')).toBe(laMigrationDesBranchements());
  });
});
