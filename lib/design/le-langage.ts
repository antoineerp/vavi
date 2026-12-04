/**
 * LE LANGAGE VISUEL — ce que Claude reçoit pour rendre une page belle, et non seulement juste (Antoine, 26/11 : « on a perdu
 * beaucoup de qualité design, on avait deux fichiers importants : llm design intelligent et art direction »).
 *
 * Repris de constructor-v13 au 12/05 (948a77316), le code qui a fait les sites qu'Antoine aime : `lib/design/
 * llm-design-intelligence.ts` (palette par ambiance, motifs 2025/2026 à appliquer, listes, icônes), `lib/design/
 * art-direction.ts` (un style par registre, le mouvement) et `lib/prompts/files/modern-trends-2026.prompt.md` (compositions,
 * typographie, rythme, profondeur). Copies : /mnt/project-files/audit-design-26-11/.
 *
 * Ce qui n'est PAS repris : le choix du registre par listes de mots-clés (Claude le choisit), les sites de marque à copier,
 * les quotas (« 5 à 8 animations par page ») et le ton « INTERDIT ABSOLU » : des conseils et un langage, que Claude emploie
 * ou non selon le sujet (Antoine, 25/11 : « ne pas brider Claude, seulement des règles et des garde-fous »). Aucun métier
 * n'y est nommé. Les classes citées (`texte-degrade`, `verre`, `bande-ancre`, `fondu`, `maillage`, `ombre-teintee`, `souleve`,
 * `apparait`) sont posées par la peau (`la-peau.ts`, `lesEffets`), réglées par la direction. PUR.
 */
import type { Manifeste } from '../backend/app/manifeste';

type Registre = NonNullable<Manifeste['direction']['registre']>;

/** Comment écrire la direction d'app.json, avant `create_project` : le directeur artistique, c'est Claude. */
export const ECRIRE_LA_DIRECTION: readonly string[] = [
  'You are the art director of this request. Before `create_project`, write `direction` for THIS subject, its public and its words, never a default: its `intention` (signature, first screen, composition, header and footer in `chrome` (for an app, also the shell of its work screens), typography, material, voice, why these colours), its `registre`, its `mouvement`, its `signatureVisuelle`, and whether it takes `verre` and `degrade`; name in `intention.signature` the one or two ornaments of `@/briques/ornements` that belong to this direction, if any.',
  'Colours come from the subject and its mood, never from a default. Warm and welcoming: earth, terracotta, amber, sand. Natural: forest, sage, olive with a light warm accent. Raw and rugged: rust, copper or steel blue on charcoal. Luxurious: deep burgundy or bottle green with gold on ivory or black. Serious and trustworthy: navy, slate or teal. Playful: one saturated signature hue and its complement. Minimal: near black and white with ONE frank accent. Bold: a saturated contrasting duo, a dark background allowed. Say why in `intention.pourquoiDesCouleurs`.',
  'The accent carries colour (clearly saturated, never grey); `second` is its accomplice (close on the colour wheel, or opposite); `ancre` is the deep colour of the dark bands (the footer may be one), taken from the subject. Never violet, mauve or indigo unless the request names them; never the default blue of software; never an all-grey palette.',
  'Fonts carry the character: a serif with personality for headlines when the subject is crafted, sensory or editorial (Fraunces, Playfair Display, Cormorant, EB Garamond, Newsreader, Lora); a characterful sans for a bold, modern or technical subject (Bricolage Grotesque, Syne, Archivo, Sora, Outfit); body text in a readable sans (Inter, DM Sans, Manrope, Plus Jakarta Sans, Figtree, Instrument Sans, Work Sans). Space Grotesk is not proposed.',
  'Then write `autresDirections`: two other complete directions for the same subject, each with a short evocative `nom` (and give yours a `nom` too), clearly different from yours and from each other: another palette, another pair of fonts, another `registre` or `signatureVisuelle`. The owner compares the three in the console and sets one in a click; the same rules hold for each. When the owner asks for other directions later, write them with `configure_backend`.',
  'When the person already has a design (a Figma file, a Framer or other published site, screenshots), it IS the direction: read it first (Figma through Claude\'s Figma connector when the person has added it, otherwise ask for screenshots; a published site page by page with your web tools) and carry its colours, fonts, spacing, voice and page structure into `direction` and the pages; write `autresDirections` only if asked. Rebuild it with vavi\'s pages, `src/ui` and `src/briques`, never by pasting code exported elsewhere, and say it is a faithful rebuild, not a pixel copy. When the person asks for a redesign (the usual request: "keep my information and my design, make it better"), keep what makes it recognisable (logo, colours, voice, page structure, every text and fact) and improve the rest with this guide: typography, spacing, photos held larger, sections that alternate, a first screen chosen for the subject. Its texts are theirs; its images go through `import_images` once they say the images are theirs, otherwise `search_images`. A page the design lacks (contact, legal) follows the same direction.',
];

/** Le langage commun à toute page publique : typographie, rythme, profondeur, mouvement, listes, icônes. */
export const LE_LANGAGE: readonly string[] = [
  'Typography is the design, on ONE scale for the whole site, the same one the briques use: `titre-ouverture` for the h1 of a first screen, `titre-section` for the title of a section or the h1 of an inner page, `titre-bloc` for an item, a card or a step, `surtitre` for the small uppercase overline, `chapeau` for the sentence under a title (the direction sets their fonts, weight and colours; sizes are fluid from phone to wide screen). Hierarchy by size, weight and space, headlines in `text-foreground`, never all in the accent. Set a size by hand only to break the scale on purpose, once on a page (a monumental word, a giant figure).',
  'A rhythm that breaks inside one system. Each section takes its vertical space from `section` (the default), `section-serree` (compact) or `section-ample` (a breathing section, once or twice a page), and nothing else: no margin between sections, no `py-*` added on top. A full-height opening, at least one band in inverted contrast (`bande-ancre`) or full-width photo per page, one visual idea per section; never two sections in a row with the same structure, never a page of equal grey blocks. What stays the same keeps the page designed: one container width, one left edge where every text starts, the same overline-and-title pair from section to section.',
  'The first screen comes from `intention.premierEcran`, never by default the full-width photo with the title in its bottom-left corner. Choose among: the photo held full-frame under a monumental title; a split around 55/45 with the real thing on one side; the title alone, very large, with a wide photo below it; a photo framed with margins whose edge the title overlaps; two or three photos of different sizes composed around the title; the product or the result itself. Text set on a photo sits on `voile-photo` (denser on the side of the text), never on a uniform grey veil.',
  'Compose asymmetrically: unequal grids (`md:grid-cols-[3fr_2fr]`, `lg:grid-cols-5` with `lg:col-span-3`), a split opening around 55/45 with a real visual, a card that overlaps the photo next to it (`-mt-12`, `md:-ml-16`), a featured item twice the size of its neighbours, a magazine grid separated by 1px lines (`gap-px bg-border`), a horizontal scroll of photos (`flex overflow-x-auto snap-x`).',
  'Colour fades, it never sits in slabs: a section that needs a colour takes `fondu` (the page background fading into a light tint of the accent and the second hue, and back), the dark band `bande-ancre` fades from the anchor towards the accent, a photo melts into the page under `voile-photo`; neighbouring sections meet through a gradient, never at a hard edge between two plain colours. A large block of one plain colour (a whole section, a band, a wall of cards) is what a template does.',
  'Depth is soft and tinted: borders `border-border/60`, `ombre-teintee` on photos and highlighted cards rather than heavy grey shadows; `verre` (frosted glass) for a sticky header or a card floating over a photo; `maillage` (two soft colour blurs) behind an opening or a call; one or two key words of a headline in `texte-degrade` (`<span className="texte-degrade">…</span>`), never a whole paragraph.',
  'Motion makes the page alive without noise: `apparait` on sections and cards (they rise into view as one scrolls, natively, nothing hidden without JavaScript); `souleve` on cards and tiles that lead somewhere; photos that zoom slightly on hover (`group-hover:scale-[1.03] transition-transform duration-700`); buttons that answer the touch (`active:scale-[0.97]`). framer-motion is available for what CSS cannot do (a sticky title, a parallax photo with `useScroll`), never to hide content until JavaScript runs.',
  'A series (what is offered, the approach, the steps) takes the form of its content: an editorial list (one item per row, a photo or a sentence each, generous space), unequal columns (one large photo item and two compact text items), a horizontal scroll of six photos or more, tabs by category, a dense table for comparisons. Each item looks different from its neighbour by what it shows, never only by its icon.',
  'Ornaments give a page the hand of a studio (`@/briques/ornements`, rule `les-ornements`): a rotating circular stamp, a word underlined or circled by hand, a vertical margin label, a photo pill inside a headline, a drop cap, crop marks, a dot or line grid behind one section, a tilted rubber stamp, a graduated ruler, a list whose photo appears on hover, a button that fills from below, an offset frame. Pick one or two per page from the register and the signature of the direction, never the same set on every page, never all of them.',
  'Proof is concrete or absent: a long quotation in large italic type with its author and source, a figure with what it measures and its period, a real photo of the work. Never a counter without context, never a row of logos or avatars nobody gave.',
  'Icons from `lucide-react` only, functional and thin: `strokeWidth={1.5}` by default, `1.25` from `size-8`, `1` from `size-12`; `size-4` inline, `size-5` in buttons; never an emoji, never an icon in a coloured circle as the only content of a card.',
  'Photos are the subject itself, real and well framed (`search_images`, one to three concrete English words): close-ups of materials and gestures, places at their best light, products on a calm background; never a stock smile, never a photo that could illustrate any site. `search_images` shows you each photo it sets: keep only those that show the subject of their page, and replace (`replace: true`) the others. The photos of one site share one light and one colour (all warm, all cool, or all black and white), like the series of one photographer; one frame per role (the same ratio for the items of a series).',
  'Text is set with the conventions of its language and of good typesetting: in French a no-break space (U+00A0) before : ; ! ? and inside « », typographic apostrophes and quotes (’ “ ”), an en dash for ranges; no orphan word on the last line of a headline (rewrite it shorter); a body line of 55 to 75 characters (`max-w-prose`, `chapeau`).',
];

/**
 * CE QUI TRAHIT UN SITE GÉNÉRÉ (constructor-v13, 24/09 : « ce qui trahit le vibe coding » ; `docs/charte-design-
 * 2026-09-22.md` § K, interdits nommés et leur remplaçant ; `generateur/outils/direction.ts`, `marqueurs-de-gabarit.ts`),
 * avec les ajustements d'Antoine : rangée de cartes et héros centré permis sur un écran de travail (30/09), verre et
 * dégradé ciblé permis sur un site (12/05 repris le 14/10) ; la rangée de cartes à texte seul et les aplats de couleur
 * bannis d'une page publique (04/12 : « trop moche, trop simpliste », « des fondus de couleur, pas des gros pavés »). Chaque interdit porte son remplaçant : rien n'est retiré
 * sans dire quoi faire à la place. Ce qu'il remplace : rien, vavi n'en avait que trois (cartes pareilles, numéros en
 * décor, liste à filets).
 */
export const CE_QUI_TRAHIT: readonly string[] = [
  'What betrays a generated site, on a public page, and what to do instead. These are the shapes every AI site builder produces; a site that avoids them is recognised as designed:',
  'The full-width band in the accent colour with a centred headline and one button, closing the page (the generic "call to action" band); instead, end on something of the subject: a split with a real photo and the action beside it, the contact details themselves, a last image with one sentence.',
  'Sections stacked as alternating coloured bands (tinted, white, tinted, dark), each centred; instead, one inverted band at most where the content earns it, and sections that differ by their composition, not only by their background.',
  'The centred hero: a pill badge, a headline in gradient, a subtitle, two buttons, a row of avatars or "trusted by" logos; instead, a first screen derived from the subject and the direction\'s signature: a photo held full-frame, a split with the real thing, a monumental headline set off-centre.',
  'A row of three or four counters (big number, small label) with nothing they count; instead, one figure that matters, with what it measures and its period, next to what it is about.',
  'An icon in a rounded coloured square, repeated on each card; the sparkles icon ("AI"), decorative emoji, glows and halos (`blur-3xl` spots, `shadow-primary`); instead, a photo, a drawn pictogram of what the product is, or nothing.',
  'A gradient over the whole page background, or violet-to-cyan; a gradient on a full headline or a paragraph; instead, the direction\'s palette, a gradient on one or two words at most (`texte-degrade`).',
  '`rounded-2xl` and the same soft shadow on every block; instead, the direction\'s radius and depth only where something floats or is highlighted (`ombre-teintee`).',
  'A carousel as the first screen; giant step numbers (01, 02, 03); a "how it works" in three identical columns; instead, one image held, and steps told with their own picture or in a sentence.',
  'Generic stock photos (handshakes, laptops on a desk, smiling teams); instead, the real subject, close and specific, or the person\'s own images.',
  'The row of identical text cards: a section title, then three or four rounded boxes of the same size side by side, each a bold word and one short sentence, on a plain background (values, services, reasons, benefits); the most generic shape there is, it says nothing and shows nothing; instead, give each item what makes it real: an editorial list (one item per row, its photo or its drawing, a sentence that tells it), one large featured item with the others smaller beside it, a statement set large with the items woven into it, a split with a photo, or tabs; if the items are only words, write them as a sentence in the voice of the site.',
  'Large blocks of one plain colour: a section painted in a flat colour, a hard edge between two coloured bands, cards as flat slabs on a flat background; instead, `fondu` and the fading `bande-ancre` (colour that melts in and out), a photo, or the page background itself.',
  'Headlines that are labels ("Our services", "Why choose us", "Testimonials"); instead, a statement or a question in the voice of the site.',
];

/** Le style de chaque registre : ce que les pages publiques en tirent. */
export const PAR_REGISTRE: Readonly<Record<Registre, string>> = {
  classique: 'Register classique (premium editorial): a signature from the first screen (`signatureVisuelle`), a radical typographic contrast (huge headline, tiny overlines), one saturated accent on a tenth of the surface at most, asymmetric layouts that never repeat, at least one inverted band per page, thin dividers and large italic quotations.',
  editorial: 'Register editorial: typography first, headlines up to `text-7xl` against `text-xs` metadata; text and image offset on a diagonal grid rather than 50/50; pull quotes (`border-l-2 border-primary text-2xl italic`); a serif for accents mixed with a sans for the body; full-width photos with a caption laid on them.',
  narratif: 'Register narratif (immersive): full-height sections (`min-h-[90svh]`), photos full-bleed under a veil with the text on them, the scroll that tells a story in chapters, a section dedicated to materials or places in close-ups, cinematic serif headlines and wide-spaced overlines; each thing shown tells its story, not only its price.',
  catalogue: 'Register catalogue: photography first; the opening is a product or a collection shown large, never a slogan above the grid; a differentiated grid (one featured product twice the size, a mosaic, a carousel), hover zoom on each photo, price and action visible at once, a strong accent on badges, at least one editorial section between listings (the house, the know-how, a material).',
  brut: 'Register brut: ultra-large type (`text-8xl` and more), maximum contrast, asymmetric padding, thick rules (`border-y-4`), saturated colours or radical black and white, an irregular grid, a slight rotation on one element (`-rotate-1`), no compromise.',
  outil: 'Register outil (the screen is the product): the form, the result or the product\'s own screen visible from the first screen, a thin horizontal navigation, sections that follow the steps of the work rather than marketing blocks, colour as a functional signal (states, actions), figures with their trend and period.',
};

/**
 * LE LANGAGE DES ÉCRANS DE TRAVAIL (Antoine, 30/11 : « il y a des règles hardcodées de vavi alors qu'il faut suivre juste la
 * direction artistique ») : derrière un compte, Claude ne recevait aucune ligne du langage, et les règles lui tendaient une
 * seule coquille (colonne sombre à gauche) et la même carte blanche arrondie autour de chaque bloc ; toutes les apps métier
 * avaient donc le même gabarit d'administration. Ce qu'il remplace : `langage: []` pour une app privée. Aucun métier. PUR.
 */
export const LE_LANGAGE_DU_TRAVAIL: readonly string[] = [
  'The work screens behind an account follow the same direction as the public pages: its fonts and its one type scale (`titre-section` for the title of a screen, `titre-bloc` for a block, `surtitre` for an overline), its colours (`bg-ancre text-sur-ancre` for a dark column or bar, `text-seconde-texte` for the second hue), its radius and its register. They look like the tool of THIS trade, never like a generic admin template.',
  'The shell of the work screens comes from `intention.chrome`: a column with the brand and the screens (`<CoquilleDeTravail>` of `@/briques/travail` is this form, ready-made), a top bar with the screens as tabs, a narrow rail of icons with their names, a bar that follows the stages of the work, or no menu at all when the app has one screen. Whatever its form: every entry of `menu`, `<CommandeDuCompte />` once, a menu that folds on a phone, and the name of the open screen.',
  'Each screen is composed from its work, not from a dashboard template: the list beside the open row (list and detail), a board of the stages, a full-width dense table, a calendar, a document at reading width, the one figure the person acts on with its period, beside what it measures. `<EnTeteDEcran>` and `<Carte>` of `@/briques/travail` are ready pieces, not a must: a block may stand on a thin line, a band of `bg-secondary` or plain space rather than inside a card.',
  'Density follows the register: `outil` and `brut` are dense (compact rows, `text-sm`, thin lines, figures in `tabular-nums`); `classique`, `editorial` and `narratif` breathe (titles in the headline font, generous rows, the photo of a row where it has one); `catalogue` shows the rows by their photo.',
  'What betrays a generated admin, and what to do instead: a row of four counter cards on top of every screen, every block in the same white rounded card with the same shadow, a grey page with a dark sidebar by habit, an empty chart, a title that only repeats the menu; instead, the rows themselves, the figure that decides, the next gesture in view, a title that says what is waiting.',
  'Icons from `lucide-react` only, functional and thin: `strokeWidth={1.5}` by default; `size-4` inline, `size-5` in buttons; never an emoji, never an icon in a coloured circle as the only content of a block.',
  'Text is set with the conventions of its language: in French a no-break space (U+00A0) before : ; ! ? and inside « », typographic apostrophes; figures aligned in tables (`tabular-nums`), dates and amounts written as the person reads them.',
];

/** Le langage des écrans de travail d'une app sans vitrine : le leur, puis le style de son registre. PUR. */
export function leLangageDuTravail(direction?: Manifeste['direction']): readonly string[] {
  const registre = direction?.registre;
  return [...LE_LANGAGE_DU_TRAVAIL, ...(registre ? [PAR_REGISTRE[registre]] : [])];
}

/** Les lignes du langage pour une direction : comment l'écrire, le langage commun, puis le style de son registre. PUR. */
export function leLangageDe(direction?: Manifeste['direction']): readonly string[] {
  const registre = direction?.registre;
  const tous = registre ? [PAR_REGISTRE[registre]] : Object.values(PAR_REGISTRE);
  const effets = direction && (direction.verre === false || direction.degrade === false)
    ? [`This direction ${[direction.verre === false && 'has no glass (`verre` renders opaque)', direction.degrade === false && 'has no gradient (`texte-degrade` renders in the accent)'].filter(Boolean).join(' and ')}.`]
    : [];
  return [...LE_LANGAGE, ...tous, ...effets, ...CE_QUI_TRAHIT];
}
