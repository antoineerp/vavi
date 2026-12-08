/**
 * `estLibre` du gabarit (`src/lib/occupations.ts`) grise d'avance ce que la base refuserait (`periode.exclusive`,
 * `test/backend/incident-deux-reservations-du-meme-creneau.test.ts`) : la même règle, la foule comptée instant par instant.
 */
import { describe, expect, it } from 'vitest';
import { estLibre, estUnJourLibre, instantA, lesCreneaux } from '@/squelette/gabarit/src/lib/les-places';

const h = (x: string) => new Date(`2027-03-01T${x}:00+01:00`);
const o = (a: string, b: string) => ({ debut: h(a).toISOString(), fin: h(b).toISOString() });

describe('estLibre', () => {
  it('une place : un créneau qui touche sans chevaucher est libre, un qui chevauche ne l’est pas', () => {
    const prises = [o('09:00', '10:00')];
    expect(estLibre(prises, h('10:00'), h('11:00'))).toBe(true);
    expect(estLibre(prises, h('08:00'), h('09:00'))).toBe(true);
    expect(estLibre(prises, h('09:30'), h('10:30'))).toBe(false);
  });
  it('deux places : deux occupations qui se suivent ne s’additionnent pas, deux qui se recouvrent, si', () => {
    const prises = [o('09:00', '10:00'), o('10:00', '11:00'), o('09:30', '10:30')];
    expect(estLibre(prises, h('09:45'), h('10:15'), 2)).toBe(false);
    expect(estLibre(prises, h('10:30'), h('11:00'), 2)).toBe(true);
    expect(estLibre(prises, h('11:00'), h('12:00'), 1)).toBe(true);
  });
});

// 08/12 : les créneaux qu'un visiteur choisit suivent la même règle que la base (`incident-reserver-un-jour-ferme`).
describe('lesCreneaux et estUnJourLibre', () => {
  const horaires = { lun: [['09:00', '12:00'], ['14:00', '15:00']] as const };
  const avant = Date.parse('2027-01-01T00:00:00Z');
  it('l’heure d’un fuseau, été comme hiver', () => {
    expect(instantA('2027-01-04', '09:00').toISOString()).toBe('2027-01-04T08:00:00.000Z');
    expect(instantA('2027-07-05', '09:00').toISOString()).toBe('2027-07-05T07:00:00.000Z');
    expect(instantA('2027-01-04', '24:00').toISOString()).toBe('2027-01-04T23:00:00.000Z');
    expect(instantA('2027-01-04', '09:00', 'America/New_York').toISOString()).toBe('2027-01-04T14:00:00.000Z');
  });
  it('les créneaux tiennent dans chaque plage ; un pris, un trop proche sont grisés ; un jour fermé n’en a aucun', () => {
    const r = { horaires, occupations: [{ debut: '2027-01-04T09:00:00Z', fin: '2027-01-04T09:30:00Z' }], capacite: 1 };
    const c = lesCreneaux(r, '2027-01-04', 60, 30, avant);
    expect(c.map((x) => x.debut.toISOString().slice(11, 16))).toEqual(['08:00', '08:30', '09:00', '09:30', '10:00', '13:00']);
    expect(c.map((x) => x.libre)).toEqual([true, false, false, true, true, true]);
    expect(lesCreneaux(r, '2027-01-05', 60, 30, avant)).toEqual([]);
    const tard = lesCreneaux({ ...r, delai: 120 }, '2027-01-04', 60, 60, Date.parse('2027-01-04T07:30:00Z'));
    expect(tard.map((x) => x.libre)).toEqual([false, false, true, true]);
  });
  it('un jour : ouvert, pas fermé, dans l’horizon', () => {
    const r = { horaires: { lun: [['00:00', '24:00']] as const, mar: [['00:00', '24:00']] as const }, capacite: 1,
      occupations: [{ debut: '2027-01-05T00:00:00+01:00', fin: '2027-01-06T00:00:00+01:00' }], horizon: 30 };
    expect(estUnJourLibre(r, '2027-01-04', avant)).toBe(true);
    expect(estUnJourLibre(r, '2027-01-05', avant)).toBe(false);
    expect(estUnJourLibre(r, '2027-01-06', avant)).toBe(false);
    expect(estUnJourLibre(r, '2027-03-01', avant)).toBe(false);
  });
});
