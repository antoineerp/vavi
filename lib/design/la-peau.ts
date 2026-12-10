// Repris de constructor-v13@5bb786e : generateur-v2/pipeline/la-peau.ts
/**
 * La peau de l'app : les jetons de `src/styles/tokens.css`, tirés de la direction d'app.json.
 * Les couleurs dérivées (texte atténué, texte sur l'accent, accent en petit texte) sont construites pour atteindre le
 * contraste de lecture (4,5 pour 1) sur le fond et sur la surface : la direction choisit, le calcul garantit la lecture.
 */
import type { Manifeste } from '../backend/app/manifeste';
import { police } from '../backend/fige/polices';

type Rvb = readonly [number, number, number];

const versRvb = (hex: string): Rvb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rvb;
const versHex = (c: Rvb): string => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;

function luminance(c: Rvb): number {
  const [r, v, b] = c.map((x) => { const s = x / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }) as unknown as Rvb;
  return 0.2126 * r + 0.7152 * v + 0.0722 * b;
}

export function contraste(a: string, b: string): number {
  const [l1, l2] = [luminance(versRvb(a)), luminance(versRvb(b))].sort((x, y) => y - x) as [number, number];
  return (l1 + 0.05) / (l2 + 0.05);
}

const melange = (a: string, b: string, part: number): string => {
  const [x, y] = [versRvb(a), versRvb(b)];
  return versHex([0, 1, 2].map((i) => x[i]! + (y[i]! - x[i]!) * part) as unknown as Rvb);
};

const LECTURE = 4.5;

/** La couleur la plus proche de `depart`, glissée vers `cible`, qui se lit sur chacun des `fonds`. */
function lisible(depart: string, cible: string, fonds: readonly string[]): string {
  for (let pas = 0; pas <= 20; pas++) {
    const c = melange(depart, cible, pas / 20);
    if (fonds.every((f) => contraste(c, f) >= LECTURE)) return c;
  }
  return cible;
}

/** La teinte de `hex` tournée de `degres` sur le cercle des couleurs, sa clarté et sa saturation gardées. */
function tourner(hex: string, degres: number): string {
  const [r, v, b] = versRvb(hex).map((x) => x / 255) as unknown as Rvb;
  const max = Math.max(r, v, b), min = Math.min(r, v, b), l = (max + min) / 2, d = max - min;
  if (d === 0) return hex;
  const s = d / (1 - Math.abs(2 * l - 1));
  const h0 = max === r ? ((v - b) / d) % 6 : max === v ? (b - r) / d + 2 : (r - v) / d + 4;
  const h = (((h0 * 60 + degres) % 360) + 360) % 360;
  const c = s * (1 - Math.abs(2 * l - 1)), x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [a, e, f] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return versHex([a + m, e + m, f + m].map((y) => y * 255) as unknown as Rvb);
}

const RAYONS = { net: '4px', doux: '12px', rond: '20px' } as const;
const DUREES = { vivant: '240ms', discret: '160ms', immobile: '0ms' } as const;
const ELAN = { vivant: '2rem', discret: '0.75rem', immobile: '0' } as const;
const pile = (nom: string): string => { const p = police(nom); return `"${p.famille}", ${p.repli}`; };

/** Les valeurs des jetons, nommées comme dans le gabarit. */
export function jetonsDeLaPeau(direction: Manifeste['direction']): Readonly<Record<string, string>> {
  const { fond, texte, accent, surface, bordure } = direction.couleurs;
  // L'extrême vers lequel le texte glisse : le blanc ou le noir, celui qui se lit le mieux sur le fond. Un seuil de
  // luminance laissait un fond de ton moyen sans texte lisible.
  const extreme = contraste('#ffffff', fond) >= contraste('#000000', fond) ? '#ffffff' : '#000000';
  // Le texte atténué glisse vers le texte LISIBLE, jamais vers celui de la direction : un texte donné illisible gardait
  // un texte atténué illisible (mesuré sur des directions tirées au hasard, `test/design/la-peau-et-les-exemples`).
  const lu = lisible(texte, extreme, [fond, surface]);
  const seconde = direction.couleurs.second ?? tourner(accent, 38);
  const ancre = direction.couleurs.ancre ?? (contraste('#ffffff', lu) >= 9 ? lu : melange(accent, '#0b0b0b', 0.78));
  const surAncre = contraste('#ffffff', ancre) >= contraste('#000000', ancre) ? '#ffffff' : '#000000';
  return {
    FOND: fond,
    TEXTE: lu,
    TEXTE_ATTENUE: lisible(melange(lu, fond, 0.45), lu, [fond, surface]),
    SURFACE: surface,
    BORDURE: bordure,
    ACCENT: accent,
    SUR_ACCENT: contraste('#ffffff', accent) >= contraste('#000000', accent) ? '#ffffff' : '#000000',
    ACCENT_TEXTE: lisible(accent, extreme, [fond, surface]),
    DANGER: lisible('#d92d20', extreme, [fond, surface]),
    // LA SECONDE TEINTE ET LA BANDE SOMBRE (26/11, direction d'octobre de constructor-v13 : `second`, `ancre`) : choisies par
    // la direction ; absentes, la seconde est l'accent tourné sur le cercle, la bande est le texte s'il est sombre, sinon
    // l'accent assombri. Leurs textes sont construits lisibles comme les autres.
    SECONDE: seconde,
    SECONDE_TEXTE: lisible(seconde, extreme, [fond, surface]),
    ANCRE: ancre,
    SUR_ANCRE: surAncre,
    SUR_ANCRE_ATTENUE: lisible(melange(surAncre, ancre, 0.3), surAncre, [ancre]),
    DUREE: DUREES[direction.mouvement ?? 'vivant'],
    POLICE_TITRES: pile(direction.polices.titres),
    POLICE_TEXTE: pile(direction.polices.texte),
    // LA VOIX DES ÉTIQUETTES (10/12, site aimé d'Antoine) : surtitres, numéros, étiquettes dans une troisième police, souvent
    // une mono ; absente, celle du texte. Ce qu'elle remplace : un surtitre toujours dans la police du texte.
    POLICE_ETIQUETTES: pile(direction.polices.etiquettes ?? direction.polices.texte),
    RAYON: RAYONS[direction.rayon],
    // LA GRAISSE DES TITRES (28/11) : une seule pour toutes les pages et toutes les briques, tirée de la police des titres ;
    // un empattement se tient droit (400), une linéale a besoin de corps (600). Une page peut la forcer (`font-bold`).
    GRAISSE_TITRE: police(direction.polices.titres).repli === 'serif' ? '400' : '600',
  };
}

/** `tokens.css`, rempli depuis son gabarit. Un jeton du gabarit qu'aucune valeur ne remplit est une erreur. */
export function poserLesJetons(gabarit: string, direction: Manifeste['direction']): string {
  const noms = [direction.polices.titres, direction.polices.texte, direction.polices.etiquettes].filter((n): n is string => !!n);
  const paquets = [...new Set(noms.map((n) => police(n).paquet))];
  const jetons: Readonly<Record<string, string>> = {
    ...jetonsDeLaPeau(direction),
    POLICES: paquets.map((p) => `@import '${p}';`).join('\n'),
    EFFETS: lesEffets(direction),
  };
  return gabarit.replace(/\/\*__([A-Z_]+)__\*\/|__([A-Z_]+)__/g, (tout, bloc: string | undefined, nom: string | undefined) => {
    const v = jetons[bloc ?? nom ?? ''];
    if (v === undefined) throw new Error(`tokens.css : le jeton ${nom} n'a pas de valeur`);
    return v;
  });
}

/**
 * LA GRAMMAIRE TYPOGRAPHIQUE ET LE RYTHME (28/11, Antoine : « pas encore au niveau d'un site fait sur Figma »). Un site de
 * studio tient UNE échelle : trois tailles de titre, un surtitre, un chapeau, trois respirations de section, les mêmes sur
 * chaque page et dans chaque brique. Ce qu'elle remplace : chaque section réglait ses tailles et ses marges à la main
 * (`text-4xl md:text-6xl` ici, `md:text-5xl` là, `py-20` sur `pb-20`), et chaque brique avait les siennes (un titre de FAQ
 * maigre sous des titres gras) : relevé sur un corpus de quatre sites (artisan, bureau d'études, bistrot, location), titres
 * de cinq tailles sur une même page, vides doublés entre deux sections. Les tailles sont fluides (`clamp`) : la même classe
 * vaut du téléphone au grand écran, sans paliers. `voile-photo` : le voile d'un texte posé sur une photo, plus dense du côté
 * du texte, teinté de la bande sombre ; un voile uni de 40 % laissait un chapeau illisible sur une photo claire.
 */
/**
 * L'ÉCHELLE CALME (Antoine, 07/12 : « j'aime beaucoup » un site de service clair et rassurant) : des titres de taille
 * mesurée (un rapport d'environ 2,2 entre l'ouverture et le texte, contre 6 pour l'échelle affirmée), un interligne
 * ample, le blanc qui fait le travail. Choisie par la direction (`echelle: 'calme'`) ; ce qu'elle remplace : une seule
 * échelle, monumentale, pour tous les sujets, même ceux qui doivent paraître simples.
 */
const TITRES_CALMES: readonly (readonly [string, string])[] = [
  ['titre-ouverture', 'font-family: var(--police-titre); font-weight: var(--graisse-titre); font-size: clamp(2.25rem, 1.7rem + 2.4vw, 3.75rem); line-height: 1.12; letter-spacing: -0.02em; text-wrap: balance;'],
  ['titre-section', 'font-family: var(--police-titre); font-weight: var(--graisse-titre); font-size: clamp(1.75rem, 1.4rem + 1.5vw, 2.625rem); line-height: 1.15; letter-spacing: -0.015em; text-wrap: balance;'],
  ['titre-bloc', 'font-family: var(--police-titre); font-weight: var(--graisse-titre); font-size: clamp(1.1875rem, 1.1rem + .4vw, 1.4375rem); line-height: 1.3; text-wrap: balance;'],
  ['chapeau', 'font-size: clamp(1.0625rem, 1rem + .25vw, 1.1875rem); line-height: 1.75; color: var(--sur-fond-attenue); max-inline-size: 36em; text-wrap: pretty;'],
];

export const LA_GRAMMAIRE: readonly (readonly [string, string])[] = [
  ['titre-ouverture', 'font-family: var(--police-titre); font-weight: var(--graisse-titre); font-size: clamp(2.75rem, 1.6rem + 5.4vw, 6.75rem); line-height: .95; letter-spacing: -0.035em; text-wrap: balance;'],
  ['titre-section', 'font-family: var(--police-titre); font-weight: var(--graisse-titre); font-size: clamp(2rem, 1.25rem + 2.9vw, 4rem); line-height: 1.04; letter-spacing: -0.025em; text-wrap: balance;'],
  ['titre-bloc', 'font-family: var(--police-titre); font-weight: var(--graisse-titre); font-size: clamp(1.375rem, 1.15rem + .75vw, 1.875rem); line-height: 1.15; letter-spacing: -0.01em; text-wrap: balance;'],
  ['surtitre', 'font-family: var(--police-etiquette, var(--police-texte)); font-size: .75rem; line-height: 1.4; font-weight: 600; letter-spacing: .2em; text-transform: uppercase; color: var(--accent-texte);'],
  ['chapeau', 'font-size: clamp(1.0625rem, .95rem + .45vw, 1.3125rem); line-height: 1.6; color: var(--sur-fond-attenue); max-inline-size: 36em; text-wrap: pretty;'],
  ['section', 'padding-block: clamp(4rem, 2.5rem + 5vw, 8rem);'],
  ['section-serree', 'padding-block: clamp(2.5rem, 1.75rem + 2.5vw, 4.5rem);'],
  ['section-ample', 'padding-block: clamp(6rem, 3.5rem + 8vw, 11rem);'],
  ['voile-photo', 'pointer-events: none; background: linear-gradient(to top, color-mix(in oklab, var(--ancre) 85%, transparent) 0%, color-mix(in oklab, var(--ancre) 45%, transparent) 45%, transparent 85%), linear-gradient(to right, color-mix(in oklab, var(--ancre) 35%, transparent), transparent 65%);'],
];

/** La grammaire d'une direction : l'échelle affirmée, ou ses titres et son chapeau remplacés par l'échelle calme. PUR. */
export function laGrammaire(echelle: Manifeste['direction']['echelle'] = 'affirmee'): readonly (readonly [string, string])[] {
  if (echelle !== 'calme') return LA_GRAMMAIRE;
  const calmes = new Map(TITRES_CALMES);
  return LA_GRAMMAIRE.map(([nom, corps]) => [nom, calmes.get(nom) ?? corps] as const);
}

/** La fin du fondu de la bande sombre : l'ancre glissée vers l'accent, au plus loin où ses deux textes se lisent. PUR. */
export function lAncreFondue(direction: Manifeste['direction']): string {
  const { ANCRE, ACCENT, SUR_ANCRE, SUR_ANCRE_ATTENUE } = jetonsDeLaPeau(direction) as Record<string, string>;
  for (let pas = 7; pas > 0; pas--) {
    const c = melange(ANCRE!, ACCENT!, pas / 20);
    if (contraste(SUR_ANCRE!, c) >= 7 && contraste(SUR_ANCRE_ATTENUE!, c) >= LECTURE) return c;
  }
  return ANCRE!;
}

/** Le grain de papier d'une bande sombre : un bruit clair à 7 %, en SVG. */
const GRAIN = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .07 0"/></filter><rect width="100%" height="100%" filter="url(#g)"/></svg>')}")`;
/** Un bord déchiré, irrégulier, tracé à la main, pleine en dessous (`haut`) ou au-dessus (`bas`) : le masque d'un bord. */
const vague = (haut: boolean): string => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 40" preserveAspectRatio="none"><path d="${haut
  ? 'M0 40V23.3L24 25.4L42 24.5L60 26L78 28.3L102 22.9L138 22.7L162 20L198 19.7L216 24.8L234 24.1L270 24.7L294 27L318 30.2L342 32.6L372 32.6L396 29.1L420 28.2L438 27.1L462 23.8L498 21.2L534 18L570 16.8L594 19.8L618 17.5L648 21.1L678 22.5L708 21L726 17.3L762 13.8L792 10.2L828 8.1L846 8.8L876 6.4L906 9.1L942 9.7L960 16L996 18.1L1014 16.1L1044 19.9L1080 17.3L1116 18.4L1146 12.7L1182 13.9L1200 20.3V40Z'
  : 'M0 0V24.2L24 27.3L48 27.9L84 25.5L120 22L156 21.8L186 23.7L222 24.7L252 26.3L282 29.1L318 33.5L342 30.3L366 31.2L390 29L414 28.3L432 25.7L462 24.3L492 22.7L510 18.7L546 16.8L582 15.9L618 17.4L636 22.9L672 19.7L702 21.3L720 17.2L744 17.7L774 14.7L792 13.9L828 6.8L858 9.5L888 7.4L906 10.3L942 11.8L972 12.9L990 17.9L1020 18.5L1044 19.2L1068 21.1L1098 15.7L1116 17.8L1146 17.4L1164 15.6L1194 15.1L1200 20.3V0Z'}"/></svg>`)}")`;
/** Le bord dessiné : vague en haut, plein au milieu, vague en bas. Un plein sans dégradé (`conic-gradient`). */
const BORD_A_LA_MAIN = (() => {
  const m = `${vague(true)}, conic-gradient(#000 0 0), ${vague(false)}`;
  const reste = 'size: 100% 2.25rem, 100% calc(100% - 4.4rem), 100% 2.25rem; mask-position: top, center, bottom; mask-repeat: no-repeat;';
  return `-webkit-mask-image: ${m}; -webkit-mask-size: 100% 2.25rem, 100% calc(100% - 4.4rem), 100% 2.25rem; -webkit-mask-position: top, center, bottom; -webkit-mask-repeat: no-repeat; mask-image: ${m}; mask-${reste}`;
})();

/**
 * LES EFFETS DE LA DIRECTION (26/11, repris du langage du 12/05 de constructor-v13 : verre, titre en dégradé, maillage,
 * bande inversée, ombre teintée, apparition au défilement) : des classes que les pages et les briques emploient, dont la
 * direction décide l'allure — `verre: false` les rend opaques, `degrade: false` rend le dégradé en aplat, `mouvement`
 * règle l'élan et la durée (`immobile` : rien ne bouge). L'apparition est native (CSS `animation-timeline: view()`) : sans
 * elle, ou sans JavaScript (page pré-rendue), tout reste visible. PUR.
 */
export function lesEffets(direction: Manifeste['direction']): string {
  const mouvement = direction.mouvement ?? 'vivant';
  const verre = direction.verre ?? true;
  const degrade = direction.degrade ?? true;
  const bouge = mouvement !== 'immobile';
  const u = (nom: string, corps: string): string => `@utility ${nom} { ${corps} }`;
  return [
    u('texte-degrade', degrade
      ? 'background-image: linear-gradient(100deg, var(--accent-texte), var(--seconde-texte)); -webkit-background-clip: text; background-clip: text; color: transparent;'
      : 'color: var(--accent-texte);'),
    u('verre', verre
      ? 'background: color-mix(in oklab, var(--surface) 72%, transparent); -webkit-backdrop-filter: blur(16px) saturate(1.4); backdrop-filter: blur(16px) saturate(1.4); border: 1px solid color-mix(in oklab, var(--bordure) 55%, transparent);'
      : 'background: var(--surface); border: 1px solid var(--bordure);'),
    // LES FONDUS (Antoine, 04/12 : « des fondus de couleur, pas des gros pavés ») : la bande sombre glisse de l'ancre vers
    // l'accent, jusqu'où ses textes se lisent encore ; `fondu` teinte une section en douceur et la rend au fond de la page à
    // ses deux bords, sans arête entre deux aplats. Sans dégradé dans la direction : l'aplat, ou la teinte à peine posée.
    // LA BANDE DESSINÉE (Antoine, 07/12 : « tout d'un coup un gros pavé vert foncé », « un pavé original fait à la main, qui
    // sorte des codes classiques IA ») : la bande sombre n'est plus un rectangle. Son bord haut et son bord bas sont
    // découpés à la main (un masque au bord déchiré, irrégulier), un grain de papier la couvre, et, avec le dégradé, l'accent et
    // la seconde teinte la traversent en deux lueurs douces aux coins, loin du texte. Ce qu'elle remplace : un aplat (ou un
    // dégradé à peine visible) aux arêtes droites, la même bande sur tous les sites.
    u('bande-ancre', `background-color: var(--ancre); background-image: ${GRAIN}${degrade
      ? `, radial-gradient(75% 85% at 96% 4%, color-mix(in oklab, var(--accent) 60%, transparent), transparent 72%), radial-gradient(60% 75% at 2% 100%, color-mix(in oklab, var(--seconde) 45%, transparent), transparent 70%), linear-gradient(155deg, var(--ancre) 30%, ${lAncreFondue(direction)})`
      : ''}; color: var(--sur-ancre); ${BORD_A_LA_MAIN} & .surtitre, & .chapeau { color: var(--sur-ancre-attenue); }`),
    u('fondu', degrade
      ? 'background-image: linear-gradient(180deg, var(--fond), color-mix(in oklab, var(--accent) 9%, var(--fond)) 28%, color-mix(in oklab, var(--seconde) 11%, var(--fond)) 72%, var(--fond));'
      : 'background-color: color-mix(in oklab, var(--accent) 5%, var(--fond));'),
    ...laGrammaire(direction.echelle).map(([nom, corps]) => u(nom, corps)),
    u('maillage', 'position: relative; isolation: isolate; &::before { content: ""; position: absolute; inset: -10% -5%; z-index: -1; pointer-events: none; filter: blur(70px); opacity: .5;'
      + ' background: radial-gradient(40% 50% at 78% 22%, var(--accent), transparent 70%), radial-gradient(35% 45% at 12% 80%, var(--seconde), transparent 70%); }'),
    u('ombre-teintee', 'box-shadow: 0 1px 2px color-mix(in oklab, var(--sur-fond) 8%, transparent), 0 22px 44px -22px color-mix(in oklab, var(--accent) 45%, transparent);'),
    u('souleve', 'transition: transform var(--duree) ease, box-shadow var(--duree) ease;'
      + (bouge ? ` &:hover { transform: translateY(-${mouvement === 'vivant' ? 4 : 2}px); box-shadow: 0 26px 50px -24px color-mix(in oklab, var(--accent) 50%, transparent); }` : '')),
    bouge ? [
      `@keyframes vavi-apparait { from { opacity: 0; translate: 0 ${ELAN[mouvement]}; } }`,
      '@supports (animation-timeline: view()) { @media (prefers-reduced-motion: no-preference) {',
      '  .apparait { animation: vavi-apparait linear both; animation-timeline: view(); animation-range: entry 0% cover 30%; }',
      '} }',
      // LES ORNEMENTS (28/11, `briques/ornements.tsx`) : le timbre tourne, le trait du mot souligné se trace en entrant à
      // l'écran ; sans `animation-timeline`, il se trace une fois au chargement. Rien de cela pour qui demande moins de mouvement.
      `@keyframes vavi-tourne { to { rotate: 360deg; } }`,
      `@keyframes vavi-trace { from { stroke-dashoffset: 1; } }`,
      '@media (prefers-reduced-motion: no-preference) {',
      `  .tourne { transform-box: fill-box; transform-origin: center; animation: vavi-tourne ${mouvement === 'vivant' ? 26 : 48}s linear infinite; }`,
      '  .se-trace { stroke-dasharray: 1; animation: vavi-trace 1.1s cubic-bezier(.6,.1,.3,1) .25s both; }',
      '  @supports (animation-timeline: view()) { .se-trace { animation-timeline: view(); animation-range: entry 20% cover 45%; animation-delay: 0s; } }',
      '}',
    ].join('\n') : '',
  ].filter(Boolean).join('\n');
}

/** L'initiale du nom, en capitale : la lettre de l'icône de l'onglet et de l'écran d'accueil. PURE. */
export const lInitiale = (nom: string): string => (/[\p{L}\p{N}]/u.exec(nom)?.[0] ?? '·').toLocaleUpperCase('fr');

/**
 * L'icône de l'onglet : l'initiale du nom sur l'accent de la direction, en SVG, sa couleur lisible sur l'accent. Chaque
 * app a la sienne, tirée d'app.json ; sans elle, le navigateur montre la même icône pour toutes. Un logo déposé la remplace.
 */
export function iconeDeLOnglet(nom: string, direction: Manifeste['direction']): string {
  // Le logo que le propriétaire a déposé dans la console (« Gérer le contenu ») est l'icône de l'onglet.
  if (direction.logo) return direction.logo;
  const initiale = lInitiale(nom);
  const { ACCENT, SUR_ACCENT } = jetonsDeLaPeau(direction);
  const echappee = initiale.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${ACCENT}"/>`
    + `<text x="32" y="44" font-size="34" font-weight="700" text-anchor="middle" font-family="system-ui,sans-serif" fill="${SUR_ACCENT}">${echappee}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
