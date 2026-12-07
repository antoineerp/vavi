/**
 * Le détail d'un chiffre du tableau de bord (/admin/<chiffre>, 07/12) : chaque tuile s'ouvre sur ce qu'elle compte, et les
 * comptes administrateurs n'y figurent jamais, comme dans la tuile.
 */
import { describe, expect, it } from 'vitest';
import { leDetail, estUnIndicateur, LES_INDICATEURS, type DonneesDuDetail } from '@/lib/administration/le-detail';
import { leTableau, sansLesAdministrateurs, type LeTableauBrut } from '@/lib/administration/le-tableau';

const MAINTENANT = Date.parse('2026-12-07T12:00:00Z');
const A = 'aaaaaaaa-0000-4000-8000-000000000001', MOI = 'cccccccc-0000-4000-8000-000000000003';
const P = 'dddddddd-0000-4000-8000-000000000001', Q = 'eeeeeeee-0000-4000-8000-000000000001';
const jours = Array.from({ length: 30 }, (_, i) => new Date(MAINTENANT - (29 - i) * 86_400_000).toISOString().slice(0, 10));
const comptes = [
  { id: A, courriel: 'client@x.fr', creeLe: '2026-12-05T08:00:00Z', derniereConnexion: '2026-12-06T08:00:00Z' },
  { id: MOI, courriel: 'moi@x.fr', creeLe: '2026-12-01T08:00:00Z', derniereConnexion: null },
];
const brut: LeTableauBrut = {
  projets: [
    { id: P, proprietaire: A, nom: 'La Boulangerie', cree_le: '2026-12-05T09:00:00Z', en_ligne: true, en_ligne_le: '2026-12-06T10:00:00Z', modifie_le: '2026-12-06T10:00:00Z', nature: 'site', visites: 3 },
    { id: Q, proprietaire: MOI, nom: 'Mon essai', cree_le: '2026-12-02T09:00:00Z', en_ligne: true, en_ligne_le: '2026-12-02T10:00:00Z', modifie_le: '2026-12-02T10:00:00Z', nature: 'app', visites: 50 },
  ],
  abonnements: [], offerts: [], reductions: [], tarifs: {}, ventes: [], gestes: [],
  builds_en_echec: [{ projet: P, le: '2026-12-05T09:30:00Z', ecarts: 1, premiere: { fichier: 'src/pages/index.tsx', fait: 'balise non fermée' } }, { projet: Q, le: '2026-12-02T09:30:00Z', ecarts: 2 }],
};
const admins = new Set([MOI]);
const donnees: DonneesDuDetail = {
  t: leTableau(sansLesAdministrateurs(brut, admins), comptes.filter((c) => !admins.has(c.id)), MAINTENANT, () => null), jours, admins,
  activite: { appels: [{ jour: '2026-12-06', compte: A, outil: 'apply_changes', appels: 4, refus: 1 }, { jour: '2026-12-06', compte: MOI, outil: 'apply_changes', appels: 90, refus: 0 }], builds: [], visites: [] },
  accueil: null,
  builds: [{ projet: P, vert: false, cree_le: '2026-12-05T09:30:00Z' }, { projet: P, vert: true, cree_le: '2026-12-05T09:40:00Z' }, { projet: Q, vert: true, cree_le: '2026-12-02T09:40:00Z' }],
  visites: [{ projet: P, jour: '2026-12-06', chemin: '/', referent: 'google.com' }, { projet: P, jour: '2026-12-06', chemin: '/contact', referent: null }, { projet: Q, jour: '2026-12-06', chemin: '/', referent: null }],
  dire: { etat: () => 'essai', date: (iso) => iso ?? '—', euros: (c) => (c === null ? '—' : `${c / 100} €`) },
};
const texte = (k: keyof typeof LES_INDICATEURS) => JSON.stringify(leDetail(k, donnees));

describe('le détail d’un chiffre du tableau de bord', () => {
  it('chaque tuile a son détail ; un autre mot n’en est pas un', () => {
    for (const k of Object.keys(LES_INDICATEURS)) expect(estUnIndicateur(k)).toBe(true);
    expect(estUnIndicateur('constructor')).toBe(false);
    expect(estUnIndicateur('toString')).toBe(false);
  });

  it('les inscrits : leur adresse, leur date, leurs projets', () => {
    const d = leDetail('inscrits', donnees);
    expect(d.tableaux[0]!.lignes).toEqual([['client@x.fr · nouveau', '2026-12-05T08:00:00Z', '2026-12-06T08:00:00Z', 'La Boulangerie (en ligne)', 'essai']]);
  });

  it('les projets : leur propriétaire, leur état, leurs builds', () => {
    expect(leDetail('projets', donnees).tableaux[0]!.lignes[0]).toEqual(['La Boulangerie · nouveau', 'client@x.fr', 'site', '2026-12-05T09:00:00Z', 'en ligne depuis le 2026-12-06T10:00:00Z', '1 · 1', '2026-12-06T10:00:00Z']);
  });

  it('les builds par projet, et chaque échec avec sa première erreur', () => {
    const d = leDetail('builds', donnees);
    expect(d.tableaux[0]!.lignes).toEqual([['La Boulangerie', 'client@x.fr', '1', '1', '50 %', '2026-12-05T09:40:00Z · réussi']]);
    expect(d.tableaux[1]!.lignes.map((l) => l[3])).toEqual(['src/pages/index.tsx — balise non fermée']);
    expect(d.notes.join(' ')).toContain('1 build(s) de projets d’administrateurs');
  });

  it('les visites par site et par page ; celles des sites d’administrateurs retirées et dites', () => {
    const d = leDetail('visites', donnees);
    expect(d.tableaux[0]!.lignes).toEqual([['La Boulangerie', 'client@x.fr', '2', '2']]);
    expect(d.serie!.reduce((n, j) => n + j.visites, 0)).toBe(2);
    expect(d.notes.join(' ')).toContain('1 visite(s) de sites d’administrateurs');
  });

  it('les appels et les comptes qui utilisent vavi, sans les administrateurs', () => {
    const d = leDetail('appels', donnees);
    expect(d.tableaux[0]!.lignes).toEqual([['apply_changes', '4', '1']]);
    expect(leDetail('actifs', donnees).tableaux[0]!.lignes.map((l) => l[0])).toEqual(['client@x.fr']);
  });

  it('aucun administrateur, aucun de leurs projets, dans aucun détail', () => {
    for (const k of Object.keys(LES_INDICATEURS) as (keyof typeof LES_INDICATEURS)[]) {
      expect(texte(k)).not.toContain('moi@x.fr');
      expect(texte(k)).not.toContain('Mon essai');
    }
  });

  it('une mesure illisible est dite, jamais un tableau vide', () => {
    const d = leDetail('accueil', donnees);
    expect(d.tableaux).toEqual([]);
    expect(d.notes[0]).toContain('ne se lisent pas');
    expect(leDetail('builds', { ...donnees, builds: null }).notes[0]).toContain('ne se lisent pas');
  });
});
