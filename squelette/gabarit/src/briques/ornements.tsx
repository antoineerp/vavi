/**
 * LES ORNEMENTS — de petits gestes graphiques d'éditeur, qui donnent à une page publique la patte d'un studio (retour du
 * 28/11 : « je trouve le site pauvre » ; proposés : le timbre au texte qui tourne, le mot souligné à la main, l'étiquette
 * verticale, la vignette dans le titre, la lettrine, les repères de coupe, la trame, le tampon, la règle graduée, l'aperçu
 * au survol, le bouton qui se remplit et le cadre décalé). Ce qu'ils remplacent : rien ; Claude n'avait que des sections
 * entières, et l'œil d'une page générée reconnaît des blocs nus.
 *
 * Chacun se règle par la direction de l'app et rien d'autre : ses couleurs et ses polices (les jetons), son mouvement
 * (`tourne` et `se-trace`, posés par la peau : `immobile` les arrête, et rien ne bouge pour qui demande moins de
 * mouvement). Ils n'écrivent aucun texte : celui de la page passe par `children`, si bien que le propriétaire le réécrit
 * dans l'aperçu (`data-texte` est transmis). Claude en choisit un ou deux par page, selon la direction ; aucun n'est imposé.
 */
import { useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from '../ui/cn';

/** Ce que le build pose sur un élément qui porte un texte (`textes-situes.ts`) : transmis, le texte reste réécrivable. */
type Situe = { readonly 'data-texte'?: string };

/**
 * Le timbre : un texte sur un cercle qui tourne lentement, un signe au centre (`centre` : une icône de `lucide-react`, une
 * initiale…). Il se pose en coin d'une photo ou à côté d'un titre (`className` : sa place, sa taille, sa couleur par
 * `text-…`). Le texte fait le tour entier, ses lettres espacées pour le remplir : une phrase courte, terminée par « · ».
 */
export function TimbreTournant({ children, centre, className, ...situe }: Situe & {
  readonly children: string;
  readonly centre?: ReactNode;
  readonly className?: string;
}) {
  return (
    <div data-piece="timbre-tournant" data-texte={situe['data-texte']} className={cn('relative size-28 shrink-0 text-foreground md:size-36', className)}>
      <svg viewBox="0 0 200 200" className="size-full" aria-hidden="true">
        <defs><path id="timbre-cercle" d="M100,100 m-78,0 a78,78 0 1,1 156,0 a78,78 0 1,1 -156,0" /></defs>
        <g className="tourne">
          <text className="fill-current font-texte text-[19px] font-semibold uppercase" textLength="486" lengthAdjust="spacing">
            <textPath href="#timbre-cercle">{children}</textPath>
          </text>
        </g>
      </svg>
      <span className="sr-only">{children}</span>
      {centre ? <div className="absolute inset-0 grid place-items-center [&_svg]:size-1/4">{centre}</div> : null}
    </div>
  );
}

const TRACES = {
  trait: { vue: '0 0 200 20', d: 'M3 14 C 40 6, 90 8, 130 11 S 185 15, 197 7' },
  double: { vue: '0 0 200 24', d: 'M4 10 C 60 4, 140 5, 196 9 M10 19 C 70 13, 130 15, 188 17' },
  vague: { vue: '0 0 200 20', d: 'M3 12 Q 20 2, 37 12 T 71 12 T 105 12 T 139 12 T 173 12 T 197 10' },
  cercle: { vue: '0 0 200 80', d: 'M112 8 C 50 2, 6 22, 8 44 C 10 66, 70 76, 120 72 C 170 68, 196 52, 192 34 C 188 14, 140 4, 92 10' },
} as const;

/**
 * Le mot souligné ou entouré d'un trait de feutre, qui se trace quand il entre à l'écran : un ou deux mots d'un grand titre,
 * jamais une phrase. `forme` : `trait` (défaut), `double`, `vague`, `cercle`. Le trait prend l'accent (`text-…` le change).
 */
export function MotSouligne({ children, forme = 'trait', className, ...situe }: Situe & {
  readonly children: ReactNode;
  readonly forme?: keyof typeof TRACES;
  readonly className?: string;
}) {
  const t = TRACES[forme];
  const cercle = forme === 'cercle';
  return (
    <span data-piece="mot-souligne" data-texte={situe['data-texte']} className={cn('relative inline-block whitespace-nowrap', cercle && 'mx-[0.12em]')}>
      <span className="relative z-10">{children}</span>
      <svg viewBox={t.vue} preserveAspectRatio="none" aria-hidden="true"
        className={cn('pointer-events-none absolute max-w-none text-primary', cercle ? '-left-[0.22em] -top-[0.12em] h-[calc(100%+0.24em)] w-[calc(100%+0.44em)]' : '-bottom-[0.18em] left-0 h-[0.32em] w-full', className)}>
        {/* Le trait garde son épaisseur quelle que soit la largeur du mot (`non-scaling-stroke`) : étiré avec le dessin, il
            devenait trois fois plus gras sur un grand titre et débordait sur les mots voisins (28/11). */}
        <path d={t.d} pathLength={1} className="se-trace fill-none stroke-current" strokeLinecap="round" vectorEffect="non-scaling-stroke"
          style={{ strokeWidth: cercle ? 'max(2px, 0.045em)' : 'max(2px, 0.07em)' }} />
      </svg>
    </span>
  );
}

/**
 * L'étiquette verticale, en marge d'une section ou d'une photo : une mention d'éditeur (une année, un lieu, un chapitre),
 * lue de bas en haut le long du bord. Le parent est `relative` ; sur téléphone, elle redevient une petite ligne au-dessus.
 */
export function EtiquetteVerticale({ children, cote = 'gauche', className, ...situe }: Situe & {
  readonly children: ReactNode;
  readonly cote?: 'gauche' | 'droite';
  readonly className?: string;
}) {
  return (
    <p data-piece="etiquette-verticale" data-texte={situe['data-texte']} className={cn(
      'mb-4 text-[0.7rem] font-semibold uppercase tracking-[0.3em] text-muted-foreground',
      'md:absolute md:top-0 md:mb-0 md:rotate-180 md:[writing-mode:vertical-rl]',
      cote === 'gauche' ? 'md:-left-10 lg:-left-14' : 'md:-right-10 lg:-right-14', className)}>
      {children}
    </p>
  );
}

/** La vignette dans la ligne d'un grand titre : une petite photo en pilule posée entre deux mots (`<Photo nom="…" />`). */
export function VignetteEnLigne({ children, className }: { readonly children: ReactNode; readonly className?: string }) {
  return (
    <span data-piece="vignette-en-ligne" className={cn('mx-[0.12em] inline-block h-[0.78em] w-[1.9em] translate-y-[0.06em] overflow-hidden rounded-full align-baseline ombre-teintee [&_img]:size-full [&_img]:object-cover', className)}>
      {children}
    </span>
  );
}

/** La lettrine : le paragraphe d'introduction ouvre sur sa première lettre haute de trois lignes, dans la police des titres. */
export function Lettrine({ children, cadre = false, className, ...situe }: Situe & {
  readonly children: ReactNode;
  /** Un filet fin autour de la lettre. */
  readonly cadre?: boolean;
  readonly className?: string;
}) {
  return (
    <p data-piece="lettrine" data-texte={situe['data-texte']} className={cn(
      'text-pretty text-lg leading-relaxed first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:font-titre first-letter:text-[4.4em] first-letter:leading-[0.78] first-letter:text-accent-texte',
      cadre && 'first-letter:border first-letter:border-border first-letter:px-2 first-letter:py-1', className)}>
      {children}
    </p>
  );
}

/** Les repères de coupe d'imprimerie aux quatre coins d'un bloc ou d'une photo ; `croix` : une fine croix de calage en plus. */
export function ReperesDeCoupe({ children, croix = false, className }: { readonly children: ReactNode; readonly croix?: boolean; readonly className?: string }) {
  const coin = 'pointer-events-none absolute size-4 border-foreground/50';
  return (
    <div data-piece="reperes-de-coupe" className={cn('relative p-3', className)}>
      <span aria-hidden="true" className={cn(coin, 'left-0 top-0 border-l border-t')} />
      <span aria-hidden="true" className={cn(coin, 'right-0 top-0 border-r border-t')} />
      <span aria-hidden="true" className={cn(coin, 'bottom-0 left-0 border-b border-l')} />
      <span aria-hidden="true" className={cn(coin, 'bottom-0 right-0 border-b border-r')} />
      {croix ? (
        <svg aria-hidden="true" viewBox="0 0 20 20" className="pointer-events-none absolute -right-7 top-1/2 hidden size-5 -translate-y-1/2 fill-none stroke-foreground/50 md:block">
          <circle cx="10" cy="10" r="5" /><path d="M10 0v20M0 10h20" />
        </svg>
      ) : null}
      {children}
    </div>
  );
}

/** La trame d'architecte derrière UNE section : une grille fine ou des points, qui s'effacent vers les bords. */
export function Trame({ children, motif = 'points', className }: { readonly children: ReactNode; readonly motif?: 'points' | 'grille'; readonly className?: string }) {
  const encre = 'color-mix(in oklab, var(--sur-fond) 14%, transparent)';
  const style: CSSProperties = motif === 'points'
    ? { backgroundImage: `radial-gradient(${encre} 1px, transparent 1.2px)`, backgroundSize: '18px 18px' }
    : { backgroundImage: `linear-gradient(${encre} 1px, transparent 1px), linear-gradient(90deg, ${encre} 1px, transparent 1px)`, backgroundSize: '28px 28px' };
  return (
    <div data-piece="trame" className={cn('relative isolate', className)}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_78%)]" style={style} />
      {children}
    </div>
  );
}

/** Le grain d'encre d'un tampon : un bruit qui ronge un peu la couleur. */
const ENCRE = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><filter id="e"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -0.9 1.2"/></filter><rect width="120" height="120" filter="url(#e)"/></svg>')}")`;

/**
 * Le tampon : un cachet incliné à double filet, en capitales espacées, à l'encre de l'accent. Il certifie un fait que la
 * personne a donné (une origine, une année, un lieu), jamais une garantie que rien ne tient.
 */
export function Tampon({ children, className, ...situe }: Situe & { readonly children: ReactNode; readonly className?: string }) {
  return (
    <span data-piece="tampon" data-texte={situe['data-texte']} style={{ maskImage: ENCRE, WebkitMaskImage: ENCRE }}
      className={cn('inline-flex -rotate-6 items-center gap-2 rounded-sm border-[3px] border-double border-current px-4 py-2 font-mono text-xs font-bold uppercase tracking-[0.25em] text-accent-texte', className)}>
      {children}
    </span>
  );
}

/**
 * La règle graduée à la place d'un simple filet : de petites graduations, une plus haute de loin en loin ; `reperes` : les
 * mots ou valeurs réels posés dessous (des années, des étapes nommées, des distances), jamais des numéros en décor.
 */
export function RegleGraduee({ reperes, className }: { readonly reperes?: readonly string[]; readonly className?: string }) {
  const encre = 'color-mix(in oklab, var(--sur-fond) 45%, transparent)';
  return (
    <div data-piece="regle-graduee" className={cn('my-10 w-full', className)} role="separator">
      <div aria-hidden="true" className="h-3 border-b border-foreground/40" style={{
        backgroundImage: `repeating-linear-gradient(90deg, ${encre} 0 1px, transparent 1px 10px), repeating-linear-gradient(90deg, ${encre} 0 1px, transparent 1px 100px)`,
        backgroundSize: '100% 40%, 100% 100%', backgroundPosition: 'bottom, bottom', backgroundRepeat: 'repeat-x' }} />
      {reperes && reperes.length > 0 ? (
        <ul className="mt-2 flex justify-between font-mono text-[0.7rem] uppercase tracking-[0.2em] text-muted-foreground">
          {reperes.map((r) => <li key={r}>{r}</li>)}
        </ul>
      ) : null}
    </div>
  );
}

export interface ElementApercu {
  readonly titre: string;
  readonly detail?: string;
  /** Une `<Photo nom="…" />`. */
  readonly photo: ReactNode;
  readonly vers?: string;
}

/**
 * L'aperçu au survol : une liste de grands titres, sans filet entre eux ; la photo de celui qu'on survole (ou qu'on atteint
 * au clavier) s'affiche dans le cadre d'à côté. Sur téléphone, chaque titre montre sa photo sous lui. Sans JavaScript, la
 * première reste affichée.
 */
export function ListeAApercu({ elements, className }: { readonly elements: readonly ElementApercu[]; readonly className?: string }) {
  const [vu, setVu] = useState(0);
  return (
    <div data-piece="liste-a-apercu" className={cn('grid items-start gap-10 md:grid-cols-[3fr_2fr] md:gap-16', className)}>
      <ul className="space-y-6 md:space-y-8">
        {elements.map((e, i) => {
          const corps = (
            <>
              <span className={cn('block text-balance font-titre text-3xl leading-[1.05] tracking-tight transition-colors md:text-5xl', i === vu ? 'text-foreground' : 'md:text-foreground/35')}>{e.titre}</span>
              {e.detail ? <span className="mt-2 block max-w-md text-pretty text-muted-foreground">{e.detail}</span> : null}
              <span className="mt-4 block aspect-[4/3] overflow-hidden rounded-lg md:hidden [&_img]:size-full">{e.photo}</span>
            </>
          );
          const geste = { onMouseEnter: () => setVu(i), onFocus: () => setVu(i), className: 'group block outline-offset-4' };
          return <li key={e.titre}>{e.vers ? <Link to={e.vers} {...geste}>{corps}</Link> : <div tabIndex={0} {...geste}>{corps}</div>}</li>;
        })}
      </ul>
      <div aria-hidden="true" className="sticky top-24 hidden aspect-[4/5] overflow-hidden rounded-lg ombre-teintee md:block">
        {elements.map((e, i) => (
          <div key={e.titre} className={cn('absolute inset-0 transition-[opacity,scale] duration-500 [&_img]:size-full', i === vu ? 'scale-100 opacity-100' : 'scale-[1.04] opacity-0')}>{e.photo}</div>
        ))}
      </div>
    </div>
  );
}

/**
 * Le bouton net, filet d'un pixel, dont le fond se remplit de bas en haut au survol en inversant la couleur du texte.
 * `vers` : une page de l'app (sinon, `href` pour une adresse externe).
 */
export function BoutonRempli({ children, vers, href, className, ...situe }: Situe & {
  readonly children: ReactNode;
  readonly vers?: string;
  readonly href?: string;
  readonly className?: string;
}) {
  const classes = cn('group relative isolate inline-flex items-center gap-2 overflow-hidden border border-foreground px-7 py-3.5 text-sm font-semibold uppercase tracking-[0.14em] text-foreground',
    'transition-colors duration-300 hover:text-background focus-visible:text-background active:scale-[0.98]',
    'before:absolute before:inset-0 before:-z-10 before:origin-bottom before:scale-y-0 before:bg-foreground before:transition-transform before:duration-300 hover:before:scale-y-100 focus-visible:before:scale-y-100', className);
  return vers
    ? <Link to={vers} data-piece="bouton-rempli" data-texte={situe['data-texte']} className={classes}>{children}</Link>
    : <a href={href} data-piece="bouton-rempli" data-texte={situe['data-texte']} className={classes}>{children}</a>;
}

/** Le cadre décalé : la photo doublée d'un rectangle vide, décalé en bas à droite, qui se réaligne au survol. */
export function CadreDecale({ children, plein = false, className }: {
  readonly children: ReactNode;
  /** Le rectangle en aplat de la seconde teinte plutôt qu'en filet de l'accent. */
  readonly plein?: boolean;
  readonly className?: string;
}) {
  return (
    <div data-piece="cadre-decale" className={cn('group relative isolate mb-3 mr-3', className)}>
      <div aria-hidden="true" className={cn('absolute inset-0 -z-10 translate-x-3 translate-y-3 rounded-lg transition-transform duration-500 group-hover:translate-x-0 group-hover:translate-y-0',
        plein ? 'bg-seconde/70' : 'border border-primary')} />
      <div className="size-full overflow-hidden rounded-lg [&_img]:size-full [&_img]:object-cover">{children}</div>
    </div>
  );
}
