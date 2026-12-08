import { describe, expect, it } from 'vitest';
import { lesLignesChangees } from '@/lib/projets/les-notes-changees';

describe('ce qui change dans les notes (08/12)', () => {
  it('rend les lignes retirées et ajoutées, titres et lignes vides ignorés, l’ordre gardé', () => {
    expect(lesLignesChangees('## Decisions\n- a\n\n- b\n## Requests\n- c', '## Decisions\n- b\n- d\n## Requests\n- c'))
      .toEqual({ retirees: ['- a'], ajoutees: ['- d'] });
  });
  it('rien avant, rien après : tout ajouté, tout retiré ; une ligne déplacée ne change rien', () => {
    expect(lesLignesChangees(null, '- a')).toEqual({ retirees: [], ajoutees: ['- a'] });
    expect(lesLignesChangees('- a', null)).toEqual({ retirees: ['- a'], ajoutees: [] });
    expect(lesLignesChangees('## A\n- x\n## B\n- y', '## A\n- y\n## B\n- x')).toEqual({ retirees: [], ajoutees: [] });
  });
  it('une ligne en double compte deux fois', () => {
    expect(lesLignesChangees('- a\n- a', '- a')).toEqual({ retirees: ['- a'], ajoutees: [] });
  });
});
