/**
 * LE LANGAGE VISUEL ET LA DIRECTION RÉDIGÉE (Antoine, 26/11 : « on a perdu beaucoup de qualité design ») : Claude reçoit,
 * avant `create_project`, comment écrire la direction, et avec le projet, sa direction, le langage commun et le style du
 * registre qu'il a choisi. Ce qui manquait avant : six phrases de guide et une direction choisie sans aucune consigne.
 */
import { describe, expect, it } from 'vitest';
import { leGuideAvantLeProjet, leGuideDeDesign } from '@/lib/design/le-guide';
import { CE_QUI_TRAHIT, LE_LANGAGE, PAR_REGISTRE, leLangageDe } from '@/lib/design/le-langage';
import { lesEffets, poserLesJetons, jetonsDeLaPeau, contraste, lAncreFondue } from '@/lib/design/la-peau';
import { Direction, lireLeManifeste } from '@/lib/backend/app/manifeste';
import { EXEMPLE_D_APP_JSON } from '@/lib/backend/app/l-exemple-d-app-json';
import { readFileSync } from 'node:fs';
import { unManifeste } from '../aides/un-manifeste';

const METIER = ['carburant', 'vehicule', 'facture', 'audit', 'restaurant', 'hotel', 'avocat', 'banque', 'fleur', 'formation', 'mariage',
  'food', 'hospitality', 'finance', 'health', 'sport', 'music', 'children', 'wood', 'jewellery', 'perfume', 'fashion', 'wine'];

describe('le langage visuel', () => {
  it('ne nomme aucun métier : il parle d’ambiance et de forme, pour toutes les apps', () => {
    const tout = [...LE_LANGAGE, ...CE_QUI_TRAHIT, ...Object.values(PAR_REGISTRE), ...leGuideAvantLeProjet().direction].join(' ').toLowerCase();
    expect(METIER.filter((m) => new RegExp(`\\b${m}\\b`).test(tout))).toEqual([]);
  });
  it('avant le projet : comment écrire la direction, le langage, le guide de la nature', () => {
    const g = leGuideAvantLeProjet('boutique');
    expect(g.direction.join(' ')).toMatch(/art director[\s\S]*Never violet[\s\S]*Space Grotesk is not proposed/);
    expect(g.langage.join(' ')).toMatch(/Typography is the design/);
    expect(g.guide.join(' ')).toMatch(/catalogue shows each product/);
  });
  it('30/11 — une maquette de la personne (Figma, Framer) EST la direction : lue, reconstruite, images sur son accord', () => {
    const d = leGuideAvantLeProjet().direction.join(' ');
    expect(d).toMatch(/already has a design \(a Figma file, a Framer[\s\S]*it IS the direction[\s\S]*import_images` once they say the images are theirs/);
  });
  it('avec le projet : sa direction rendue telle quelle, le langage et le seul style de son registre', () => {
    const m = unManifeste({ nature: 'site' });
    const intention = { signature: 'Une idée.', premierEcran: 'Une photo pleine page.' };
    const g = leGuideDeDesign({ ...m, direction: { ...m.direction, registre: 'narratif', intention } });
    expect(g.direction).toEqual(intention);
    expect(g.langage).toContain(PAR_REGISTRE.narratif);
    expect(g.langage).not.toContain(PAR_REGISTRE.catalogue);
    expect(leLangageDe({ ...m.direction, verre: false }).join(' ')).toMatch(/no glass/);
  });
  it('ce qui trahit un site généré (constructor-v13, 24/09) atteint Claude, chaque interdit avec son remplaçant', () => {
    const g = leGuideDeDesign(unManifeste({ nature: 'site' }));
    expect(g.langage).toEqual(expect.arrayContaining([...CE_QUI_TRAHIT]));
    expect(CE_QUI_TRAHIT.slice(1).every((l) => /instead/.test(l))).toBe(true);
    expect(CE_QUI_TRAHIT.join(' ')).toMatch(/full-width band in the accent colour[\s\S]*centred hero[\s\S]*sparkles/);
  });
});

describe('07/12 — les formes d’un site de service qu’Antoine aime, autorisées (« il faut autoriser cela »)', () => {
  const tout = [...LE_LANGAGE, ...CE_QUI_TRAHIT, ...leGuideAvantLeProjet().direction].join(' ');
  it('ne sont plus des interdits : bandes alternées, compteurs, photos de banque, bleu de logiciel, étapes numérotées', () => {
    expect(CE_QUI_TRAHIT.join(' ')).not.toMatch(/alternating coloured bands|counters|stock photos|giant step numbers/);
    expect(tout).not.toMatch(/default blue of software|never a stock smile/);
  });
  it('sont dites permises, avec leur forme', () => {
    expect(tout).toMatch(/Pale bands are allowed[\s\S]*identical tiles, each a thin icon and a word[\s\S]*three columns, each a large number[\s\S]*row of three figures the person gave/);
    expect(tout).toMatch(/people using it are welcome too[\s\S]*/);
    expect(tout).toMatch(/Quicksand, Nunito/);
  });
});

describe('la direction rédigée dans app.json', () => {
  it('un app.json d’avant (sans les champs du 26/11) se lit tel quel', () => {
    const d = Direction.parse({ couleurs: { fond: '#ffffff', texte: '#111111', accent: '#1f6f5c', surface: '#ffffff', bordure: '#dddddd' }, polices: { titres: 'Inter', texte: 'Inter' }, rayon: 'doux' });
    expect(d).toMatchObject({ mouvement: 'vivant', verre: true, degrade: true });
    expect(d.registre).toBeUndefined();
  });
  it('l’exemple d’app.json, direction complète comprise, est accepté', () => {
    expect(lireLeManifeste(EXEMPLE_D_APP_JSON).ok).toBe(true);
  });
  it('une seconde teinte violette non demandée est refusée, comme l’accent', () => {
    const r = Direction.safeParse({ couleurs: { fond: '#ffffff', texte: '#111111', accent: '#1f6f5c', surface: '#ffffff', bordure: '#dddddd', second: '#7c3aed' }, polices: { titres: 'Inter', texte: 'Inter' }, rayon: 'doux' });
    expect(r.success).toBe(false);
  });
});

describe('les effets de la peau', () => {
  const base = unManifeste({ nature: 'site' }).direction;
  it('22/12 — la bande sombre n’impose plus de bord en vague : bords droits, grain et lueurs gardés ; le guide ne l’exige plus', () => {
    const bande = (css: string): string => /@utility bande-ancre \{([^\n]*)\}/.exec(css)?.[1] ?? '';
    const avec = bande(lesEffets(base));
    expect(avec).toMatch(/feTurbulence/);
    expect(avec).toMatch(/radial-gradient[\s\S]*var\(--accent\)[\s\S]*var\(--seconde\)/);
    expect(avec).not.toMatch(/mask/);
    const sans = bande(lesEffets({ ...base, degrade: false }));
    expect(sans).not.toMatch(/mask|radial-gradient|linear-gradient/);
    const guide = LE_LANGAGE.join(' ');
    expect(guide).not.toMatch(/at least one band in inverted contrast|edges cut by hand|dark band as a plain rectangle/);
    expect(guide).toMatch(/`bande-ancre` when the direction calls for it/);
  });
  it('07/12 — l’échelle calme : la direction la choisit, les titres et le chapeau changent, le rythme des sections reste', () => {
    const titre = (css: string, nom: string): string => new RegExp(`@utility ${nom} \\{([^\\n]*)\\}`).exec(css)?.[1] ?? '';
    const affirmee = lesEffets(base);
    const calme = lesEffets({ ...base, echelle: 'calme' });
    expect(titre(affirmee, 'titre-ouverture')).toMatch(/6\.75rem/);
    expect(titre(calme, 'titre-ouverture')).toMatch(/3\.75rem/);
    expect(titre(calme, 'chapeau')).toMatch(/line-height: 1\.75/);
    expect(titre(calme, 'section')).toBe(titre(affirmee, 'section'));
    expect(Direction.parse({ couleurs: { fond: '#ffffff', texte: '#0a2540', accent: '#1f6f5c', surface: '#ffffff', bordure: '#dddddd' }, polices: { titres: 'Inter', texte: 'Inter' }, rayon: 'doux' }).echelle).toBe('affirmee');
    expect(leGuideAvantLeProjet().direction.join(' ')).toMatch(/`calme` when the site must feel simple[\s\S]*never pure black/);
  });
  it('le gabarit de tokens.css est rempli entier : aucun jeton laissé', () => {
    const gabarit = readFileSync('squelette/gabarit/src/styles/tokens.css', 'utf8');
    const css = poserLesJetons(gabarit, base);
    expect(css).not.toMatch(/__[A-Z_]+__/);
    expect(css).toMatch(/@utility texte-degrade[\s\S]*@utility verre[\s\S]*\.apparait/);
  });
  it('la direction règle les effets : sans verre, opaque ; sans dégradé, un aplat ; immobile, rien ne bouge', () => {
    const sans = lesEffets({ ...base, verre: false, degrade: false, mouvement: 'immobile' });
    // Le voile d'un texte sur photo (`voile-photo`, 28/11) est un dégradé de lisibilité, pas de décor : il reste.
    expect(sans.replace(/@utility voile-photo \{[^\n]*\}/, '')).not.toMatch(/backdrop-filter|linear-gradient|@keyframes|translateY/);
    expect(lesEffets(base)).toMatch(/linear-gradient[\s\S]*backdrop-filter[\s\S]*@keyframes vavi-apparait/);
  });
  it('la seconde teinte et la bande sombre se lisent : sur le fond, et sous le texte de la bande', () => {
    const j = jetonsDeLaPeau(base);
    expect(contraste(j.SECONDE_TEXTE!, base.couleurs.fond)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(j.SUR_ANCRE!, j.ANCRE!)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(j.SUR_ANCRE_ATTENUE!, j.ANCRE!)).toBeGreaterThanOrEqual(4.5);
  });
  it('04/12 — des fondus, pas des pavés : la bande sombre glisse vers l’accent, lisible jusqu’au bout ; `fondu` rend la section au fond', () => {
    const css = lesEffets(base);
    expect(css).toMatch(/@utility bande-ancre \{[^\n]*linear-gradient\(155deg, var\(--ancre\) 30%, #[0-9a-f]{6}\)/);
    expect(css).toMatch(/@utility fondu \{ background-image: linear-gradient\(180deg, var\(--fond\),[^\n]*var\(--fond\)\);/);
    // Sur des directions variées (claire, sombre, accent pâle) : la fin du fondu garde ses deux textes lisibles.
    for (const couleurs of [base.couleurs, { ...base.couleurs, accent: '#f5d90a' }, { ...base.couleurs, fond: '#111111', texte: '#f5f5f5', accent: '#e4572e' }]) {
      const d = { ...base, couleurs };
      const j = jetonsDeLaPeau(d); const fin = lAncreFondue(d);
      expect(contraste(j.SUR_ANCRE!, fin)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(j.SUR_ANCRE_ATTENUE!, fin)).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('04/12 — le guide bannit la rangée de cartes à texte seul et les aplats, chacun avec son remplaçant', () => {
    const t = CE_QUI_TRAHIT.join(' ');
    expect(t).toMatch(/row of identical text cards[^']*instead, give each item/);
    expect(t).toMatch(/Large blocks of one saturated or dark plain colour[^']*instead, `fondu`/);
    expect(LE_LANGAGE.join(' ')).toMatch(/Colour fades, it never sits in slabs/);
  });
});

describe('10/12 — un site de produit qu’Antoine trouve « vraiment très réussi » : des règles générales, rien de sa marque', () => {
  const base = unManifeste({ nature: 'site' }).direction;
  const gabarit = readFileSync('squelette/gabarit/src/styles/tokens.css', 'utf8');
  it('la voix des étiquettes : une troisième police (souvent une mono) importée et posée sur le surtitre ; absente, celle du texte', () => {
    const avec = { ...base, polices: { ...base.polices, etiquettes: 'Geist Mono' } };
    expect(Direction.parse(avec).polices.etiquettes).toBe('Geist Mono');
    const css = poserLesJetons(gabarit, avec);
    expect(css).toMatch(/@import '@fontsource-variable\/geist-mono';/);
    expect(css).toMatch(/--police-etiquette: ["']Geist Mono Variable/);
    expect(css).toMatch(/--font-etiquette: var\(--police-etiquette\)/);
    expect(lesEffets(avec)).toMatch(/@utility surtitre \{ font-family: var\(--police-etiquette/);
    const sans = poserLesJetons(gabarit, base);
    expect(sans).not.toMatch(/geist-mono/);
    expect(/--police-etiquette: ([^;]*);/.exec(sans)?.[1]).toBe(/--police-texte: ([^;]*);/.exec(sans)?.[1]);
  });
  it('Geist et Geist Mono au catalogue, leurs paquets dans le gabarit', () => {
    const pkg = readFileSync('squelette/gabarit/package.json', 'utf8');
    expect(pkg).toMatch(/@fontsource-variable\/geist"[\s\S]*@fontsource-variable\/geist-mono"|@fontsource-variable\/geist-mono"[\s\S]*@fontsource-variable\/geist"/);
    expect(leGuideAvantLeProjet().direction.join(' ')).toMatch(/three voices[\s\S]*`polices.etiquettes`[\s\S]*never pure white/);
  });
  it('ses formes entrent au langage commun, chacune avec sa forme', () => {
    const t = LE_LANGAGE.join(' ');
    expect(t).toMatch(/two hairlines run down the whole page[\s\S]*Cards that show what they speak of[\s\S]*draw it: what comes in[\s\S]*numbered tabs rather than a list[\s\S]*light italic of the headline font[\s\S]*one shared material[\s\S]*name of the site set huge/);
  });
});

describe('10/12 — l’ouverture centrée permise quand le sujet l’entoure', () => {
  it('le gabarit reste interdit, l’ouverture centrée entourée du sujet est dite permise', () => {
    const l = CE_QUI_TRAHIT.find((x) => /centred hero/.test(x)) ?? '';
    expect(l).toMatch(/pill badge[\s\S]*instead[\s\S]*A centred opening is right when the subject itself surrounds the title[\s\S]*only logos the person gave/);
  });
});

describe('le mot souligné à la main (Antoine, 23/12 : « encore trop le design IA »)', () => {
  it('ni le langage ni les règles ne le proposent plus, et il est dit parmi ce qui trahit un site généré', () => {
    const guide = leLangageDe(unManifeste({ nature: 'site' }).direction).join('\n');
    const proposes = guide.replace(CE_QUI_TRAHIT.join('\n'), '');
    expect(proposes).not.toMatch(/MotSouligne|underlined by hand|word underlined/);
    expect(CE_QUI_TRAHIT.some((l) => /headline underlined, circled/.test(l))).toBe(true);
    expect(readFileSync('lib/design/regles/toutes.ts', 'utf8')).not.toMatch(/<MotSouligne/);
  });
});
