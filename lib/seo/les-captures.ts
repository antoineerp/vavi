/**
 * LES CAPTURES D'UN BUILD VERT — Claude voit ce qu'il a fait (Antoine, 25/11 : « comme Lovable », deuxième des trois).
 *
 * Après un build vert, la page d'accueil du dist (et les pages que Claude demande) est ouverte dans le navigateur du serveur, sur un écran d'ordinateur
 * puis de téléphone, et photographiée (JPEG). Les images reviennent à Claude dans la réponse de l'outil : il juge lui-même
 * ce qui se voit (une section vide, un texte illisible, un menu qui déborde) et corrige au tour. Rien n'est jugé ni
 * refusé ici : c'est une vue, et une mesure de ce que l'accueil affiche (`MesureDeLAccueil`).
 *
 * Même garde que le pré-rendu : le bac à sable de Chromium, le site servi en mémoire, la base de l'app ; et, pour que
 * la page soit vue comme la personne la verra, les IMAGES seules des hôtes de photos permis (la banque, la console).
 */
import type { EnvDeLApp } from '@/lib/publication/servir';
import { BASE_DU_PRE_RENDU, requetePermise, servir } from './le-pre-rendu';
import { RELEVER_LA_PAGE, type ReleveDeLaPage } from './le-releve-de-la-page';
import { regarderLeMouvement, type MouvementDeLaPage } from './le-mouvement';

export const ECRANS = { bureau: { width: 1280, height: 800 }, telephone: { width: 390, height: 844 } } as const;
export type Ecran = keyof typeof ECRANS;

/**
 * LA PAGE ENTIÈRE (28/11, Antoine : « pas encore au niveau d'un site fait sur Figma »). Ce qu'elle remplace : le seul premier
 * écran de l'accueil (1280×800), qui laissait Claude aveugle sur le rythme, les sections, les photos du bas de la page et le
 * pied. La page est photographiée de haut en bas, en tranches : au plus `tranches`, chacune de `hauteur` pixels CSS ;
 * l'ordinateur à l'échelle 0,75 (une tranche de 960×1200), pour que Claude la lise sans qu'elle coûte une page de texte.
 */
export const TRANCHES: Readonly<Record<Ecran, { readonly hauteur: number; readonly tranches: number; readonly echelle: number }>> = {
  bureau: { hauteur: 1600, tranches: 4, echelle: 0.75 },
  telephone: { hauteur: 1400, tranches: 3, echelle: 1 },
};
/** Les pages qu'un build peut photographier en plus de l'accueil, au plus. */
export const PAGES_AU_PLUS = 3;

/** Les tranches d'une page de `hauteur` pixels sur `ecran` : leur haut et leur hauteur, et ce qui reste sous la dernière. PURE. */
export function lesTranches(ecran: Ecran, hauteur: number): { readonly tranches: readonly { readonly y: number; readonly h: number }[]; readonly reste: number } {
  const t = TRANCHES[ecran];
  const tranches: { y: number; h: number }[] = [];
  for (let y = 0; y < hauteur && tranches.length < t.tranches; y += t.hauteur) tranches.push({ y, h: Math.min(t.hauteur, hauteur - y) });
  const bas = tranches.length ? tranches[tranches.length - 1]!.y + tranches[tranches.length - 1]!.h : 0;
  return { tranches, reste: Math.max(0, hauteur - bas) };
}

/** Exécuté DANS la page : la parcourt jusqu'en bas pour que les photos paresseuses se chargent, attend qu'elles soient
 * là (au plus 4 s), revient en haut, et rend la hauteur de la page. */
const PARCOURIR_LA_PAGE = `(async () => {
  const pas = Math.max(400, window.innerHeight * 0.8);
  for (let y = 0; y < document.documentElement.scrollHeight; y += pas) { window.scrollTo(0, y); await new Promise((o) => setTimeout(o, 60)); }
  const fin = Date.now() + 4000;
  while (Date.now() < fin && [...document.images].some((i) => !i.complete)) await new Promise((o) => setTimeout(o, 100));
  window.scrollTo(0, 0);
  await new Promise((o) => setTimeout(o, 120));
  return document.documentElement.scrollHeight;
})()`;

interface RequeteVue { request(): { url(): string; resourceType(): string }; continue(): Promise<void>; abort(code?: string): Promise<void> }
interface PageAPhotographier {
  route(motif: string, h: (r: RequeteVue) => unknown): Promise<unknown>;
  goto(url: string, o: { waitUntil: 'networkidle'; timeout: number }): Promise<unknown>;
  waitForFunction(f: () => boolean, a: null, o: { timeout: number }): Promise<unknown>;
  screenshot(o: { type: 'jpeg'; quality: number; fullPage?: boolean; clip?: { x: number; y: number; width: number; height: number } }): Promise<Buffer>;
  evaluate(expression: string): Promise<unknown>;
  close(): Promise<void>;
}
export interface NavigateurAPhotographier {
  newPage(o: { viewport: { width: number; height: number }; deviceScaleFactor?: number; locale: string; reducedMotion: 'reduce' | 'no-preference' }): Promise<PageAPhotographier>;
  close(): Promise<void>;
}

export interface Capture {
  readonly ecran: Ecran;
  /** L'adresse de la page photographiée (`/` : l'accueil). */
  readonly page: string;
  /** La tranche, de 1 à `de`, du haut vers le bas ; `coupee` : la page continue sous la dernière, de tant de pixels. */
  readonly partie: number;
  readonly de: number;
  readonly coupee?: number;
  readonly jpeg: Buffer;
}

/** Ce que l'accueil affiche, compté dans la page rendue sur l'écran d'ordinateur (choix d'Antoine du 26/11 : la mesure de
 * l'accueil). Des faits, pas un avis : `lib/design/le-guide` les compare au guide. */
export interface MesureDeLAccueil {
  /** Les sections de premier niveau (`<section>` hors d'une autre ; sans aucune, les enfants de `<main>`). */
  readonly sections: number;
  /** Les images affichées en grand (au moins 120 px de large), chargées ou en attente. */
  readonly photos: number;
  /** Les images dont le chargement a échoué. */
  readonly photosCassees: number;
  readonly titres: number;
}

/** Exécuté DANS la page, envoyé en texte : une fonction compilée porterait des aides du compilateur (`__name`) que la
 * page n'a pas (essai sur un vrai Chromium, 26/11). */
const MESURER_DANS_LA_PAGE = `(() => {
  const dehors = (e) => !e.closest('header, footer, nav');
  const toutes = [...document.querySelectorAll('section')].filter((e) => dehors(e) && !(e.parentElement && e.parentElement.closest('section')));
  const main = document.querySelector('main');
  const sections = toutes.length || (main ? [...main.children].filter(dehors).length : 0);
  const images = [...document.querySelectorAll('img')];
  return {
    sections,
    photos: images.filter((i) => i.getBoundingClientRect().width >= 120).length,
    photosCassees: images.filter((i) => i.complete && i.naturalWidth === 0 && Boolean(i.getAttribute('src'))).length,
    titres: document.querySelectorAll('h1').length,
  };
})()`;

/** Une requête que la page photographiée peut faire : celles du pré-rendu, plus une image d'un hôte de photos. PURE. */
export const requeteDeLaCapture = (url: string, sorte: string, site: string, hotes: readonly string[], hotesDesImages: readonly string[]): boolean =>
  requetePermise(url, site, hotes) || (sorte === 'image' && requetePermise(url, site, hotesDesImages));

export async function capturer(navigateur: NavigateurAPhotographier, dist: ReadonlyMap<string, Buffer>, o: {
  readonly env: Omit<EnvDeLApp, 'base'>; readonly langue: string; readonly hotesDesImages: readonly string[];
  /** Les pages à photographier après l'accueil (`/contact`…), au plus `PAGES_AU_PLUS`. */
  readonly pages?: readonly string[];
}): Promise<{ readonly captures: readonly Capture[]; readonly manquees: readonly string[]; readonly mesure?: MesureDeLAccueil; readonly releve?: ReleveDeLaPage;
  /** Le mouvement de chaque page, vu en défilant sur ordinateur (`le-mouvement.ts`, 08/12), et ses images en plein mouvement. */
  readonly mouvement?: readonly MouvementDeLaPage[]; readonly imagesDuMouvement?: readonly { readonly page: string; readonly effet: string; readonly jpeg: Buffer }[] }> {
  const { adresse: site, serveur } = await servir(dist, o.env);
  const captures: Capture[] = [];
  const manquees: string[] = [];
  let mesure: MesureDeLAccueil | undefined;
  let releve: ReleveDeLaPage | undefined;
  const mouvement: MouvementDeLaPage[] = [];
  const imagesDuMouvement: { page: string; effet: string; jpeg: Buffer }[] = [];
  const pages = [...new Set(['/', ...(o.pages ?? []).map((x) => `/${x.replace(/^\/+/, '')}`)])].slice(0, PAGES_AU_PLUS + 1);
  try {
    for (const adresse of pages) {
      for (const ecran of Object.keys(ECRANS) as Ecran[]) {
        const page = await navigateur.newPage({ viewport: ECRANS[ecran], deviceScaleFactor: TRANCHES[ecran].echelle, locale: o.langue, reducedMotion: 'reduce' });
        try {
          await page.route('**/*', (r) => (requeteDeLaCapture(r.request().url(), r.request().resourceType(), site, [o.env.supabaseUrl], o.hotesDesImages)
            ? r.continue() : r.abort('blockedbyclient')));
          await page.goto(`${site}${BASE_DU_PRE_RENDU}${adresse.replace(/^\/+/, '')}`, { waitUntil: 'networkidle', timeout: 15_000 });
          await page.waitForFunction(() => !document.querySelector('[data-etat="patience"]'), null, { timeout: 4_000 }).catch(() => undefined);
          const hauteur = await page.evaluate(PARCOURIR_LA_PAGE).then((h) => (typeof h === 'number' && h > 0 ? h : ECRANS[ecran].height), () => ECRANS[ecran].height);
          const { tranches, reste } = lesTranches(ecran, hauteur);
          for (const [i, t] of tranches.entries()) {
            const jpeg = await page.screenshot({ type: 'jpeg', quality: 60, fullPage: true, clip: { x: 0, y: t.y, width: ECRANS[ecran].width, height: t.h } });
            captures.push({ ecran, page: adresse, partie: i + 1, de: tranches.length, ...(reste && i === tranches.length - 1 ? { coupee: reste } : {}), jpeg });
          }
          if (ecran === 'bureau' && adresse === '/') {
            mesure = await page.evaluate(MESURER_DANS_LA_PAGE).then((m) => m as MesureDeLAccueil, () => undefined);
            // Les formes qui trahissent un site généré (26/11), sur l'écran où elles se voient : une rangée s'empile au téléphone.
            releve = await page.evaluate(RELEVER_LA_PAGE).then((r) => r as ReleveDeLaPage, () => undefined);
          }
        } catch (e) {
          manquees.push(`${adresse} ${ecran}: ${String((e as Error)?.message ?? e).split('\n')[0]!.slice(0, 160)}`);
        } finally {
          await page.close().catch(() => undefined);
        }
      }
      // LE MOUVEMENT (08/12) : la page comme un visiteur la voit, mouvement permis, parcourue de haut en bas.
      const page = await navigateur.newPage({ viewport: ECRANS.bureau, deviceScaleFactor: 0.6, locale: o.langue, reducedMotion: 'no-preference' });
      try {
        await page.route('**/*', (r) => (requeteDeLaCapture(r.request().url(), r.request().resourceType(), site, [o.env.supabaseUrl], o.hotesDesImages)
          ? r.continue() : r.abort('blockedbyclient')));
        await page.goto(`${site}${BASE_DU_PRE_RENDU}${adresse.replace(/^\/+/, '')}`, { waitUntil: 'networkidle', timeout: 15_000 });
        await page.waitForFunction(() => !document.querySelector('[data-etat="patience"]'), null, { timeout: 4_000 }).catch(() => undefined);
        await page.evaluate(PARCOURIR_LA_PAGE).catch(() => undefined);
        const vu = await regarderLeMouvement(page, adresse);
        if (vu.mouvement.effets.length || vu.mouvement.apparait) mouvement.push(vu.mouvement);
        for (const x of vu.images) if (imagesDuMouvement.length < 6) imagesDuMouvement.push({ page: adresse, ...x });
      } catch (e) {
        manquees.push(`${adresse} motion: ${String((e as Error)?.message ?? e).split('\n')[0]!.slice(0, 160)}`);
      } finally {
        await page.close().catch(() => undefined);
      }
    }
  } finally {
    await navigateur.close().catch(() => undefined);
    serveur.close();
  }
  return { captures, manquees, ...(mesure ? { mesure } : {}), ...(releve ? { releve } : {}), ...(mouvement.length ? { mouvement } : {}), ...(imagesDuMouvement.length ? { imagesDuMouvement } : {}) };
}
