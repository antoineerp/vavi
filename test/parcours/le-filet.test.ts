import { describe, expect, it } from 'vitest';
import type { ParcoursJoue, PassageDeLaRecette } from '@/lib/parcours/le-cahier';
import { leFilet, leFiletTient } from '@/lib/parcours/le-filet';

const j = (nom: string, ok: boolean, x: Partial<ParcoursJoue> = {}): ParcoursJoue => ({ nom, role: null, ok, reussies: ok ? 2 : 1, total: 2,
  arret: ok ? null : { n: 2, etape: 'click « Envoyer »', pourquoi: 'no button', adresse: '/contact' }, capture: null, ...x });
const p = (empreinte: string, parcours: ParcoursJoue[], etat: PassageDeLaRecette['etat'] = 'joue'): PassageDeLaRecette => ({ etat, empreinte, le: '2026-12-08T10:00:00.000Z', parcours, declenche: 'apercu' });

describe('le filet avant « Publier » (08/12)', () => {
  it('rien à comparer : pas de passage en ligne, un passage non joué, ou la même version', () => {
    expect(leFilet(null, p('b', []))).toBeNull();
    expect(leFilet(p('a', [], 'injoue'), p('b', []))).toBeNull();
    expect(leFilet(p('a', [j('x', true)]), p('a', [j('x', false)]))).toBeNull();
  });
  it('tout ce qui passait passe encore : le filet tient, même avec un parcours nouveau qui casse', () => {
    const f = leFilet(p('a', [j('Accueil', true), j('Contact', true, { gestes: ['envoyer:contact'] })]), p('b', [j('Accueil', true), j('Contact', true, { gestes: ['envoyer:contact'] }), j('Nouveau', false)]))!;
    expect(f).toMatchObject({ marchaient: 2, marchentEncore: 2, casses: [], disparus: [], nonRejoues: [], gestesPerdus: [] });
    expect(leFiletTient(f)).toBe(true);
  });
  it('cassé, disparu, pas rejoué, geste perdu : chacun dit à part ; ce qui cassait déjà en ligne ne compte pas', () => {
    const f = leFilet(
      p('a', [j('Accueil', true), j('Contact', true, { gestes: ['envoyer:contact'] }), j('Tarifs', true), j('Compte', true, { role: 'membre' }), j('Déjà rouge', false)]),
      p('b', [j('Accueil', true), j('Contact', false), j('Compte', false, { role: 'membre', injoue: 'no browser' }), j('Déjà rouge', false)]))!;
    expect(f.marchaient).toBe(4);
    expect(f.marchentEncore).toBe(1);
    expect(f.casses.map((x) => [x.nom, x.arret?.n])).toEqual([['Contact', 2]]);
    expect(f.disparus).toEqual(['Tarifs']);
    expect(f.nonRejoues).toEqual(['Compte']);
    expect(f.gestesPerdus).toEqual(['envoyer:contact']);
    expect(leFiletTient(f)).toBe(false);
  });
  it('le même nom sous un autre rôle est un autre parcours', () => {
    const f = leFilet(p('a', [j('Tableau', true, { role: 'patron' })]), p('b', [j('Tableau', true, { role: 'employe' })]))!;
    expect(f.disparus).toEqual(['Tableau']);
  });
});
