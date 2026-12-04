/**
 * 04/12 (Antoine : « il faut que vavi prenne en charge le multilangue ») : un site à plusieurs langues sert chaque page
 * avec ses versions dans les autres langues (`hreflang`), dans la page et dans le plan du site. Avant : aucune, Google ne
 * reliait pas `/en/contact` à `/contact`.
 */
import { describe, expect, it } from 'vitest';
import { laPageServie, lesVersionsDeLaPage, lireLaDecouverte, MARQUE_DU_PRE_RENDU, sitemapXml, type Decouverte } from '@/lib/seo/la-decouverte';

const RACINE = 'https://velo.example';
const D: Decouverte = { nom: 'Vélo', description: '', langue: 'fr', autres: ['en', 'es'], routes: [], editeur: null, pages: [
  { adresse: '/', titre: 'Accueil', description: '' }, { adresse: '/contact', titre: 'Contact', description: '' },
  { adresse: '/en', titre: 'Home', description: '' }, { adresse: '/en/contact', titre: 'Contact', description: '' },
  { adresse: '/es', titre: 'Inicio', description: '' }, { adresse: '/es/contact', titre: 'Contacto', description: '', cachee: true },
] };

describe('les versions d’une page dans chaque langue', () => {
  it('relie chaque langue servie et référencée, la principale en x-default', () => {
    expect(lesVersionsDeLaPage('/en/contact', D)).toEqual([{ langue: 'fr', adresse: '/contact' }, { langue: 'en', adresse: '/en/contact' }, { langue: 'x-default', adresse: '/contact' }]);
    expect(lesVersionsDeLaPage('/', D).map((x) => x.adresse)).toEqual(['/', '/en', '/es', '/']);
    expect(lesVersionsDeLaPage('/', { ...D, autres: [] })).toEqual([]);
  });
  it('la page servie porte ses liens hreflang et sa langue, le plan du site aussi', () => {
    const html = `<html ${MARQUE_DU_PRE_RENDU}><head><title>Home</title></head><body></body></html>`;
    const page = laPageServie(html, RACINE, '/en', D);
    expect(page).toContain('<link rel="alternate" hreflang="fr" href="https://velo.example/">');
    expect(page).toContain('<link rel="alternate" hreflang="es" href="https://velo.example/es">');
    expect(page).toContain('"inLanguage":"en"');
    const plan = sitemapXml(RACINE, D);
    expect(plan).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
    expect(plan).toContain('<xhtml:link rel="alternate" hreflang="en" href="https://velo.example/en/contact"/>');
    expect(plan).not.toContain('https://velo.example/es/contact');
  });
  it('relit les langues du fichier de découverte, strictement', () => {
    const d = lireLaDecouverte(JSON.stringify({ nom: 'x', langue: 'fr', autres: ['en', 'pas une langue', 3], pages: [] }));
    expect(d?.autres).toEqual(['en']);
  });
});
