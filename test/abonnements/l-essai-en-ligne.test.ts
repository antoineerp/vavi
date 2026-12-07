/**
 * L'ESSAI EN LIGNE (Antoine, 06/12 : « 1er site en ligne gratuit 30 jours ») : un compte qui n'a jamais payé ni reçu
 * d'offert publie un projet de toute nature pendant 30 jours ; une seule fois ; au bout, le site se met en pause, rien
 * d'effacé. Rouge avant : `leDroitDePublier` refusait `aucune_offre` à tout compte sans offre.
 */
import { describe, expect, it } from 'vitest';
import { lEssaiAOuvrir, lEtat, lEtatAvecLOffert, leSiteEstServi, MOTIF_DE_L_ESSAI, type Abonnement, type Offert } from '@/lib/abonnements/les-offres';
import { leDroitDePublier, laVueDeLAbonnement, poserLEssaiDuDroit, type DependancesDesAbonnements } from '@/lib/abonnements/l-abonnement';
import { abonnementsSurSupabase } from '@/lib/abonnements/sur-supabase';

const JOUR = 24 * 60 * 60 * 1000;
const T = Date.parse('2026-12-06T09:00:00Z');
const MOI = 'aaaaaaaa-0000-4000-8000-00000000000a';
const ab: Abonnement = { offre: 'site', projetsEnPlus: 0, statut: 'canceled', finDePeriode: null, impayeDepuis: null, resilieALaFin: true };

type D = Pick<DependancesDesAbonnements, 'lAbonnement' | 'lOffert' | 'maintenant' | 'autresEnLigne'>;
const d = (x: { abonnement?: Abonnement | null; offert?: Offert | null; enLigne?: number; maintenant?: number } = {}): D => ({
  maintenant: x.maintenant ?? T,
  lAbonnement: async () => ({ lu: true, valeur: x.abonnement ? { ...x.abonnement, client: null, abonnement: null } : null }),
  lOffert: async () => ({ lu: true, valeur: x.offert ?? null }),
  autresEnLigne: async () => ({ lu: true, valeur: x.enLigne ?? 0 }),
});

describe('l’essai en ligne de 30 jours', () => {
  it('un compte neuf publie un projet, de toute nature, 30 jours à compter du geste', async () => {
    for (const nature of ['site', 'boutique', 'app'] as const) {
      const r = await leDroitDePublier(d(), MOI, 'p', { nature } as never);
      expect(r).toEqual({ lu: true, valeur: { permis: true, essai: { offre: 'boutique', projetsEnPlus: 0, jusquAu: new Date(T + 30 * JOUR).toISOString(), essai: true } } });
    }
  });
  it('une seule fois : un essai passé, un offert, un abonnement même résilié ne le rouvrent pas', async () => {
    const passe: Offert = { offre: 'boutique', projetsEnPlus: 0, jusquAu: new Date(T - JOUR).toISOString(), essai: true };
    expect(await leDroitDePublier(d({ offert: passe }), MOI, 'p', { nature: 'site' } as never)).toMatchObject({ valeur: { permis: false, pourquoi: 'aucune_offre' } });
    expect(await leDroitDePublier(d({ abonnement: ab }), MOI, 'p', { nature: 'site' } as never)).toMatchObject({ valeur: { permis: false, pourquoi: 'aucune_offre' } });
    expect(lEssaiAOuvrir(ab, null, T)).toBeNull();
  });
  it('pendant l’essai : un seul projet en ligne ; republier le même ne prend pas de place ; servi ; puis la pause au 31e jour', async () => {
    const essai = lEssaiAOuvrir(null, null, T)!;
    expect(await leDroitDePublier(d({ offert: essai, maintenant: T + 10 * JOUR }), MOI, 'p', { nature: 'app' } as never)).toEqual({ lu: true, valeur: { permis: true } });
    expect(await leDroitDePublier(d({ offert: essai, enLigne: 1, maintenant: T + 10 * JOUR }), MOI, 'q', { nature: 'site' } as never)).toMatchObject({ valeur: { permis: false, pourquoi: 'quota' } });
    const pendant = lEtatAvecLOffert(lEtat(null, T + 29 * JOUR), essai, T + 29 * JOUR);
    expect(pendant).toMatchObject({ etat: 'actif', essai: true, projets: 1 });
    expect(leSiteEstServi(pendant)).toBe(true);
    expect(leSiteEstServi(lEtatAvecLOffert(lEtat(null, T + 31 * JOUR), essai, T + 31 * JOUR))).toBe(false);
    expect(laVueDeLAbonnement(pendant, 'https://v/abonnement')).toMatchObject({ plan: 'free trial, online', choose_an_offer: 'https://v/abonnement' });
  });
  it('posé avant la mise en ligne ; s’il a été posé entre-temps, refusé', async () => {
    const poses: Offert[] = [];
    const essai = lEssaiAOuvrir(null, null, T)!;
    const x = { journal: () => {}, ouvrirLEssai: async (_c: string, o: Offert) => { poses.push(o); return { lu: true as const, valeur: poses.length === 1 }; } };
    expect(await poserLEssaiDuDroit(x, MOI, { permis: true, essai })).toEqual({ lu: true, valeur: true });
    expect(await poserLEssaiDuDroit(x, MOI, { permis: true, essai })).toEqual({ lu: true, valeur: false });
    expect(await poserLEssaiDuDroit(x, MOI, { permis: true })).toEqual({ lu: true, valeur: true });
    expect(poses).toHaveLength(2);
  });
  it('sur Supabase : posé sans jamais remplacer une ligne, relu comme essai par son motif', async () => {
    const appels: unknown[] = [];
    let ligne: Record<string, unknown> | null = null;
    const base = {
      from: () => ({
        upsert: (l: Record<string, unknown>, o: unknown) => { appels.push(o); const neuf = !ligne; if (neuf) ligne = l; return { select: async () => ({ data: neuf ? [{ compte: MOI }] : [], error: null }) }; },
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: ligne, error: null }) }) }),
      }),
      rpc: async () => ({ data: 0, error: null }),
    } as never;
    const s = abonnementsSurSupabase(base, '');
    const essai = lEssaiAOuvrir(null, null, T)!;
    expect(await s.ouvrirLEssai(MOI, essai)).toEqual({ lu: true, valeur: true });
    expect(await s.ouvrirLEssai(MOI, essai)).toEqual({ lu: true, valeur: false });
    expect(appels[0]).toEqual({ onConflict: 'compte', ignoreDuplicates: true });
    expect(ligne).toMatchObject({ motif: MOTIF_DE_L_ESSAI, offre: 'boutique' });
    expect(await s.lOffert(MOI)).toEqual({ lu: true, valeur: { ...essai } });
  });
});
