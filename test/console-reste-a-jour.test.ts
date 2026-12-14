/**
 * LA PAGE D'UN PROJET SUIT CE QUE CLAUDE Y FAIT (Antoine, 02/12 : « Publier » restait grisé, la page ouverte avant la fin
 * du build ; « ce n'est pas très intuitif »). Rouge avant : la vue d'ensemble ne relisait rien.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lEtatDuProjetEnUneLigne } from '@/app/projets/[id]/l-etat-de-la-page';

const avant = { version: 22, apercuEmpreinte: 'a', enLigneEmpreinte: 'a', chantier: null };

describe('la vue d’ensemble reste à jour', () => {
  it('un nouvel aperçu, une mise en ligne, une version ou un travail ouvert changent l’état suivi', () => {
    const base = lEtatDuProjetEnUneLigne(avant);
    expect(lEtatDuProjetEnUneLigne({ ...avant, apercuEmpreinte: 'b' })).not.toBe(base);
    expect(lEtatDuProjetEnUneLigne({ ...avant, enLigneEmpreinte: null })).not.toBe(base);
    expect(lEtatDuProjetEnUneLigne({ ...avant, version: 23 })).not.toBe(base);
    expect(lEtatDuProjetEnUneLigne({ ...avant, chantier: { id: 'c' } as never })).not.toBe(base);
    expect(lEtatDuProjetEnUneLigne({ ...avant })).toBe(base);
  });
  it('chaque écran du projet pose le suivi (la mise en page), qui relit l’état et redessine', () => {
    expect(readFileSync('app/projets/[id]/layout.tsx', 'utf8')).toMatch(/<ResterAJour id=\{id\} etat=\{lEtatDuProjetEnUneLigne\(projet\)\} \/>/);
    const suivi = readFileSync('app/projets/[id]/rester-a-jour.tsx', 'utf8');
    expect(suivi).toMatch(/lEtatDeLaPage\(id\)/);
    expect(suivi).toMatch(/router\.refresh\(\)/);
  });
});

/** Antoine, 14/12 : « un bouton flottant publier […] sur toutes les pages » d'un projet. Rouge avant : seule la vue
 * d'ensemble avait « Publier ». */
describe('« Publier » flottant sur tous les écrans d’un projet', () => {
  const miseEnPage = readFileSync('app/projets/[id]/layout.tsx', 'utf8');
  it('la mise en page le montre dès que l’aperçu a des changements, avec l’état et le geste de la vue d’ensemble', () => {
    expect(miseEnPage).toMatch(/lEtatDeLaMiseEnLigne\(projet\) === 'a_publier'/);
    expect(miseEnPage).toMatch(/\{aPublier && <PublierFlottant publier=\{publier\.bind\(null, id\)\}/);
    expect(miseEnPage).toMatch(/leDroitDePublier\(/);
  });
  it('les refus d’offre sont une seule liste, lue par la vue d’ensemble et le bouton flottant', () => {
    expect(miseEnPage).toMatch(/REFUS_D_OFFRE\.includes/);
    expect(readFileSync('app/projets/[id]/page.tsx', 'utf8')).toMatch(/REFUS_D_OFFRE\.includes/);
  });
});
