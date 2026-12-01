/**
 * L'offert sans limite (Antoine, 01/12 : publier autant de sites qu'il le souhaite, gratuitement, depuis son compte) :
 * posé depuis /admin sur un compte, il publie toute nature, sans plafond de projets ni fin, et l'emporte sur un abonnement payé.
 */
import { describe, expect, it } from 'vitest';
import { estSansLimite, JUSQU_AU_SANS_LIMITE, lEtat, lEtatAvecLOffert, lePeutPublier, lesProjetsDits, PROJETS_SANS_LIMITE } from '@/lib/abonnements/les-offres';
import { laVueDeLAbonnement } from '@/lib/abonnements/l-abonnement';
import { offrir, type DependancesDeLAdministration } from '@/lib/administration/les-gestes';

const T = Date.parse('2026-12-01T17:00:00Z');
const SANS = { offre: 'agence' as const, projetsEnPlus: 0, jusquAu: JUSQU_AU_SANS_LIMITE };

describe('l’offert sans limite', () => {
  it('publie toute nature, quel que soit le nombre de sites déjà en ligne', () => {
    const e = lEtatAvecLOffert({ etat: 'aucun' }, SANS, T);
    expect(e).toMatchObject({ etat: 'actif', offert: true, jusquAu: null, projets: PROJETS_SANS_LIMITE });
    for (const nature of ['site', 'boutique', 'app'] as const) expect(lePeutPublier(e, nature, 500)).toEqual({ permis: true });
  });
  it('l’emporte sur un abonnement payé ; un offert borné, non', () => {
    const paye = lEtat({ offre: 'site', projetsEnPlus: 0, statut: 'active', finDePeriode: '2026-12-20T00:00:00Z', impayeDepuis: null, resilieALaFin: false }, T);
    expect(lEtatAvecLOffert(paye, SANS, T)).toMatchObject({ offre: 'agence', projets: PROJETS_SANS_LIMITE });
    expect(lEtatAvecLOffert(paye, { offre: 'pro', projetsEnPlus: 0, jusquAu: '2027-12-01T00:00:00Z' }, T)).toBe(paye);
  });
  it('se dit « sans limite », jamais un million', () => {
    expect(lesProjetsDits(PROJETS_SANS_LIMITE, 'fr')).toBe('sans limite');
    expect(lesProjetsDits(5, 'fr')).toBe('5');
    expect(laVueDeLAbonnement(lEtatAvecLOffert({ etat: 'aucun' }, SANS, T), '/abonnement')).toMatchObject({ projects_online_allowed: 'unlimited', publishing: expect.stringContaining('without end') });
    expect(estSansLimite({ jusquAu: '2036-12-01T00:00:00Z' })).toBe(false);
  });
  it('se pose depuis /admin sur un compte qui existe, noté au journal', async () => {
    const poses: unknown[] = []; const notes: unknown[] = [];
    const d = { admin: 'x', cle: null, stripe: async () => new Response(), maintenant: T, existe: async (c: string) => c === 'aaaaaaaa-0000-4000-8000-00000000000a',
      poserLOffert: async (c: string, o: unknown) => { poses.push({ c, o }); return null; }, noter: async (g: string, c: string) => { notes.push({ g, c }); } } as unknown as DependancesDeLAdministration;
    expect(await offrir(d, { compte: 'aaaaaaaa-0000-4000-8000-00000000000a', offre: 'site', enPlus: '', mois: '', motif: 'moi', sansLimite: 'oui' })).toMatchObject({ fait: true });
    expect(poses).toEqual([{ c: 'aaaaaaaa-0000-4000-8000-00000000000a', o: { offre: 'agence', projetsEnPlus: 0, jusquAu: JUSQU_AU_SANS_LIMITE, motif: 'moi' } }]);
    expect(notes).toHaveLength(1);
    expect(await offrir(d, { compte: 'bbbbbbbb-0000-4000-8000-00000000000b', offre: 'site', enPlus: '', mois: '', motif: '', sansLimite: 'oui' })).toEqual({ fait: false, pourquoi: 'compte inconnu' });
  });
});
