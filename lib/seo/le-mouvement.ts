/**
 * LE MOUVEMENT D'UNE PAGE, VU EN DÉFILANT (Antoine, 08/12 : « il manque des animations […] tout le travail d'une vraie
 * agence design » ; choix : des effets de studio, et une capture en défilement pour que Claude voie ses animations).
 *
 * CE QU'IL REMPLACE : des captures en mouvement réduit seulement, où une animation absente ou cassée ne se voyait pas
 * (des sections « apparait » restées vides sur ordinateur, comparaison du 08/12). Ici la page est ouverte comme un
 * visiteur la voit, mouvement permis, et parcourue de haut en bas : chaque effet de studio (`data-effet`, `briques/
 * effets.tsx`) doit changer en défilant, sinon il ne joue pas ; chaque bloc `apparait` doit être visible une fois au
 * milieu de l'écran, sinon il reste vide. Quelques images prises en plein mouvement reviennent à Claude. Des faits, jamais
 * un refus.
 */

/** Ce que la page dit d'elle avant de défiler : ses effets, sa hauteur. Exécuté DANS la page, envoyé en texte. */
export const LISTER_LES_EFFETS = `(() => {
  const effets = [...document.querySelectorAll('[data-effet]')].map((e) => { const r = e.getBoundingClientRect(); return { nom: e.getAttribute('data-effet'), haut: r.top + window.scrollY, hauteur: r.height }; });
  return { effets, hauteur: document.documentElement.scrollHeight, ecran: window.innerHeight, apparait: document.querySelectorAll('.apparait').length };
})()`;

/** L'état visible de chaque effet, dans l'ordre : ce qui bouge (transformation, opacité, découpe, filtre, tracé). */
export const SIGNATURES = `(() => [...document.querySelectorAll('[data-effet]')].map((e) => [e, ...e.querySelectorAll('[data-effet-joue]')].slice(0, 40).map((x) => {
  const s = getComputedStyle(x);
  return [s.transform, s.opacity, s.clipPath, s.filter, s.strokeDashoffset, s.strokeDasharray, x.getAttribute('stroke-dasharray') || '', x.getAttribute('stroke-dashoffset') || '', x.getAttribute('style') || '', x.textContent && x.matches('[data-effet="chiffre-qui-defile"]') ? x.textContent : ''].join('|');
}).join(';')))()`;

/** Chaque bloc `apparait`, amené au milieu de l'écran : visible, ou resté vide (son début de texte). */
export const LES_BLOCS_QUI_APPARAISSENT = `(async () => {
  const vides = [];
  for (const e of [...document.querySelectorAll('.apparait')].slice(0, 30)) {
    const r = e.getBoundingClientRect();
    window.scrollTo(0, Math.max(0, r.top + window.scrollY - (window.innerHeight - Math.min(r.height, window.innerHeight)) / 2));
    await new Promise((o) => setTimeout(o, 160));
    if (Number(getComputedStyle(e).opacity) < 0.6) vides.push((e.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 60) || e.tagName.toLowerCase());
  }
  window.scrollTo(0, 0);
  return vides;
})()`;

export interface EffetVu { readonly nom: string; readonly joue: boolean }
export interface MouvementDeLaPage {
  readonly page: string;
  readonly effets: readonly EffetVu[];
  /** Les blocs `apparait` comptés, et ceux restés invisibles au milieu de l'écran. */
  readonly apparait: number;
  readonly restesVides: readonly string[];
}

/** Les positions où défiler pour voir chaque effet jouer : au plus `max`, réparties sur la page. PURE. */
export function lesPas(hauteur: number, ecran: number, max = 24): number[] {
  const course = Math.max(0, hauteur - ecran);
  const pas = Math.max(ecran * 0.3, course / max);
  const ys: number[] = [];
  for (let y = 0; y <= course && ys.length < max; y += pas) ys.push(Math.round(y));
  if (ys.at(-1) !== course) ys.push(course);
  return ys;
}

/** Un effet joue quand son état visible a changé au moins une fois pendant le défilement. PURE. */
export function lesEffetsVus(noms: readonly string[], releves: readonly (readonly string[])[]): EffetVu[] {
  return noms.map((nom, i) => ({ nom, joue: new Set(releves.map((r) => r[i])).size > 1 }));
}

/** La position où l'on voit l'effet en plein mouvement : son milieu au milieu de l'écran. PURE. */
export const auMilieu = (e: { readonly haut: number; readonly hauteur: number }, ecran: number, hauteur: number): number =>
  Math.round(Math.min(Math.max(0, hauteur - ecran), Math.max(0, e.haut + Math.min(e.hauteur, ecran * 3) / 2 - ecran / 2)));

interface PageQuiDefile {
  evaluate(expression: string): Promise<unknown>;
  screenshot(o: { type: 'jpeg'; quality: number }): Promise<Buffer>;
}

/** Les images prises en plein mouvement, au plus. */
export const IMAGES_DU_MOUVEMENT = 4;

/** Parcourt la page ouverte (mouvement permis) : ses effets, ses blocs qui apparaissent, et des images en mouvement. */
export async function regarderLeMouvement(page: PageQuiDefile, adresse: string): Promise<{ readonly mouvement: MouvementDeLaPage; readonly images: readonly { readonly effet: string; readonly jpeg: Buffer }[] }> {
  const pause = (ms: number) => new Promise((o) => setTimeout(o, ms));
  const lu = await page.evaluate(LISTER_LES_EFFETS) as Partial<{ effets: { nom: string; haut: number; hauteur: number }[]; hauteur: number; ecran: number; apparait: number }> | null;
  const l = { effets: Array.isArray(lu?.effets) ? lu.effets : [], hauteur: Number(lu?.hauteur) || 0, ecran: Number(lu?.ecran) || 800, apparait: Number(lu?.apparait) || 0 };
  const releves: string[][] = [];
  if (l.effets.length) {
    for (const y of lesPas(l.hauteur, l.ecran)) {
      await page.evaluate(`window.scrollTo(0, ${y})`);
      await pause(80);
      releves.push(await page.evaluate(SIGNATURES) as string[]);
    }
  }
  const images: { effet: string; jpeg: Buffer }[] = [];
  for (const e of l.effets.slice(0, IMAGES_DU_MOUVEMENT)) {
    await page.evaluate(`window.scrollTo(0, ${auMilieu(e, l.ecran, l.hauteur)})`);
    await pause(500);
    images.push({ effet: e.nom, jpeg: await page.screenshot({ type: 'jpeg', quality: 55 }) });
  }
  const restesVides = l.apparait ? await page.evaluate(LES_BLOCS_QUI_APPARAISSENT) as string[] : [];
  return { mouvement: { page: adresse, effets: lesEffetsVus(l.effets.map((e) => e.nom), releves), apparait: l.apparait, restesVides }, images };
}
