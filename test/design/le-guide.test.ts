/**
 * Le guide de design servi à Claude (Antoine, 25/11 : des sites aussi riches qu'en août) : une vitrine reçoit le guide
 * des pages publiques et la vérification de fin ; une app privée ni un jeu ne le reçoivent ; les règles suivent la nature
 * et ce que l'app porte, jamais celles de la méthode de l'ancien générateur.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { leGuideDeDesign } from '@/lib/design/le-guide';
import { unManifeste } from '../aides/un-manifeste';

describe('le guide de design', () => {
  it('un site reçoit le guide de la vitrine, ses pages, sa vérification ; aucune règle de méthode', () => {
    const g = leGuideDeDesign(unManifeste({ nature: 'site' }));
    expect(g.guide.join(' ')).toMatch(/tells a story[\s\S]*chapters come from what THIS trade is made of[\s\S]*at least four public pages[\s\S]*always a contact page[\s\S]*Before `build_preview`, check/);
    expect(g.regles.map((r) => r.id)).toContain('des-photos-reelles');
    expect(g.regles.map((r) => r.id)).not.toContain('iterer');
    expect(g.regles.map((r) => r.id)).not.toContain('la-mise-en-page-reprise');
  });
  it('une app privée n’a pas de vitrine, donc pas de guide de vitrine', () => {
    const g = leGuideDeDesign(unManifeste({ nature: 'app', roles: [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }],
      tables: [{ nom: 'note', libelle: 'Notes', appartenance: 'personnelle', lecture: ['gerant'], ecriture: ['gerant'], champs: [{ nom: 'texte', libelle: 'Texte', type: 'texte' }] }] }));
    expect(g.guide.join(' ')).not.toMatch(/chapters come from what THIS trade/);
  });
});

// Antoine, 27/11 : « j'ai demandé un blog et je le trouve très commun » ; toujours une page contact, au moins trois pages,
// une lettre d'information. Le guide nomme les pièces éditoriales, et chacune existe dans le gabarit.
describe('un site qui publie', () => {
  it('reçoit la page contact, les pièces éditoriales et la lettre, et chaque pièce nommée est exportée par le gabarit', () => {
    const texte = leGuideDeDesign(unManifeste({ nature: 'site' })).guide.join(' ');
    expect(texte).toMatch(/always a contact page/);
    expect(texte).toMatch(/publishes over time[\s\S]*<ArticleALaUne>[\s\S]*<CorpsDArticle>/);
    expect(texte).toMatch(/<InscriptionALaLettre>[\s\S]*Not on a site that has nothing new to send/);
    const piece = readFileSync(join(__dirname, '../../squelette/gabarit/src/briques/editorial.tsx'), 'utf8');
    for (const nom of ['ArticleALaUne', 'GrilleDArticles', 'EnTeteDArticle', 'CorpsDArticle', 'InscriptionALaLettre']) expect(piece, nom).toMatch(new RegExp(`export function ${nom}\\b`));
    expect(piece).toMatch(/export const tempsDeLecture/);
  });
});

describe('les défauts objectifs de l’accueil (Antoine, 26/11 : pas de quota de sections ni de photos)', () => {
  it('dit une image cassée et un titre principal absent ou en double ; jamais le nombre de sections ou de photos', async () => {
    const { lesEcartsDeLAccueil } = await import('@/lib/design/le-guide');
    const site = unManifeste({ nature: 'site' });
    expect(lesEcartsDeLAccueil(site, { sections: 1, photos: 0, photosCassees: 0, titres: 1 })).toEqual([]);
    const e = lesEcartsDeLAccueil(site, { sections: 1, photos: 0, photosCassees: 2, titres: 0 });
    expect(e).toEqual(['2 image(s) on the home page did not load', 'the home page has 0 <h1> titles; it needs exactly one']);
    const privee = unManifeste({ nature: 'app', roles: [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }],
      tables: [{ nom: 'note', libelle: 'Notes', appartenance: 'personnelle', lecture: ['gerant'], ecriture: ['gerant'], champs: [{ nom: 'texte', libelle: 'Texte', type: 'texte' }] }] });
    expect(lesEcartsDeLAccueil(privee, { sections: 0, photos: 0, photosCassees: 3, titres: 0 })).toEqual([]);
  });
});

// Antoine, 30/11 : « il y a des règles hardcodées de vavi alors qu'il faut suivre juste la direction artistique ». Une app
// privée ne recevait aucune ligne du langage (`langage: []`) et ses règles imposaient une coquille et une carte uniques.
describe('les écrans de travail suivent la direction', () => {
  const privee = (registre: 'outil' | 'editorial') => unManifeste({ nature: 'app', direction: { ...unManifeste({ nature: 'site' }).direction, registre },
    roles: [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }],
    tables: [{ nom: 'note', libelle: 'Notes', appartenance: 'personnelle', lecture: ['gerant'], ecriture: ['gerant'], champs: [{ nom: 'texte', libelle: 'Texte', type: 'texte' }] }] });
  it('une app privée reçoit le langage de ses écrans et le style de son registre', () => {
    const g = leGuideDeDesign(privee('outil'));
    const texte = g.langage.join(' ');
    expect(texte).toMatch(/shell of the work screens comes from `intention.chrome`/);
    expect(texte).toMatch(/What betrays a generated admin/);
    expect(texte).toMatch(/^.*Register outil/m);
    expect(leGuideDeDesign(privee('editorial')).langage.join(' ')).toMatch(/Register editorial/);
    expect(texte).not.toMatch(/six chapters|four real photos/);
  });
  it('la coquille et la carte sont des formes parmi d’autres, jamais imposées', () => {
    const regles = leGuideDeDesign(privee('outil')).regles;
    const coquille = regles.find((r) => r.id === 'la-coquille-de-travail')?.texte ?? '';
    expect(coquille).toMatch(/intention\.chrome/);
    expect(coquille).toMatch(/cette forme toute faite/);
    const haut = regles.find((r) => r.id === 'le-haut-des-pages')?.texte ?? '';
    expect(haut).toMatch(/une forme parmi d’autres/);
    expect(haut).not.toMatch(/range ses blocs dans des `<Carte>`/);
  });
  it('un site ne reçoit pas le langage des écrans de travail', () => {
    expect(leGuideDeDesign(unManifeste({ nature: 'site' })).langage.join(' ')).not.toMatch(/generated admin/);
  });
});
