/**
 * LES EFFETS DE STUDIO — le mouvement qu'une agence donne à une page publique (Antoine, 08/12 : « il manque des animations
 * lorsque c'est utile, comme des blocs qui se superposent lors du scroll, des animations à la main […] tout le travail
 * d'une vraie agence design »). CE QU'ILS REMPLACENT : un conseil du guide (« framer-motion est disponible ») que Claude
 * ne suivait presque jamais, faute de pièce prête ; il réinventait, ou s'abstenait.
 *
 * Chaque effet se règle par la direction de l'app et rien d'autre : son `mouvement` (`vivant` ample, `discret` retenu,
 * `immobile` : aucun effet, la page reste entière) et le souhait de la personne (moins de mouvement : rien ne bouge). Sans
 * JavaScript, pour un moteur de recherche ou au pré-rendu, tout le contenu est là, à sa place, sans rien de caché. Chacun
 * porte `data-effet` : vavi le fait défiler après le build et vérifie qu'il joue (`lib/seo/le-mouvement.ts`). Aucun texte
 * n'est écrit ici : celui de la page passe par `children` et reste réécrivable dans l'aperçu (`data-texte` transmis).
 */
import { Children, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { motion, useInView, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue } from 'framer-motion';
import { cn } from '../ui/cn';

type Situe = { readonly 'data-texte'?: string };
export type Mouvement = 'vivant' | 'discret' | 'immobile';

/** Le mouvement de la direction (`--duree` de `tokens.css`), coupé pour qui demande moins de mouvement ; `immobile` avant le montage. */
export function useMouvement(): Mouvement {
  const reduit = useReducedMotion();
  const [m, setM] = useState<Mouvement>('immobile');
  useEffect(() => {
    const d = getComputedStyle(document.documentElement).getPropertyValue('--duree').trim();
    setM(reduit || d === '0ms' ? 'immobile' : d === '160ms' ? 'discret' : 'vivant');
  }, [reduit]);
  return m;
}

const ampleur = (m: Mouvement): number => (m === 'vivant' ? 1 : m === 'discret' ? 0.5 : 0);

/* ── Les cartes qui s'empilent ─────────────────────────────────────────── */

/**
 * Des blocs qui se superposent au défilement : chaque carte reste collée un peu plus bas que la précédente et vient la
 * recouvrir ; celle du dessous recule et s'assombrit à peine. Pour une suite qui se lit dans l'ordre (les étapes d'une
 * méthode, les chapitres d'une histoire, trois à six offres). `haut` : l'écart sous l'en-tête collant, en rem.
 * Chaque enfant est une carte entière, écrite par la page (sa photo, son titre, son texte, sur `bg-surface` ou `fondu`).
 */
export function CartesEmpilees({ children, haut = 6, className }: { readonly children: ReactNode; readonly haut?: number; readonly className?: string }) {
  const cartes = Children.toArray(children);
  const m = useMouvement();
  return (
    <div data-effet="cartes-empilees" className={cn('relative flex flex-col gap-[8vh] pb-[8vh]', className)}>
      {cartes.map((carte, i) => (
        <CarteEmpilee key={i} i={i} n={cartes.length} haut={haut} m={m}>{carte}</CarteEmpilee>
      ))}
    </div>
  );
}

function CarteEmpilee({ children, i, n, haut, m }: { readonly children: ReactNode; readonly i: number; readonly n: number; readonly haut: number; readonly m: Mouvement }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const recul = 1 - (n - 1 - i) * 0.035 * ampleur(m);
  const echelle = useTransform(scrollYProgress, [0, 1], [1, i === n - 1 ? 1 : recul]);
  const voile = useTransform(scrollYProgress, [0, 1], [1, i === n - 1 ? 1 : 1 - 0.18 * ampleur(m)]);
  const filtre = useTransform(voile, (v) => `brightness(${v})`);
  return (
    <div ref={ref} className="sticky" style={{ top: `${haut + i * 1.5}rem` }}>
      <motion.div data-effet-joue="" style={m === 'immobile' ? undefined : { scale: echelle, filter: filtre, transformOrigin: 'top center' }}
        className="ombre-teintee overflow-hidden rounded-lg">
        {children}
      </motion.div>
    </div>
  );
}

/* ── La section fixée ─────────────────────────────────────────────────── */

export interface Temps { readonly titre: ReactNode; readonly texte?: ReactNode; readonly visuel: ReactNode }

/**
 * Une section qui reste en place pendant que son texte défile : à gauche (ou à droite, `inverse`) le visuel du temps lu,
 * qui se remplace en fondu ; de l'autre côté, les temps l'un sous l'autre, le temps lu en pleine encre, les autres
 * atténués. Pour montrer un produit, un lieu ou une méthode en trois à cinq temps. Au téléphone, chaque temps porte son
 * visuel au-dessus de lui, sans rien de fixé.
 */
export function SectionFixee({ temps, inverse = false, className }: { readonly temps: readonly Temps[]; readonly inverse?: boolean; readonly className?: string }) {
  const [lu, setLu] = useState(0);
  const m = useMouvement();
  return (
    <div data-effet="section-fixee" className={cn('grid gap-10 md:grid-cols-2 md:gap-16', className)}>
      <div className={cn('relative hidden md:block', inverse && 'md:order-2')}>
        <div className="sticky top-[12vh] aspect-[4/5] overflow-hidden rounded-lg ombre-teintee">
          {temps.map((t, i) => (
            <motion.div key={i} data-effet-joue="" className="absolute inset-0 [&_img]:size-full [&_img]:object-cover"
              initial={false} animate={{ opacity: i === lu ? 1 : 0, scale: i === lu || m === 'immobile' ? 1 : 1 + 0.04 * ampleur(m) }}
              transition={{ duration: m === 'immobile' ? 0 : 0.6, ease: [0.22, 0.61, 0.36, 1] }} aria-hidden={i !== lu}>
              {t.visuel}
            </motion.div>
          ))}
        </div>
      </div>
      <div className="flex flex-col">
        {temps.map((t, i) => <TempsLu key={i} i={i} t={t} actif={i === lu} surLu={setLu} />)}
      </div>
    </div>
  );
}

function TempsLu({ i, t, actif, surLu }: { readonly i: number; readonly t: Temps; readonly actif: boolean; readonly surLu: (i: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const vu = useInView(ref, { margin: '-45% 0px -45% 0px' });
  useEffect(() => { if (vu) surLu(i); }, [vu, surLu, i]);
  return (
    <div ref={ref} className={cn('flex min-h-[60vh] flex-col justify-center gap-3 py-8 transition-opacity duration-500 md:min-h-[70vh]', actif ? 'opacity-100' : 'md:opacity-40')}>
      <div className="mb-4 overflow-hidden rounded-lg md:hidden [&_img]:aspect-[4/3] [&_img]:w-full [&_img]:object-cover">{t.visuel}</div>
      <h3 className="titre-bloc">{t.titre}</h3>
      {t.texte ? <div className="chapeau">{t.texte}</div> : null}
    </div>
  );
}

/* ── Le trait qui se dessine ──────────────────────────────────────────── */

const TRAITS = {
  boucle: { vue: '0 0 600 200', d: 'M10 150 C 120 40, 200 40, 240 110 S 320 190, 360 120 S 420 20, 480 70 S 560 160, 590 60' },
  fleche: { vue: '0 0 300 160', d: 'M12 140 C 60 40, 150 20, 250 60 M232 30 L 262 62 L 222 82' },
  vague: { vue: '0 0 800 80', d: 'M0 40 Q 50 0, 100 40 T 200 40 T 300 40 T 400 40 T 500 40 T 600 40 T 700 40 T 800 40' },
  spirale: { vue: '0 0 200 200', d: 'M100 100 m 0 -6 a 6 6 0 1 1 -6 6 a 14 14 0 1 1 14 14 a 24 24 0 1 1 -24 -24 a 36 36 0 1 1 36 36 a 50 50 0 1 1 -50 -50 a 66 66 0 1 1 66 66' },
  chemin: { vue: '0 0 400 600', d: 'M200 0 C 380 90, 20 160, 200 250 S 380 420, 200 500 S 60 580, 200 600' },
} as const;

/**
 * Un trait de plume qui se dessine à mesure qu'on fait défiler : en fond d'une section, entre deux blocs pour mener l'œil,
 * sous un titre. `forme` : `boucle`, `fleche`, `vague`, `spirale`, `chemin` (vertical, le long d'une suite), ou `d`, un
 * tracé SVG à soi (sa `vue`). Le trait prend l'accent (`text-…` le change) ; `epaisseur` en unités du dessin.
 */
export function TraitDessine({ forme = 'boucle', d, vue, epaisseur = 3, className }: {
  readonly forme?: keyof typeof TRAITS; readonly d?: string; readonly vue?: string; readonly epaisseur?: number; readonly className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const m = useMouvement();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 85%', 'end 40%'] });
  const longueur = useSpring(scrollYProgress, { stiffness: 120, damping: 30 });
  const t = d ? { vue: vue ?? '0 0 600 200', d } : TRAITS[forme];
  return (
    <div ref={ref} data-effet="trait-dessine" aria-hidden="true" className={cn('text-primary', className)}>
      <svg viewBox={t.vue} fill="none" className="h-auto w-full">
        <motion.path data-effet-joue="" d={t.d} stroke="currentColor" strokeWidth={epaisseur} strokeLinecap="round" strokeLinejoin="round"
          style={m === 'immobile' ? undefined : { pathLength: longueur }} />
      </svg>
    </div>
  );
}

/* ── La photo qui se dévoile ──────────────────────────────────────────── */

/**
 * Une photo qui se découvre en entrant à l'écran, comme un rideau qu'on tire (`depuis` : `bas`, `gauche`, `droite`,
 * `centre`), la photo elle-même légèrement plus grande qui se pose. Pour la grande photo d'une section, une fois ou deux
 * par page. L'enfant est la photo (`<Photo>`, `<img>`), qui remplit le cadre ; `className` : la taille et le ratio du cadre.
 */
export function PhotoDevoilee({ children, depuis = 'bas', className }: { readonly children: ReactNode; readonly depuis?: 'bas' | 'gauche' | 'droite' | 'centre'; readonly className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const vu = useInView(ref, { once: true, margin: '0px 0px -15% 0px' });
  const m = useMouvement();
  const cache = { bas: 'inset(100% 0 0 0)', gauche: 'inset(0 100% 0 0)', droite: 'inset(0 0 0 100%)', centre: 'inset(50% 50% 50% 50%)' }[depuis];
  const ouvert = m === 'immobile' || vu;
  return (
    <div ref={ref} data-effet="photo-devoilee" className={cn('relative overflow-hidden rounded-lg [&_img]:size-full [&_img]:object-cover', className)}>
      <motion.div data-effet-joue="" className="size-full" initial={false}
        animate={m === 'immobile' ? { clipPath: 'inset(0 0 0 0)', scale: 1 } : { clipPath: ouvert ? 'inset(0 0 0 0)' : cache, scale: ouvert ? 1 : 1 + 0.12 * ampleur(m) }}
        transition={{ duration: m === 'vivant' ? 1.2 : 0.8, ease: [0.65, 0, 0.35, 1] }}>
        {children}
      </motion.div>
    </div>
  );
}

/* ── Le défilement horizontal ─────────────────────────────────────────── */

/**
 * Une rangée qui défile de côté pendant qu'on descend : la section se fixe, ses éléments passent de droite à gauche, puis
 * la page reprend. Pour une galerie, une collection, une suite de réalisations (cinq éléments ou plus, chacun large d'un
 * demi-écran environ, écrit par la page). `titre` : ce qui reste en place au-dessus. Au téléphone, une rangée qu'on fait
 * glisser du doigt.
 */
export function DefilementHorizontal({ children, titre, className }: { readonly children: ReactNode; readonly titre?: ReactNode; readonly className?: string }) {
  const elements = Children.toArray(children);
  const ref = useRef<HTMLDivElement>(null);
  const piste = useRef<HTMLDivElement>(null);
  const m = useMouvement();
  const [course, setCourse] = useState(0);
  useEffect(() => {
    const mesurer = () => setCourse(Math.max(0, (piste.current?.scrollWidth ?? 0) - window.innerWidth + 48));
    mesurer();
    window.addEventListener('resize', mesurer);
    return () => window.removeEventListener('resize', mesurer);
  }, [elements.length]);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  const x = useTransform(scrollYProgress, [0, 1], [0, -course]);
  const fixe = m !== 'immobile' && course > 0;
  return (
    <div ref={ref} data-effet="defilement-horizontal" className={cn('relative', className)} style={fixe ? { height: `calc(100vh + ${course}px)` } : undefined}>
      <div className={cn(fixe ? 'sticky top-0 flex h-screen flex-col justify-center overflow-hidden' : '')}>
        {titre ? <div className="mb-8">{titre}</div> : null}
        <motion.div ref={piste} data-effet-joue="" style={fixe ? { x } : undefined}
          className={cn('flex gap-6', fixe ? 'w-max' : 'snap-x snap-mandatory overflow-x-auto pb-4 [&>*]:snap-start')}>
          {elements.map((e, i) => <div key={i} className="w-[80vw] shrink-0 md:w-[42vw]">{e}</div>)}
        </motion.div>
      </div>
    </div>
  );
}

/* ── Le bandeau qui défile ────────────────────────────────────────────── */

/**
 * Une ligne de mots ou de logos qui passe sans fin, d'un bord à l'autre (`sens` : `gauche` ou `droite`), et ralentit au
 * survol. Pour une promesse, des lieux, des matières, en très grand ou en petit. `children` : la suite, écrite une fois
 * (vavi la répète, la copie cachée aux lecteurs d'écran).
 */
export function Bandeau({ children, sens = 'gauche', className, ...situe }: Situe & { readonly children: ReactNode; readonly sens?: 'gauche' | 'droite'; readonly className?: string }) {
  const m = useMouvement();
  const duree = m === 'vivant' ? 28 : 46;
  return (
    <div data-effet="bandeau" data-texte={situe['data-texte']} className={cn('group relative flex overflow-hidden', className)}>
      {[0, 1].map((k) => (
        <motion.div key={k} data-effet-joue="" aria-hidden={k === 1} className="flex shrink-0 items-center gap-12 pr-12"
          animate={m === 'immobile' ? undefined : { x: sens === 'gauche' ? ['0%', '-100%'] : ['-100%', '0%'] }}
          transition={{ duration: duree, ease: 'linear', repeat: Infinity }}>
          {children}
        </motion.div>
      ))}
    </div>
  );
}

/* ── La parallaxe ─────────────────────────────────────────────────────── */

/**
 * Ce qui glisse un peu moins vite (ou plus vite) que la page : une photo dans un cadre plus petit qu'elle, un ornement,
 * une carte posée sur une photo. `force` : de -1 (monte) à 1 (descend), 0,3 par défaut. Pour donner de la profondeur à
 * deux photos qui se chevauchent, jamais à un texte à lire.
 */
export function Parallaxe({ children, force = 0.3, className }: { readonly children: ReactNode; readonly force?: number; readonly className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const m = useMouvement();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], [`${-12 * force * ampleur(m)}%`, `${12 * force * ampleur(m)}%`]);
  return (
    <div ref={ref} data-effet="parallaxe" className={cn('relative', className)}>
      <motion.div data-effet-joue="" style={m === 'immobile' ? undefined : { y }} className="size-full">{children}</motion.div>
    </div>
  );
}

/* ── Le texte qui se révèle ───────────────────────────────────────────── */

/**
 * Une grande phrase dont les mots passent de l'atténué à la pleine encre à mesure qu'on la lit en défilant : une
 * déclaration, un manifeste, une citation, une fois par page. `children` : la phrase, en texte. `className` : sa taille
 * (`titre-section`, ou plus grand).
 */
export function TexteQuiSeRevele({ children, className, ...situe }: Situe & { readonly children: string; readonly className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const m = useMouvement();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 80%', 'end 45%'] });
  const mots = children.split(/(\s+)/);
  const n = mots.filter((x) => x.trim()).length;
  let k = -1;
  return (
    <p ref={ref} data-effet="texte-qui-se-revele" data-texte={situe['data-texte']} className={cn('titre-section max-w-[22ch] text-foreground', className)}>
      <span className="sr-only">{children}</span>
      <span aria-hidden="true">
        {mots.map((mot, i) => {
          if (!mot.trim()) return mot;
          k += 1;
          return m === 'immobile' ? <span key={i}>{mot}</span> : <Mot key={i} progres={scrollYProgress} de={k / n} a={(k + 1) / n}>{mot}</Mot>;
        })}
      </span>
    </p>
  );
}

function Mot({ children, progres, de, a }: { readonly children: string; readonly progres: MotionValue<number>; readonly de: number; readonly a: number }) {
  const opacite = useTransform(progres, [de, a], [0.18, 1]);
  return <motion.span data-effet-joue="" style={{ opacity: opacite }}>{children}</motion.span>;
}

/* ── Le chiffre qui défile ────────────────────────────────────────────── */

/**
 * Un chiffre que la personne a donné, qui compte jusqu'à sa valeur en entrant à l'écran (`valeur`, `suffixe` : « % »,
 * « ans », « km »). Jamais un chiffre inventé. Sans mouvement, la valeur est là d'emblée.
 */
export function ChiffreQuiDefile({ valeur, suffixe = '', className }: { readonly valeur: number; readonly suffixe?: string; readonly className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const vu = useInView(ref, { once: true });
  const m = useMouvement();
  const [vue, setVue] = useState(valeur);
  const depart = useRef(false);
  useEffect(() => { if (m !== 'immobile' && !depart.current) setVue(0); }, [m]);
  useEffect(() => {
    if (!vu || m === 'immobile' || depart.current) return;
    depart.current = true;
    const t0 = performance.now(), duree = m === 'vivant' ? 1400 : 900;
    let id = 0;
    const pas = (t: number) => { const p = Math.min(1, (t - t0) / duree); setVue(Math.round(valeur * (1 - (1 - p) ** 3))); if (p < 1) id = requestAnimationFrame(pas); };
    id = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(id);
  }, [vu, m, valeur]);
  return <span ref={ref} data-effet="chiffre-qui-defile" className={cn('tabular-nums', className)}><span aria-hidden="true">{vue.toLocaleString()}{suffixe}</span><span className="sr-only">{valeur.toLocaleString()}{suffixe}</span></span>;
}

/** Pour qui veut composer son propre effet au défilement : la progression d'un élément dans l'écran, de 0 à 1. */
export function useProgresDansLEcran(ref: RefObject<HTMLElement | null>, quand: (p: number) => void): void {
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  useMotionValueEvent(scrollYProgress, 'change', quand);
}
