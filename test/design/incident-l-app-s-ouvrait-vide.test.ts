/**
 * Antoine, 29/11 : « Peux-tu comparer ce que tu as fait avec ce qu'a généré vavi ? Ton approche semble bien meilleure. »
 * La maquette de Claude seul ouvrait sur des affaires d'exemple marquées et le savoir du métier à l'écran ; l'app
 * « Direction commerciale » de vavi, sur des écrans vides (`exemples: []` partout, recopié du modèle d'app.json), son
 * savoir caché dans les consignes des agents, ses affaires en cartes empilées (une étape en `choix`), et ses règles noyées
 * sous celles d'une vitrine qu'elle n'a pas. Chaque attente ci-dessous rougit sur le code d'avant.
 */
import { describe, expect, it } from 'vitest';
import { leGuideDeDesign } from '@/lib/design/le-guide';
import { EXEMPLE_D_APP_JSON } from '@/lib/backend/app/l-exemple-d-app-json';
import { INSTRUCTIONS_DU_SERVEUR } from '@/lib/consignes/instructions';
import { MODES_D_EMPLOI } from '@/lib/mcp/les-gestes';
import { REGLAGES } from '@/lib/consignes/la-console';
import { lesTablesSansExemple } from '@/squelette/les-tables-sans-exemple';
import { unManifeste } from '../aides/un-manifeste';

const ROLES = [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }];
const affaires = (x: Record<string, unknown> = {}) => ({ nom: 'affaires', libelle: 'Affaires', appartenance: 'organisation', lecture: ['gerant'], ecriture: ['gerant'],
  champs: [{ nom: 'titre', libelle: 'Titre', type: 'texte', obligatoire: true }], ...x });
const PRIVEE = unManifeste({ nature: 'app', roles: ROLES, tables: [affaires()] });
const AVEC_VITRINE = unManifeste({ nature: 'app', roles: [...ROLES, { nom: 'client', libelle: 'Client', obtenu: 'inscription' }],
  resultat: 'affaires', tables: [affaires({ appartenance: 'personnelle', lecture: ['gerant', 'client'], ecriture: ['gerant', 'client'], exemples: [{ titre: 'Une affaire (exemple)' }] })] });
const VITRINE = ['l-en-tete-de-la-vitrine', 'le-pied-de-la-vitrine', 'la-composition', 'les-sections-pretes', 'les-ornements', 'le-dessin', 'pas-de-cartes-pareilles', 'des-photos-reelles'];
const PAGE = "import { useLecture } from '@/lib/donnees';\nexport default function P() { useLecture('affaires'); return null; }\n";

describe('une app privée reçoit les règles de ses écrans, pas celles d’une vitrine', () => {
  it('ni en-tête, ni pied, ni sections, ni ornements, ni dessin, ni photos de vitrine', () => {
    const ids = leGuideDeDesign(PRIVEE).regles.map((r) => r.id);
    expect(ids.filter((id) => VITRINE.includes(id))).toEqual([]);
  });
  it('une app à vitrine les garde toutes', () => {
    const ids = leGuideDeDesign(AVEC_VITRINE).regles.map((r) => r.id);
    expect(VITRINE.filter((id) => !ids.includes(id))).toEqual([]);
  });
  it('ses écrans portent le savoir du métier, et ce qui avance par étapes déclare un cycle', () => {
    const ids = leGuideDeDesign(PRIVEE).regles.map((r) => r.id);
    expect(ids).toContain('le-savoir-du-metier');
    expect(ids).toContain('ce-qui-avance');
  });
});

describe('une app s’ouvre pleine', () => {
  it('le modèle d’app.json montré à Claude donne des exemples à chaque table', () => {
    expect((EXEMPLE_D_APP_JSON.tables as readonly { nom: string; exemples: readonly unknown[] }[]).filter((t) => t.exemples.length === 0).map((t) => t.nom)).toEqual([]);
  });
  it('les consignes disent que l’app s’ouvre pleine et que le savoir du métier est à Claude', () => {
    expect(INSTRUCTIONS_DU_SERVEUR).toMatch(/An app opens full and expert/);
    expect(INSTRUCTIONS_DU_SERVEUR).toMatch(/stages, methods and vocabulary, which you bring/);
  });
  it('le build vert nomme la table qu’un écran montre sans exemple', () => {
    const arbre = new Map([['src/pages/index.tsx', PAGE]]);
    expect(lesTablesSansExemple(PRIVEE, arbre)).toEqual(['affaires']);
  });
  it('et se tait quand elle a ses exemples, quand aucun écran ne la montre, pour un contenu ou hors d’une app', () => {
    const arbre = new Map([['src/pages/index.tsx', PAGE]]);
    expect(lesTablesSansExemple(unManifeste({ nature: 'app', roles: ROLES, tables: [affaires({ exemples: [{ titre: 'Une affaire (exemple)' }] })] }), arbre)).toEqual([]);
    expect(lesTablesSansExemple(PRIVEE, new Map([['src/pages/index.tsx', 'export default function P() { return null; }']]))).toEqual([]);
    expect(lesTablesSansExemple(unManifeste({ nature: 'app', roles: ROLES, tables: [affaires({ contenu: true, exemples: [{ titre: 'x' }] })] }), arbre)).toEqual([]);
    expect(lesTablesSansExemple(unManifeste({ nature: 'site' }), arbre)).toEqual([]);
  });
});

describe('l’état du projet ne rend plus tous les pas à pas', () => {
  it('chaque mode d’emploi a sa ligne, et chaque réglage de la console un mode d’emploi', () => {
    expect(Object.keys(MODES_D_EMPLOI).sort()).toEqual(['google_client', 'google_verification', 'key_connector', 'linkedin_client', 'marketing_plan', 'meta_client', 'n8n', 'one_project_per_client']);
    for (const r of Object.keys(REGLAGES)) expect(Object.keys(MODES_D_EMPLOI)).toContain(r.replace('client_', '') + '_client');
  });
});
