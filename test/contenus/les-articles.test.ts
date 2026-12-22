/**
 * Les articles écrits dans la console (Antoine, 22/12 : « Oui, pour tous les projets ») : `src/articles-du-site.json`, relu de la
 * même façon par le build de l'app, l'app, la console et le pré-rendu ; la page `$id` qui déclare `contenu = 'articles'`.
 */
import { describe, expect, it } from 'vitest';
import { avecLArticle, lEtatDesArticles, sansLArticle } from '@/lib/contenus/les-articles';
import { blocsDuTexte, idDuTitre, lesArticlesLus, articlesTries, morceauxEnLigne, textePlat } from '@/squelette/gabarit/src/lib/articles-lus';
import { faitsDeLApp, DeclarationIllisible } from '@/squelette/gabarit/src/lib/faits';
import { lesAdressesAPreRendre } from '@/lib/seo/le-pre-rendu';

const UN = { id: 'apprendre-le-velo', titre: 'Apprendre le vélo', chapeau: 'Une introduction.', date: '2026-12-20', texte: 'Un paragraphe.' };

describe('src/articles-du-site.json relu', () => {
  it('absent ou vide : aucun article ; bien formé : les articles, du plus récent au plus ancien', () => {
    expect(lesArticlesLus(undefined)).toEqual({ ok: true, articles: [] });
    const r = lesArticlesLus(JSON.stringify({ articles: [UN, { ...UN, id: 'plus-recent', date: '2026-12-22', photo: 'adulte', rubrique: 'Vélo-école' }] }));
    expect(r.ok && articlesTries(r.articles).map((a) => a.id)).toEqual(['plus-recent', 'apprendre-le-velo']);
    expect(r.ok && r.articles[1]).toMatchObject({ photo: 'adulte', rubrique: 'Vélo-école', description: null });
  });
  it('mal formé : l’article fautif et le champ sont nommés (le build s’arrête sur ce message)', () => {
    expect(lesArticlesLus('{')).toMatchObject({ ok: false });
    expect(lesArticlesLus(JSON.stringify([UN]))).toMatchObject({ ok: false, detail: expect.stringContaining('{ "articles": [ … ] }') });
    expect(lesArticlesLus(JSON.stringify({ articles: [{ ...UN, date: '22/12/2026' }] }))).toMatchObject({ ok: false, detail: expect.stringMatching(/« apprendre-le-velo ».*« date »/) });
    expect(lesArticlesLus(JSON.stringify({ articles: [{ ...UN, date: '2026-02-30' }] }))).toMatchObject({ ok: false });
    expect(lesArticlesLus(JSON.stringify({ articles: [{ ...UN, id: 'Avec Espace' }] }))).toMatchObject({ ok: false, detail: expect.stringContaining('« id »') });
    expect(lesArticlesLus(JSON.stringify({ articles: [UN, UN] }))).toMatchObject({ ok: false, detail: expect.stringContaining('deux articles') });
    expect(lesArticlesLus(JSON.stringify({ articles: [{ ...UN, photo: { source: 'http://non-chiffre.test/a.jpg', largeur: 1, hauteur: 1 } }] }))).toMatchObject({ ok: false });
  });
  it('l’adresse d’un titre : sans accents, courte, unique', () => {
    expect(idDuTitre('Où rouler à vélo autour du Puy-en-Velay ?')).toBe('ou-rouler-a-velo-autour-du-puy-en-velay');
    expect(idDuTitre('Œuvre', new Set(['oeuvre']))).toBe('oeuvre-2');
    expect(idDuTitre('!!!')).toBe('article');
  });
});

describe('le texte d’un article', () => {
  it('paragraphes, intertitres, listes, citation', () => {
    const b = blocsDuTexte('Premier\nsuite.\n\n## Un titre\nUn paragraphe juste dessous.\n\n- un\n- deux\n\n1. a\n2) b\n\n> Citée\n> sur deux lignes\n\n### Petit titre');
    expect(b).toEqual([
      { type: 'paragraphe', texte: 'Premier suite.' }, { type: 'intertitre', niveau: 2, texte: 'Un titre' }, { type: 'paragraphe', texte: 'Un paragraphe juste dessous.' },
      { type: 'liste', ordonnee: false, elements: ['un', 'deux'] }, { type: 'liste', ordonnee: true, elements: ['a', 'b'] },
      { type: 'citation', texte: 'Citée sur deux lignes' }, { type: 'intertitre', niveau: 3, texte: 'Petit titre' },
    ]);
  });
  it('gras, italique, liens ; un lien vers une adresse non permise reste du texte', () => {
    expect(morceauxEnLigne('Voir **les tarifs** et *nos* [prix](/tarifs), [mail](mailto:a@b.fr) ou [piège](javascript:alert(1)).')).toEqual([
      { type: 'texte', texte: 'Voir ' }, { type: 'gras', texte: 'les tarifs' }, { type: 'texte', texte: ' et ' }, { type: 'italique', texte: 'nos' }, { type: 'texte', texte: ' ' },
      { type: 'lien', texte: 'prix', vers: '/tarifs' }, { type: 'texte', texte: ', ' }, { type: 'lien', texte: 'mail', vers: 'mailto:a@b.fr' }, { type: 'texte', texte: ' ou ' },
      { type: 'texte', texte: 'piège' }, { type: 'texte', texte: ').' },
    ]);
    expect(textePlat('## Titre\n\n- **un** point')).toBe('Titre\nun point');
  });
});

describe('la console écrit les articles', () => {
  const avant = JSON.stringify({ articles: [UN] });
  it('un nouvel article : son adresse tirée de son titre, en tête du fichier', () => {
    const r = avecLArticle(avant, { titre: 'Les premiers tours de roue', chapeau: 'Dès 3 ans.', date: '2026-12-22', texte: '## Équilibre\n\nD’abord.', photo: 'enfant' });
    expect(r).toMatchObject({ ok: true, id: 'les-premiers-tours-de-roue' });
    const lus = lesArticlesLus(r.ok ? r.texte : '');
    expect(lus.ok && lus.articles.map((a) => a.id)).toEqual(['les-premiers-tours-de-roue', 'apprendre-le-velo']);
  });
  it('un article changé garde son adresse et sa photo quand la photo n’est pas touchée', () => {
    const avec = JSON.stringify({ articles: [{ ...UN, photo: 'adulte' }] });
    const r = avecLArticle(avec, { titre: 'Un tout autre titre', chapeau: 'C.', date: '2026-12-21', texte: 'T.' }, 'apprendre-le-velo');
    const lus = lesArticlesLus(r.ok ? r.texte : '');
    expect(lus.ok && lus.articles[0]).toMatchObject({ id: 'apprendre-le-velo', titre: 'Un tout autre titre', photo: 'adulte' });
    const sans = avecLArticle(avec, { titre: 'T', chapeau: 'C.', date: '2026-12-21', texte: 'T.', photo: null }, 'apprendre-le-velo');
    expect(lesArticlesLus(sans.ok ? sans.texte : '')).toMatchObject({ ok: true, articles: [{ photo: null }] });
  });
  it('ce qui manque est dit avec le nom du champ du formulaire ; un article disparu aussi', () => {
    expect(avecLArticle(avant, { titre: '', chapeau: 'C', date: '2026-12-22', texte: 'T' })).toMatchObject({ ok: false, detail: expect.stringContaining('« Titre »') });
    expect(avecLArticle(avant, { titre: 'T', chapeau: 'C', date: 'demain', texte: 'T' })).toMatchObject({ ok: false, detail: expect.stringContaining('« Date »') });
    expect(avecLArticle(avant, { titre: 'T', chapeau: 'C', date: '2026-12-22', texte: 'T' }, 'disparu')).toMatchObject({ ok: false });
    expect(avecLArticle('{', { titre: 'T', chapeau: 'C', date: '2026-12-22', texte: 'T' })).toMatchObject({ ok: false });
  });
  it('retirer un article', () => {
    const r = sansLArticle(avant, 'apprendre-le-velo');
    expect(lesArticlesLus(r.ok ? r.texte : '')).toEqual({ ok: true, articles: [] });
    expect(sansLArticle(avant, 'autre')).toMatchObject({ ok: false });
  });
  it('l’écran sait quelle page sert les articles', () => {
    const fichiers = new Map([['src/pages/blog.tsx', 'export const titre = "Blog";'], ['src/pages/blog/$id.tsx', "export const contenu = 'articles';\nexport default function A() { return null; }"], ['src/articles-du-site.json', avant]]);
    expect(lEtatDesArticles(fichiers)).toMatchObject({ page: '/blog/:id', articles: [{ id: 'apprendre-le-velo' }], illisible: null });
    expect(lEtatDesArticles(new Map([['src/pages/blog.tsx', '']]))).toMatchObject({ page: null });
  });
});

describe('la page qui sert les articles', () => {
  it('se déclare dans une page à un paramètre, une seule fois ; un `contenu` qui n’est pas un texte n’est pas cette déclaration', () => {
    expect(faitsDeLApp([{ fichier: 'blog/$id.tsx', source: "export const contenu = 'articles';" }]).pages[0]).toMatchObject({ chemin: '/blog/:id', contenu: 'articles' });
    expect(() => faitsDeLApp([{ fichier: 'blog.tsx', source: "export const contenu = 'articles';" }])).toThrow(DeclarationIllisible);
    expect(() => faitsDeLApp([{ fichier: 'blog/$id.tsx', source: "export const contenu = 'recettes';" }])).toThrow(/s'écrit 'articles'/);
    expect(() => faitsDeLApp([{ fichier: 'a/$id.tsx', source: "export const contenu = 'articles';" }, { fichier: 'b/$id.tsx', source: "export const contenu = 'articles';" }])).toThrow(/une seule page/);
    expect(faitsDeLApp([{ fichier: 'x.tsx', source: 'export const contenu = { titre: 1 };' }]).pages[0]!.contenu).toBeUndefined();
  });
  // INCIDENT 22/12 (blog de Teravelo) : une page `$id` n'était jamais pré-rendue ; un article qu'elle servait n'était pas lu
  // sans JavaScript (assistants IA). Chaque article est maintenant une adresse pré-rendue.
  it('chaque article est une adresse à pré-rendre, sous la page publique qui les sert', () => {
    const faits = { pages: [{ chemin: '/', acces: { nature: 'public' } }, { chemin: '/blog', acces: { nature: 'public' } },
      { chemin: '/blog/:id', acces: { nature: 'public' }, contenu: 'articles' }, { chemin: '/fiche/:id', acces: { nature: 'public' } }, { chemin: '*', acces: { nature: 'public' } }] };
    expect(lesAdressesAPreRendre(faits, JSON.stringify({ articles: [{ id: 'un' }, { id: 'deux' }, { id: '../x' }] }))).toEqual(['/', '/blog', '/blog/un', '/blog/deux']);
    expect(lesAdressesAPreRendre(faits, undefined)).toEqual(['/', '/blog']);
    expect(lesAdressesAPreRendre({ pages: [{ chemin: '/blog/:id', acces: { nature: 'compte' }, contenu: 'articles' }] }, JSON.stringify({ articles: [{ id: 'un' }] }))).toEqual([]);
  });
});
