/**
 * LE MOUVEMENT VU EN DÉFILANT (Antoine, 08/12 : « il manque des animations […] tout le travail d'une vraie agence design ») :
 * avant, les captures se prenaient en mouvement réduit, et un effet absent ou cassé ne se voyait pas. Chaque effet de
 * studio doit changer en défilant ; chaque bloc `apparait` doit être visible au milieu de l'écran.
 */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { auMilieu, lesEffetsVus, lesPas } from '@/lib/seo/le-mouvement';
import { capturer, type NavigateurAPhotographier } from '@/lib/seo/les-captures';
import { leMouvementDit } from '@/lib/mcp/les-gestes';
import { construireLApp } from '@/lib/atelier/construire';
import { ceQueLAppTire, poserLeFige } from '@/squelette/poser';
import { unManifeste } from '../aides/un-manifeste';
import { EFFETS } from '../squelette/une-app-posee-se-construit.test';

describe('le mouvement, pur', () => {
  it('des pas répartis sur toute la course, le bas compris ; un effet joue s’il a changé une fois', () => {
    expect(lesPas(800, 800)).toEqual([0]);
    const p = lesPas(10_800, 800, 36);
    expect(p[0]).toBe(0);
    expect(p.at(-1)).toBe(10_000);
    expect(p.length).toBeLessThanOrEqual(37);
    expect(lesPas(10_800, 800).length).toBeLessThanOrEqual(25);
    expect(lesEffetsVus(['a', 'b'], [['x', '1'], ['y', '1'], ['x', '1']])).toEqual([{ nom: 'a', joue: true }, { nom: 'b', joue: false }]);
    expect(auMilieu({ haut: 2000, hauteur: 400 }, 800, 5000)).toBe(1800);
    expect(auMilieu({ haut: 4900, hauteur: 400 }, 800, 5000)).toBe(4200);
  });

  it('dit à Claude ce qui ne bouge pas, ce qui reste vide, et rappelle le geste signature quand rien ne bouge', () => {
    const m = unManifeste({ nature: 'site', nom: 'X' });
    const dit = leMouvementDit(m, [{ page: '/', effets: [{ nom: 'cartes-empilees', joue: true }, { nom: 'bandeau', joue: false }], apparait: 3, restesVides: ['Nos chambres'] }],
      [{ page: '/', effet: 'cartes-empilees' }], true, true)!;
    expect(dit.to_fix).toEqual(['/: « bandeau » did not move while scrolling', expect.stringContaining('« Nos chambres »')]);
    expect(dit.images_after_the_screens).toHaveLength(1);
    const rien = leMouvementDit(m, undefined, undefined, true, true)!;
    expect(rien.next).toMatch(/gesteSignature/);
    expect(leMouvementDit({ ...m, direction: { ...m.direction, mouvement: 'immobile' } }, undefined, undefined, true, true)).toBeNull();
    expect(leMouvementDit(m, undefined, undefined, true, false)).toBeNull();
    expect(leMouvementDit(m, undefined, undefined, false, true)).toBeNull();
  });
});

describe.runIf(process.env.VAVI_BATIR === 'oui' && process.env.VAVI_NAVIGATEUR === 'oui')('le mouvement d’une app construite, dans un vrai navigateur', () => {
  it('chaque effet de studio joue en défilant ; un faux effet ne bouge pas ; un bloc qui apparaît est visible ; des images en mouvement', async () => {
    const m = unManifeste({ nature: 'site', nom: 'Essai mouvement' });
    const arbre = poserLeFige(m);
    arbre.set('src/Chrome.tsx', "import type { ChromeProps } from '@/briques/chrome';\nexport default function Chrome({ children }: ChromeProps) { return <>{children}</>; }\n");
    arbre.set('src/pages/index.tsx', EFFETS.replace('<div className="h-screen" />', '<section className="section apparait"><p>Un bloc qui apparaît</p></section><div data-effet="faux"><p>Immobile</p></div><div className="h-screen" />'));
    const c = await construireLApp(ceQueLAppTire(arbre, m), '/__vavi_base__/');
    if (!c.construite) throw new Error(JSON.stringify(c.ecarts));
    const { chromium } = createRequire(__filename)('playwright') as { chromium: { launch(): Promise<NavigateurAPhotographier> } };
    const r = await capturer(await chromium.launch(), c.dist, { env: { supabaseUrl: 'https://abc.supabase.co', cleAnonyme: 'a', schema: 'app_x', projet: 'p' }, langue: 'fr', hotesDesImages: [] });
    expect(r.manquees).toEqual([]);
    const vus = Object.fromEntries((r.mouvement?.[0]?.effets ?? []).map((e) => [e.nom, e.joue]));
    expect(vus).toEqual({ 'cartes-empilees': true, 'section-fixee': true, 'trait-dessine': true, 'photo-devoilee': true,
      'defilement-horizontal': true, bandeau: true, 'texte-qui-se-revele': true, parallaxe: true, 'chiffre-qui-defile': true, faux: false });
    expect(r.mouvement?.[0]?.restesVides).toEqual([]);
    expect(r.imagesDuMouvement?.length).toBe(4);
    if (process.env.VAVI_IMAGES) r.imagesDuMouvement!.forEach((x, i) => writeFileSync(`${process.env.VAVI_IMAGES}/${i}-${x.effet}.jpg`, x.jpeg));
  }, 900_000);
});
