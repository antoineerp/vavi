/**
 * CE QUI TRAHIT LA PAGE RENDUE — le jugement du relevé de l'accueil (`lib/seo/le-releve-de-la-page.ts`), rendu à Claude
 * avec le build vert (Antoine, 26/11 : « je vois encore des bandeaux très IA » ; « Oui pour contrôle »).
 *
 * Repris de constructor-v13 `generateur/oracle/marqueurs-de-gabarit.ts` (af23e80bb : `marqueursRetenus`, des seuils purs
 * sur un relevé brut), avec les interdits de `CE_QUI_TRAHIT` (`le-langage.ts`) que la page rendue montre. Ce qu'il
 * remplace : rien ; avant, `CE_QUI_TRAHIT` n'était que des mots dans le guide, et rien ne disait à Claude qu'il venait de
 * poser une de ces formes.
 *
 * QUALITÉ, JAMAIS UN REFUS : chaque forme est dite avec ce qu'elle a trouvé et ce qui la remplace ; Claude corrige au
 * tour, ou la garde si la personne l'a demandée (« ne pas brider Claude », 25/11). Seulement sur une app qui a une
 * vitrine publique : un écran de travail a le droit d'aligner des blocs égaux. Aucun mot lu, aucun métier.
 *
 * 07/12 (Antoine, après lecture d'un site de service qu'il aime : « il faut autoriser cela ») : les bandes alternées, la
 * rangée de chiffres et les étapes numérotées ne sont plus reprochées ; le relevé les mesure encore. PUR.
 */
import type { Manifeste } from '../backend/app/manifeste';
import { aUneVitrine } from './le-guide';

/** La forme du relevé (`lib/seo/le-releve-de-la-page`, même clés) : un compte et un exemple par forme. */
export type ReleveVu = Readonly<Record<string, { readonly n: number; readonly exemple: string } | undefined>>;

export const FORMES_QUI_TRAHISSENT = [
  { id: 'bande-d-appel', auMoins: 1, quoi: 'a band in the accent colour (or a gradient) with a centred headline and one or two buttons, nothing to see',
    auLieu: 'end on something of the subject: a split with a real photo and the action beside it (`<AppelFinal visuel={…}>`), the contact details themselves, a last image with one sentence' },
  { id: 'heros-centre', auMoins: 1, quoi: 'a centred first screen with two buttons and no image, plus a pill badge, a headline entirely in gradient or a row of avatars or logos',
    auLieu: 'a first screen derived from the subject and the direction’s `signatureVisuelle`: a photo held full-frame, a split with the real thing, a monumental headline set off-centre' },
  { id: 'carrousel-d-ouverture', auMoins: 1, quoi: 'a carousel of slides on the first screen',
    auLieu: 'one image held; what hides behind an arrow is not seen' },
  { id: 'icones-en-pastille', auMoins: 3, quoi: 'an icon alone in a coloured square, repeated on each item',
    auLieu: 'a photo of the thing, a drawn pictogram of what it is, or nothing: the item is told by what it shows' },
  { id: 'emojis', auMoins: 2, quoi: 'decorative emoji in the text',
    auLieu: 'a thin `lucide-react` icon where it helps the eye, or nothing' },
  { id: 'halos', auMoins: 1, quoi: 'glows and halos (blurred colour spots, a coloured shadow without offset)',
    auLieu: 'the direction’s depth: `ombre-teintee` where something floats, nothing glowing behind a title' },
  { id: 'degrade-etendu', auMoins: 1, quoi: 'a gradient over the page background, or on a whole headline or paragraph',
    auLieu: 'the direction’s palette, and headlines in the ink of the page' },
  { id: 'ligne-legale-absente', auMoins: 1, quoi: 'no link to the legal pages that vavi serves (legal notice, privacy)',
    auLieu: 'end the footer you compose with `<LigneLegale />` of `@/briques/chrome`' },
  { id: 'meme-carte-partout', auMoins: 6, quoi: 'the same large rounded card with the same soft shadow on every block',
    auLieu: 'the direction’s radius, and depth only where something floats or is highlighted' },
  { id: 'cartes-a-texte-seul', auMoins: 3, quoi: 'a row of identical boxes, each a bold title and one short sentence, nothing to see (the most generic section there is)',
    auLieu: 'give each item what makes it real: an editorial list with its photo or drawing, one large featured item with the others smaller, a statement set large with the items woven in, a split with a photo, tabs; or write the items as one sentence' },
  { id: 'aplat-de-couleur', auMoins: 1, quoi: 'a large section painted in one saturated or dark plain colour, with hard edges against its neighbours (a pale tint is allowed)',
    auLieu: 'colour that fades: `fondu` on the section, or `bande-ancre` (it fades from the anchor towards the accent), a photo, or the page background' },
  { id: 'mot-souligne', auMoins: 1, quoi: 'a word of a headline underlined or circled with a hand-drawn stroke',
    auLieu: 'let the headline carry itself: its font, its size and its words; set one word apart, if needed, by the italic or the weight of the same family' },
  { id: 'surtitres-partout', auMoins: 3, quoi: 'a small uppercase overline above almost every section title (the most recognisable mark of a generated page)',
    auLieu: 'titles that stand alone; keep an overline once or twice a page, only where it says something (a place, a year, a step)' },
] as const;

export interface FormeQuiTrahit { readonly what: string; readonly found: string; readonly instead: string }

/** Les formes du relevé qui passent leur seuil, dans l'ordre de la liste ; vide : rien à dire. PUR. */
export function ceQuiTrahitLaPage(m: Manifeste, releve: ReleveVu | null | undefined): readonly FormeQuiTrahit[] {
  if (!releve || !aUneVitrine(m)) return [];
  const out: FormeQuiTrahit[] = [];
  for (const f of FORMES_QUI_TRAHISSENT) {
    const r = releve[f.id];
    if (!r || r.n < f.auMoins) continue;
    // Une direction sans dégradé (`degrade: false`) a choisi l'aplat : il n'est pas reproché.
    if (f.id === 'aplat-de-couleur' && m.direction?.degrade === false) continue;
    out.push({ what: f.quoi, found: `${r.n} on the home page${r.exemple ? `, at « ${r.exemple} »` : ''}`, instead: f.auLieu });
  }
  return out;
}

/** Le seuil d'un dessin travaillé (règle `le-dessin` : soixante à cent cinquante formes). */
export const FORMES_D_UN_DESSIN_TRAVAILLE = 60;

/**
 * LE DESSIN DE L'ACCUEIL (Antoine, 26/11 : « toujours un dessin à la main par site web », « beaucoup plus travaillés ») :
 * absent, ou trop simple pour être une scène, il est dit à Claude avec ce qui le ferait. Qualité, jamais un refus ; sur
 * un site ou une app à vitrine publique seulement, jamais une boutique (Antoine, 11/11 et 26/11). PUR.
 */
export function leDessinDeLaPage(m: Manifeste, releve: ReleveVu | null | undefined): string | undefined {
  if (!releve || !aUneVitrine(m) || (m.nature !== 'site' && m.nature !== 'app')) return undefined;
  const d = releve['dessin'];
  // 23/12 (Antoine : « un dessin seulement quand il sert le sujet ») : son absence n'est plus dite ; présent, il est travaillé.
  if (!d || d.n === 0) return undefined;
  if (d.n < FORMES_D_UN_DESSIN_TRAVAILLE) return `The drawing « ${d.exemple} » has ${d.n} shapes: too basic for a scene. Draw it as an illustrator would (rule \`le-dessin\`): three planes and a focal point, people with a posture and hands, objects with their details, shadows and materials with the ready hatchings (\`url(#dessin-hachures-foreground)\`), varied outlines; ${FORMES_D_UN_DESSIN_TRAVAILLE} shapes or more. Or remove it if it does not serve this subject: most sites have none.`;
  return undefined;
}

/**
 * Le logo de l'en-tête rendu (règle `le-logo`, Antoine 02/12, précisée le 23/12 : un symbole dessiné et le nom dans une
 * vraie police) : rendu avec le build vert, jamais un refus. Le logo déposé par le propriétaire (`direction.logo`) le
 * remplace : rien à dire. Ce qu'il remplace : un seuil de six formes, qui poussait à tracer les lettres en chemins.
 */
export function leLogoDeLaPage(m: Manifeste, releve: ReleveVu | null | undefined): string | undefined {
  if (!releve || m.direction?.logo) return undefined;
  const l = releve['logo'];
  if (!l || l.n !== 0) return undefined;
  return 'The header shows the name with no drawn symbol: draw this project\'s symbol in SVG beside the name set in a font of the direction (`src/Logo.tsx`, rule `le-logo`), and put it in `src/Chrome.tsx` where the brand links to the home page.';
}
