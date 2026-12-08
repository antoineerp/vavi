/**
 * Les variantes de sections (Antoine, 08/12) : la console garde l'écart choisi dans `src/sections.json`
 * (`lib/contenus/les-sections.ts`), le gabarit le lit à la place des défauts de la page (`squelette/gabarit/src/lib/sections.ts`).
 */
import { describe, expect, it } from 'vitest';
import { avecLeReglageDeSection, lesSectionsStockees, leReglageRelu, NOM_DE_SECTION } from '@/lib/contenus/les-sections';
import { laSection, nomDeSection } from '@/squelette/gabarit/src/lib/sections';
import { estFige, POSES_PAR_UN_OUTIL } from '@/squelette/registre';

const lu = (r: ReturnType<typeof avecLeReglageDeSection>) => { if (!r.ok) throw new Error(r.detail); return JSON.parse(r.texte) as Record<string, unknown>; };

describe('la console garde l’écart, rien d’autre', () => {
  it('un réglage différent de la page est gardé ; égal à la page, il ne l’est pas', () => {
    expect(lu(avecLeReglageDeSection(undefined, 'nos-chambres', { visuel: 'gauche', espacement: 'normal' }, { visuel: 'droite', espacement: 'normal' })))
      .toEqual({ 'nos-chambres': { visuel: 'gauche' } });
    expect(lu(avecLeReglageDeSection('{"nos-chambres":{"visuel":"gauche"}}', 'nos-chambres', { visuel: 'droite' }, { visuel: 'droite' }))).toEqual({});
  });
  it('« revenir à la mise en page d’origine » retire la section, les autres restent', () => {
    const avant = JSON.stringify({ a: { colonnes: 2 }, b: { espacement: 'ample' } });
    expect(lu(avecLeReglageDeSection(avant, 'a', null))).toEqual({ b: { espacement: 'ample' } });
  });
  it('une valeur ou un axe inconnus ne passent pas ; un nom hors de la forme du gabarit est refusé', () => {
    expect(leReglageRelu({ visuel: 'haut', colonnes: '3', espacement: 'ample', couleur: 'rouge' })).toEqual({ colonnes: 3, espacement: 'ample' });
    expect(avecLeReglageDeSection(undefined, '../app', { colonnes: 2 }).ok).toBe(false);
    expect(lesSectionsStockees('{"Bad Name":{"colonnes":2},"ok":{"colonnes":9}}')).toEqual({});
  });
});

describe('le gabarit lit le réglage à la place du défaut de la page', () => {
  it('sans réglage, la page décide ; avec, la personne', () => {
    expect(laSection('Nos chambres', { visuel: 'droite', espacement: 'normal' }, {})).toMatchObject({ visuel: 'droite', espacement: 'normal' });
    const s = laSection('Nos chambres', { visuel: 'droite', espacement: 'normal' }, { 'nos-chambres': { visuel: 'gauche' } });
    expect(s).toMatchObject({ visuel: 'gauche', espacement: 'normal' });
    expect(s.attributs['data-section']).toBe('nos-chambres');
    expect(JSON.parse(s.attributs['data-reglages']!)).toEqual({ defauts: { visuel: 'droite', espacement: 'normal' }, valeurs: { visuel: 'gauche', espacement: 'normal' } });
  });
  it('seuls les axes que la page ouvre se règlent ; une valeur hors liste est ignorée ; sans nom, rien ne se règle', () => {
    const s = laSection('grille', { colonnes: 4 as const }, { grille: { colonnes: 7 as never, visuel: 'gauche' } });
    expect(s).toEqual({ colonnes: 4, attributs: expect.any(Object) });
    expect(laSection(undefined, { colonnes: 3 as const }, { '': { colonnes: 2 } }).attributs).toEqual({});
  });
  it('le nom que pose le gabarit est toujours un nom que la console accepte', () => {
    for (const t of ['Nos chambres à Saint-Étienne', 'L’équipe — 2027 !', 'x'.repeat(200), 'Été / Hiver']) expect(nomDeSection(t)).toMatch(NOM_DE_SECTION);
  });
});

describe('le fichier est à la plateforme', () => {
  it('Claude ne l’écrit pas : posé par un outil ou la console, l’état vide vient du gabarit', () => {
    expect(POSES_PAR_UN_OUTIL).toContain('src/sections.json');
    expect(estFige('src/sections.json')).toBe(true);
  });
});
