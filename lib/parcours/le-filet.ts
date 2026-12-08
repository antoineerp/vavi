/**
 * LE FILET AVANT « PUBLIER » (Antoine, 08/12 : « l'argument majeur pour des développeurs ») : ce qui MARCHAIT sur la
 * version en ligne et ne marche plus sur l'aperçu. Deux passages de la recette comparés, celui de la version en ligne
 * (gardé par version, `lib/mcp/la-recette.ts`) et celui de l'aperçu : aucun modèle, aucun avis, des faits rejoués.
 * Rien ne bloque (« livrer et dire ») : la console le dit à côté du bouton, l'état du projet le rend à Claude. PUR.
 */
import type { ParcoursJoue, PassageDeLaRecette } from './le-cahier';

export interface Filet {
  /** La version en ligne, telle que vavi l'a vérifiée. */
  readonly enLigne: { readonly empreinte: string; readonly le: string };
  /** Les parcours qui passaient en ligne, et ceux d'entre eux qui passent encore sur l'aperçu. */
  readonly marchaient: number;
  readonly marchentEncore: number;
  /** Passaient en ligne, cassent sur l'aperçu : où et pourquoi. */
  readonly casses: readonly ParcoursJoue[];
  /** Passaient en ligne, ne sont plus joués sur l'aperçu (la page ou le parcours du cahier a été retiré). */
  readonly disparus: readonly string[];
  /** Passaient en ligne, pas rejoués cette fois (le navigateur du serveur, pas l'app) : ni cassés, ni prouvés. */
  readonly nonRejoues: readonly string[];
  /** Les gestes (créer, payer, envoyer…) qu'un parcours réussi faisait en ligne et qu'aucun ne fait plus. */
  readonly gestesPerdus: readonly string[];
}

const cle = (x: Pick<ParcoursJoue, 'nom' | 'role'>): string => `${x.role ?? ''}\u0000${x.nom}`;
const lesGestes = (p: PassageDeLaRecette): Set<string> => new Set(p.parcours.filter((x) => x.ok).flatMap((x) => x.gestes ?? []));

/** `null` : rien à comparer (l'un des deux passages n'a pas été joué, ou c'est la même version). */
export function leFilet(enLigne: PassageDeLaRecette | null, apercu: PassageDeLaRecette | null): Filet | null {
  if (!enLigne || !apercu || enLigne.etat !== 'joue' || apercu.etat !== 'joue' || enLigne.empreinte === apercu.empreinte) return null;
  const maintenant = new Map(apercu.parcours.map((x) => [cle(x), x]));
  const avant = enLigne.parcours.filter((x) => x.ok);
  const casses: ParcoursJoue[] = [];
  const disparus: string[] = [];
  const nonRejoues: string[] = [];
  let encore = 0;
  for (const x of avant) {
    const y = maintenant.get(cle(x));
    if (!y) disparus.push(x.nom);
    else if (y.injoue) nonRejoues.push(x.nom);
    else if (y.ok) encore++;
    else casses.push(y);
  }
  const faits = lesGestes(apercu);
  return { enLigne: { empreinte: enLigne.empreinte, le: enLigne.le }, marchaient: avant.length, marchentEncore: encore, casses, disparus, nonRejoues,
    gestesPerdus: [...lesGestes(enLigne)].filter((g) => !faits.has(g)).sort() };
}

/** Le filet tient : tout ce qui passait en ligne passe encore, et chaque geste prouvé l'est toujours. */
export const leFiletTient = (f: Filet): boolean => f.casses.length === 0 && f.disparus.length === 0 && f.gestesPerdus.length === 0 && f.nonRejoues.length === 0;
