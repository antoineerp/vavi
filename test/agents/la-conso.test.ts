/**
 * Ce que les agents consomment et ce que le propriétaire règle (`lib/agents/la-conso.ts`, Antoine, 29/11) : les jetons lus
 * de la réponse d'Anthropic, le coût estimé (« — » pour un modèle sans prix, jamais 0), la pause (un essai et « Lancer
 * maintenant » passent), le plafond du mois (la course en cours comptée), le plafond écrit par la personne.
 */
import { describe, expect, it } from 'vitest';
import { ceQuiArreteLaCourse, laConsoDUnAgent, leCoutDuMois, leCoutEstime, lePlafondDuMois, lesJetonsDe, lireLaConso, lirePlafond, type Conso } from '@/lib/agents/la-conso';
import { lIssue } from '@/lib/agents/les-courses';

const conso = (x: Partial<Conso> = {}): Conso => ({ depuis: null, lignes: [], jetons: 0, plafond: null, enPause: [], ...x });

describe('la consommation des agents', () => {
  it('lit les jetons de la réponse, le cache compris en entrée', () => {
    expect(lesJetonsDe({ input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 5 })).toEqual({ entree: 105, sortie: 20 });
    expect(lesJetonsDe(undefined)).toEqual({ entree: 0, sortie: 0 });
    expect(lesJetonsDe({ input_tokens: -3, output_tokens: 'x' })).toEqual({ entree: 0, sortie: 0 });
  });

  it('estime le coût au prix public ; un modèle inconnu est « — », jamais 0', () => {
    expect(leCoutEstime({ entree: 1_000_000, sortie: 100_000 }, 'claude-sonnet-5-5')).toBeCloseTo(3);
    expect(leCoutEstime({ entree: 10, sortie: 10 }, 'un-autre')).toBeNull();
    const c = conso({ lignes: [{ agent: 'a', modele: 'claude-sonnet-5-5', courses: 2, entree: 500_000, sortie: 0 }, { agent: 'a', modele: 'inconnu', courses: 1, entree: 0, sortie: 0 }] });
    expect(laConsoDUnAgent(c, 'a')).toEqual({ courses: 3, jetons: { entree: 500_000, sortie: 0 }, cout: 1 });
    expect(leCoutDuMois(conso({ lignes: [{ agent: 'a', modele: 'inconnu', courses: 1, entree: 5, sortie: 0 }] }))).toBeNull();
  });

  it('lit la réponse de la base ; une forme fausse est un refus', () => {
    expect(lireLaConso({ lignes: [{ agent: 'a', modele: 'm', courses: 1, entree: 3, sortie: 4 }], jetons: 7, plafond: 10, en_pause: ['a'], depuis: '2026-11-01' }))
      .toEqual({ lu: true, valeur: { depuis: '2026-11-01', lignes: [{ agent: 'a', modele: 'm', courses: 1, entree: 3, sortie: 4 }], jetons: 7, plafond: 10, enPause: ['a'] } });
    expect(lireLaConso(null).lu).toBe(false);
    expect(lireLaConso({ jetons: 3 }).lu).toBe(false);
  });

  it('une pause arrête la course, sauf un essai ou « Lancer maintenant »', () => {
    const c = conso({ enPause: ['a'] });
    expect(ceQuiArreteLaCourse(c, 'a', { type: 'horaire' })).toMatch(/paused/);
    expect(ceQuiArreteLaCourse(c, 'a', { type: 'bouton' })).toMatch(/paused/);
    expect(ceQuiArreteLaCourse(c, 'a', { type: 'essai' })).toBeNull();
    expect(ceQuiArreteLaCourse(c, 'a', { type: 'appel', essai: true })).toBeNull();
    expect(ceQuiArreteLaCourse(c, 'a', { type: 'horaire', console: true })).toBeNull();
    expect(ceQuiArreteLaCourse(c, 'b', { type: 'horaire' })).toBeNull();
  });

  it('le plafond du mois compte la course en cours', () => {
    expect(lePlafondDuMois(conso({ jetons: 900 }), { entree: 0, sortie: 0 })).toBeNull();
    expect(lePlafondDuMois(conso({ jetons: 900, plafond: 1000 }), { entree: 50, sortie: 40 })).toBeNull();
    expect(lePlafondDuMois(conso({ jetons: 900, plafond: 1000 }), { entree: 60, sortie: 40 })).toMatch(/monthly AI token cap/);
    expect(lePlafondDuMois(conso({ plafond: 0 }), { entree: 0, sortie: 0 })).toMatch(/cap/);
  });

  it('lit le plafond écrit par la personne', () => {
    expect(lirePlafond('')).toEqual({ lu: true, valeur: null });
    expect(lirePlafond('2M')).toEqual({ lu: true, valeur: 2_000_000 });
    expect(lirePlafond('2,5 M')).toEqual({ lu: true, valeur: 2_500_000 });
    expect(lirePlafond('500k')).toEqual({ lu: true, valeur: 500_000 });
    expect(lirePlafond('2 000 000')).toEqual({ lu: true, valeur: 2_000_000 });
    expect(lirePlafond('1.500.000')).toEqual({ lu: true, valeur: 1_500_000 });
    expect(lirePlafond('beaucoup').lu).toBe(false);
    expect(lirePlafond('5000M').lu).toBe(false);
  });

  it('l’issue d’une course garde ses jetons et son modèle', () => {
    const c = { ok: true as const, resultat: 'ok', journal: [], ia: 1, operations: 0, duree: 4, jetons: { entree: 10, sortie: 2 }, modele: 'claude-sonnet-5-5' };
    expect(lIssue(c)).toMatchObject({ jetons_entree: 10, jetons_sortie: 2, modele: 'claude-sonnet-5-5' });
    expect(lIssue({ raison: 'x' })).not.toHaveProperty('jetons_entree');
  });
});
