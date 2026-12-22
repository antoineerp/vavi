/**
 * INCIDENT DU 22/12 (Antoine : « il faut des règles design pour que le site soit beaucoup plus humain, surtout pas une
 * succession d'information mais une histoire qui se raconte, avec des effets spécifiques ») : le guide décrivait l'accueil
 * comme une liste de blocs d'information (ouverture, preuve, offre, méthode, réalisations, contact), la direction n'avait
 * aucune place pour un récit, et le geste signature se choisissait dans un catalogue d'effets tout faits. Rouge sur le
 * code d'avant (3f412f9), vert après.
 */
import { describe, expect, it } from 'vitest';
import { leGuideAvantLeProjet, leGuideDeDesign, LE_RECIT_A_ECRIRE } from '@/lib/design/le-guide';
import { CE_QUI_TRAHIT, LE_LANGAGE, PAR_REGISTRE } from '@/lib/design/le-langage';
import { Intention } from '@/lib/backend/app/manifeste';
import { EXEMPLE_D_APP_JSON } from '@/lib/backend/app/l-exemple-d-app-json';
import { unManifeste } from '../aides/un-manifeste';

const site = unManifeste({ nature: 'site' });
const avecRecit = { ...site, direction: { ...site.direction, intention: { recit: 'Une personne hésite, découvre, essaie, et sa journée change.' } } };

describe('le site raconte une histoire (22/12)', () => {
  it('la direction a une place pour le récit, et l’exemple d’app.json la montre', () => {
    expect(Intention.safeParse({ recit: 'Un récit en chapitres.' }).success).toBe(true);
    expect(Intention.parse({ recit: 'Un récit.' })).toHaveProperty('recit');
    expect(JSON.stringify(EXEMPLE_D_APP_JSON)).toMatch(/"recit"/);
    expect(leGuideAvantLeProjet().direction.join(' ')).toMatch(/`recit`/);
  });
  it('l’accueil est un récit en chapitres liés, jamais une liste de blocs d’information', () => {
    const guide = leGuideDeDesign(avecRecit).guide.join(' ');
    expect(guide).toMatch(/tells a story in at least six chapters[\s\S]*never a list of information blocks[\s\S]*answers the question the previous one left/);
    expect(guide).not.toMatch(/six real sections/);
    expect(LE_LANGAGE.join(' ')).toMatch(/never a succession of information blocks[\s\S]*reordering the sections would break the story/);
    expect(CE_QUI_TRAHIT.join(' ')).toMatch(/stack of self-contained information blocks[\s\S]*instead, the story of `intention.recit`/);
  });
  it('humain : des gens, une voix, des scènes', () => {
    expect(LE_LANGAGE.join(' ')).toMatch(/Human before informative[\s\S]*the owner speaking in the first person[\s\S]*texts written as scenes/);
    expect(leGuideDeDesign(avecRecit).regles.map((r) => r.id)).toContain('le-recit');
  });
  it('l’effet signature vient du sujet et de son genre, écrit pour le site et vu par vavi en défilant', () => {
    const tout = LE_LANGAGE.join(' ');
    expect(tout).toMatch(/Effects belong to THIS subject and its genre[\s\S]*data-effet="<its name>"/);
    const effets = leGuideDeDesign(avecRecit).regles.find((r) => r.id === 'les-effets-de-studio')?.texte ?? '';
    expect(effets).toMatch(/vient du sujet et de son genre/);
  });
  it('une direction sans récit reçoit, en tête du guide, de l’écrire ; avec un récit, ou en reprise, rien', () => {
    expect(leGuideDeDesign(site).guide[0]).toBe(LE_RECIT_A_ECRIRE);
    expect(leGuideDeDesign(avecRecit).guide).not.toContain(LE_RECIT_A_ECRIRE);
    expect(leGuideDeDesign(site, { reprise: true }).guide).not.toContain(LE_RECIT_A_ECRIRE);
  });
  it('22/12 (PR 293) : aucun registre n’exige plus une bande inversée par page', () => {
    expect(Object.values(PAR_REGISTRE).join(' ')).not.toMatch(/at least one inverted band/);
  });
});
