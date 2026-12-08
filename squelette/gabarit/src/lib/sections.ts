/**
 * LES VARIANTES DE SECTIONS (Antoine, 08/12 : « photo à gauche ou à droite, colonnes, espacements, sans bouger chaque pixel
 * à la main ») : une section porte un nom ; ce que la personne règle pour elle dans la console (`src/sections.json`, posé par
 * la plateforme, jamais par Claude) prend la place de ce que la page écrit. La page reste la seule à composer : elle dit
 * quels réglages la section accepte et leur valeur par défaut ; le fichier ne garde que l'écart choisi.
 *
 * Au téléphone, rien ne bouge : le texte au-dessus du visuel, une ou deux colonnes ; les réglages valent à partir de la
 * tablette. Ce qu'ils remplacent : demander à Claude de réécrire la page pour passer une photo de l'autre côté.
 */
import reglees from '../sections.json';

export type Visuel = 'gauche' | 'droite';
export type Colonnes = 2 | 3 | 4;
export type Espacement = 'serre' | 'normal' | 'ample';
export interface ReglageDeSection { readonly visuel?: Visuel; readonly colonnes?: Colonnes; readonly espacement?: Espacement }
type Axe = keyof ReglageDeSection;

const PERMIS: { readonly [A in Axe]: readonly NonNullable<ReglageDeSection[A]>[] } = {
  visuel: ['gauche', 'droite'], colonnes: [2, 3, 4], espacement: ['serre', 'normal', 'ample'],
};

/** La classe de l'espacement vertical d'une section (la grammaire de la direction, `la-peau.ts`). */
export const ESPACEMENT: { readonly [E in Espacement]: string } = { serre: 'section-serree', normal: 'section', ample: 'section-ample' };
/** Les colonnes d'une grille à partir de la tablette ; au téléphone, la grille garde les siennes. */
export const COLONNES: { readonly [C in Colonnes]: string } = { 2: 'md:grid-cols-2', 3: 'md:grid-cols-3', 4: 'md:grid-cols-3 lg:grid-cols-4' };
/** Les mêmes colonnes pour une mosaïque de hauteurs libres (`columns`). */
export const COLONNES_DE_MOSAIQUE: { readonly [C in Colonnes]: string } = { 2: 'md:columns-2', 3: 'md:columns-3', 4: 'md:columns-3 lg:columns-4' };

/** Le nom d'une section, tel que la console le garde : minuscules, sans accent, des tirets. PUR. */
export function nomDeSection(brut: string): string {
  return brut.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
}

const LES_REGLEES = reglees as unknown as Readonly<Record<string, ReglageDeSection | undefined>>;

/**
 * Les réglages d'une section : ceux que la personne a choisis, sinon `defauts` (ce que la page a voulu). Seuls les axes
 * de `defauts` se règlent. `attributs` se pose sur l'élément de la section : l'aperçu de la console la désigne par eux.
 * Sans nom, la section ne se règle pas. Une valeur hors de la liste est ignorée. PUR.
 *
 *   const s = laSection('equipe', { colonnes: 3, espacement: 'normal' });
 *   <section {...s.attributs} className={ESPACEMENT[s.espacement]}><div className={cn('grid gap-6', COLONNES[s.colonnes])}>…
 */
export function laSection<D extends ReglageDeSection>(nom: string | undefined, defauts: D, choix = LES_REGLEES): { readonly [A in keyof D & Axe]-?: NonNullable<ReglageDeSection[A]> } & { readonly attributs: Readonly<Record<string, string>> } {
  const cle = nom ? nomDeSection(nom) : '';
  const choisi = cle ? choix[cle] : undefined;
  const valeurs: Record<string, unknown> = {};
  for (const axe of Object.keys(defauts) as Axe[]) {
    const v = choisi?.[axe];
    valeurs[axe] = v !== undefined && (PERMIS[axe] as readonly unknown[]).includes(v) ? v : defauts[axe];
  }
  const attributs = cle ? { 'data-section': cle, 'data-reglages': JSON.stringify({ defauts, valeurs }) } : {};
  return { ...valeurs, attributs } as never;
}
