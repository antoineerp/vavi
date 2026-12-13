import { describe, expect, it } from 'vitest';
import { lesComptesJamaisEntres, ATTENTE_DU_RAPPEL_MS, FENETRE_DU_RAPPEL_MS, laMigrationDuPremierPas, leCourrierDeRappel, lesComptesARappeler, lesComptesSansBranchement, lienDuPremierMessage } from '@/lib/administration/le-premier-pas';
import { ceQuiSupprime } from '../../scripts/appliquer-les-migrations';
import { laVraieConnexion, type UnCompte } from '@/lib/administration/le-tableau';

const maintenant = Date.parse('2026-12-08T12:00:00Z');
const il = (ms: number) => new Date(maintenant - ms).toISOString();
const compte = (id: string, age: number, o: Partial<UnCompte> = {}): UnCompte => ({ id, courriel: `${id}@exemple.fr`, creeLe: il(age), derniereConnexion: il(age - 60_000), ...o });
const vide = new Set<string>();
const faits = (comptes: UnCompte[], o: Partial<Parameters<typeof lesComptesARappeler>[0]> = {}) =>
  lesComptesARappeler({ comptes, branches: vide, rappeles: vide, avecUnProjet: vide, exclus: vide, maintenant, ...o }).map((c) => c.id);

describe('le rappel du branchement', () => {
  it('rappelle un compte connecté sans branchement ni projet, après 3 heures', () => {
    expect(faits([compte('a', ATTENTE_DU_RAPPEL_MS + 1000)])).toEqual(['a']);
  });
  it('attend 3 heures, et ne rappelle plus après 7 jours', () => {
    expect(faits([compte('tot', ATTENTE_DU_RAPPEL_MS - 1000), compte('vieux', FENETRE_DU_RAPPEL_MS + 1000)])).toEqual([]);
  });
  it('rappelle aussi le compte qui a demandé un code sans jamais le taper (13/12)', () => {
    expect(faits([compte('n', ATTENTE_DU_RAPPEL_MS * 2, { derniereConnexion: null })])).toEqual(['n']);
  });
  it('jamais un compte branché, déjà rappelé, avec un projet, administrateur ou sans adresse', () => {
    const age = ATTENTE_DU_RAPPEL_MS * 2;
    const comptes = [compte('b', age), compte('r', age), compte('p', age), compte('x', age), compte('s', age, { courriel: null })];
    expect(faits(comptes, { branches: new Set(['b']), rappeles: new Set(['r']), avecUnProjet: new Set(['p']), exclus: new Set(['x']) })).toEqual([]);
  });
});

describe('le courriel de rappel', () => {
  const o = { installer: 'https://claude.ai/customize/connectors?modal=add-custom-connector', commencer: 'https://www.vavi.dev/commencer', adresse: 'https://www.vavi.dev/api/mcp' };
  it('donne le lien pré-rempli, la page des étapes et l’adresse, au vous, et dit que c’est le seul rappel', () => {
    const m = leCourrierDeRappel({ langue: 'fr', ...o });
    for (const x of Object.values(o)) expect(m.texte).toContain(x);
    expect(m.texte).toMatch(/Ouvrez ce lien/);
    expect(m.texte).not.toMatch(/\btu\b|\bton\b|\bta\b/);
    expect(m.texte).toMatch(/seul rappel/);
  });
  it('existe en anglais', () => {
    expect(leCourrierDeRappel({ langue: 'en', ...o }).sujet).toMatch(/add vavi to Claude/);
  });
});

describe('la vraie connexion (13/12)', () => {
  it('la connexion que Supabase note à la création, avant d’envoyer le code, n’est pas une entrée', () => {
    // Les dates du compte du 13/12 : créé, « connecté », puis code envoyé, à quelques millisecondes.
    expect(laVraieConnexion({ creeLe: '2026-12-13T12:49:25.568Z', derniereConnexion: '2026-12-13T12:49:25.592Z', codeEnvoyeLe: '2026-12-13T12:49:25.614Z' })).toBeNull();
  });
  it('le code tapé, l’entrée par Google ou un retour plus tard comptent', () => {
    expect(laVraieConnexion({ creeLe: '2026-12-07T11:19:34.809Z', derniereConnexion: '2026-12-07T11:20:01.556Z', codeEnvoyeLe: '2026-12-07T11:19:34.862Z' })).toBe('2026-12-07T11:20:01.556Z');
    expect(laVraieConnexion({ creeLe: '2026-12-07T11:19:34.809Z', derniereConnexion: '2026-12-07T11:19:34.812Z', codeEnvoyeLe: null })).toBe('2026-12-07T11:19:34.812Z');
    expect(laVraieConnexion({ creeLe: '2026-12-01T08:00:00Z', derniereConnexion: '2026-12-09T08:00:00Z', codeEnvoyeLe: '2026-12-10T08:00:00Z' })).toBe('2026-12-09T08:00:00Z');
    expect(laVraieConnexion({ creeLe: '2026-12-01T08:00:00Z', derniereConnexion: null, codeEnvoyeLe: null })).toBeNull();
  });
  it('compte dans /admin ceux qui ne sont jamais entrés', () => {
    expect(lesComptesJamaisEntres([compte('a', 3600_000), compte('n', 3600_000, { derniereConnexion: null }), compte('x', 3600_000, { derniereConnexion: null })], new Set(['x']), '2026-11-09')).toBe(1);
  });
});

describe('le maillon mesuré dans /admin', () => {
  it('compte les comptes de la période connectés sans branchement, hors administrateurs', () => {
    const c = [compte('a', 3600_000), compte('b', 3600_000), compte('x', 3600_000), compte('n', 3600_000, { derniereConnexion: null }), compte('ancien', 40 * 86_400_000)];
    expect(lesComptesSansBranchement(c, new Set(['b']), new Set(['x']), '2026-11-09')).toBe(1);
  });
});

it('le lien du premier message ouvre une conversation neuve de Claude, le texte encodé', () => {
  expect(lienDuPremierMessage('Avec vavi, mon projet : ')).toBe(`https://claude.ai/new?q=${encodeURIComponent('Avec vavi, mon projet : ')}`);
});

it('la migration ne supprime aucune donnée et pose le rappel toutes les heures', () => {
  const sql = laMigrationDuPremierPas();
  expect(ceQuiSupprime(sql)).toBeNull();
  expect(sql).toMatch(/cron\.schedule\('vavi-relance-du-branchement'/);
});
