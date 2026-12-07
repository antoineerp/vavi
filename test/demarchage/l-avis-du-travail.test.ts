/**
 * L'avis du travail à valider (Antoine, 07/12 : « recevoir un courriel quand un agent a préparé quelque chose à valider ») :
 * un courriel par course, jamais par message ; il ne part qu'au propriétaire et aux invités qui ont le droit de valider ;
 * il ne nomme ni vavi ni Claude, et un nom ne casse pas l'en-tête.
 */
import { describe, expect, it } from 'vitest';
import { lAvisDuTravail, quiPrevenir } from '@/lib/demarchage/l-avis-du-travail';

describe('l’avis du travail à valider', () => {
  it('dit combien d’envois attendent, avec le lien, sans vavi ni Claude', () => {
    const a = lAvisDuTravail({ site: 'La boulangerie', agent: 'newsletter', nombre: 120, lien: 'https://boulangerie.fr/manage/valider', langue: 'fr' })!;
    expect(a.sujet).toBe('La boulangerie — 120 envois à valider');
    expect(a.texte).toContain('https://boulangerie.fr/manage/valider');
    expect(`${a.sujet}${a.texte}`).not.toMatch(/vavi|claude/i);
  });
  it('rien de préparé : aucun avis ; un nom sur deux lignes reste sur une', () => {
    expect(lAvisDuTravail({ site: 'x', agent: 'a', nombre: 0, lien: 'l', langue: 'fr' })).toBeNull();
    expect(lAvisDuTravail({ site: 'A\r\nBcc: x', agent: 'a', nombre: 1, lien: 'l', langue: 'en' })!.sujet).toBe('A Bcc: x — 1 send to approve');
  });
  it('prévient le propriétaire et les seuls invités qui valident, sans doublon', () => {
    expect(quiPrevenir('Moi@a.fr', [
      { courriel: 'claire@b.fr', droits: ['contenu', 'a_valider'] }, { courriel: 'paul@b.fr', droits: ['contenu'] }, { courriel: 'moi@a.fr', droits: ['a_valider'] },
    ])).toEqual([{ a: 'moi@a.fr', client: false }, { a: 'claire@b.fr', client: true }]);
    expect(quiPrevenir(null, [])).toEqual([]);
  });
});
