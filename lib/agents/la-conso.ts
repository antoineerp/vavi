/**
 * CE QUE LES AGENTS D'UNE APP CONSOMMENT, ET CE QUE LE PROPRIÉTAIRE EN RÈGLE (Antoine, 29/11 : « piloter les agents de son
 * site, suivre sa consommation réelle de tokens et mettre un plafond »). Chaque appel à l'IA rend ses jetons (entrée,
 * sortie, la réponse d'Anthropic) ; la course les garde avec le modèle (`le-sql-des-agents.ts`). Le propriétaire met un agent
 * en pause et un plafond de jetons par mois pour toute l'app : une course d'un agent en pause ne tourne pas (sauf un essai,
 * ou « Lancer maintenant » de la console), un appel à l'IA au-delà du plafond est refusé à l'agent, dit.
 * Ce qu'il remplace : seul un nombre d'appels par jour et par agent (`ia_par_jour`) bornait la clé du propriétaire, sans
 * rien dire de ce qu'elle coûtait.
 */
export type Issue<T> = { readonly lu: true; readonly valeur: T } | { readonly lu: false; readonly pourquoi: string };

export interface Jetons { readonly entree: number; readonly sortie: number }
export interface LigneDeConso { readonly agent: string; readonly modele: string; readonly courses: number; readonly entree: number; readonly sortie: number }
export interface Conso {
  readonly depuis: string | null; readonly lignes: readonly LigneDeConso[]; readonly jetons: number;
  readonly plafond: number | null; readonly enPause: readonly string[];
}

/** L'agent réglé pour toute l'app (le plafond). */
export const TOUTE_L_APP = '*';
/** Le plus haut plafond qu'on écrit (un milliard de jetons par mois). */
export const PLAFOND_AU_PLUS = 1_000_000_000;

/**
 * Le prix public d'Anthropic, en dollars par million de jetons (entrée, sortie), au 29/11/2026. Une ESTIMATION : la clé est
 * celle du propriétaire, sa facture est chez Anthropic (cache, lots et remises n'y sont pas comptés). Un modèle absent de la
 * liste n'a pas de prix : il est dit « — », jamais 0.
 */
export const PRIX_PAR_MILLION: Readonly<Record<string, Jetons>> = {
  'claude-fable-5-2': { entree: 10, sortie: 50 },
  'claude-opus-5-5': { entree: 4, sortie: 20 },
  'claude-sonnet-5-5': { entree: 2, sortie: 10 },
  'claude-haiku-5-5': { entree: 0.1, sortie: 0.5 },
};

const entier = (x: unknown): number => (Number.isFinite(Number(x)) && Number(x) > 0 ? Math.floor(Number(x)) : 0);

/** PUR — les jetons d'une réponse d'Anthropic (`usage`) ; absents : 0. */
export const lesJetonsDe = (usage: unknown): Jetons => {
  const u = (usage && typeof usage === 'object' ? usage : {}) as Record<string, unknown>;
  // Les jetons lus du cache et écrits au cache se paient aussi en entrée : ils en font partie.
  return { entree: entier(u.input_tokens) + entier(u.cache_read_input_tokens) + entier(u.cache_creation_input_tokens), sortie: entier(u.output_tokens) };
};

/** PUR — le coût estimé en dollars ; `null` si le modèle n'a pas de prix connu. */
export function leCoutEstime(j: Jetons, modele: string): number | null {
  const p = PRIX_PAR_MILLION[modele];
  return p ? (j.entree * p.entree + j.sortie * p.sortie) / 1_000_000 : null;
}

/** PUR — la conso que rend `vavi_conso_des_agents` ; une forme fausse est un refus, jamais un mois vide. */
export function lireLaConso(x: unknown): Issue<Conso> {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return { lu: false, pourquoi: 'the consumption could not be read' };
  const o = x as Record<string, unknown>;
  if (!Array.isArray(o.lignes)) return { lu: false, pourquoi: 'the consumption could not be read' };
  const lignes = (o.lignes as unknown[]).flatMap((l) => {
    if (!l || typeof l !== 'object') return [];
    const r = l as Record<string, unknown>;
    return typeof r.agent === 'string' ? [{ agent: r.agent, modele: typeof r.modele === 'string' ? r.modele : '', courses: entier(r.courses), entree: entier(r.entree), sortie: entier(r.sortie) }] : [];
  });
  const plafond = o.plafond === null || o.plafond === undefined || !Number.isFinite(Number(o.plafond)) ? null : Math.max(0, Math.floor(Number(o.plafond)));
  const enPause = Array.isArray(o.en_pause) ? (o.en_pause as unknown[]).filter((a): a is string => typeof a === 'string') : [];
  return { lu: true, valeur: { depuis: typeof o.depuis === 'string' ? o.depuis : null, lignes, jetons: entier(o.jetons), plafond, enPause } };
}

/** PUR — la conso d'un agent ce mois (toutes ses lignes, tous modèles), et son coût estimé (`null` si un modèle est sans prix). */
export function laConsoDUnAgent(c: Conso, agent: string): { readonly courses: number; readonly jetons: Jetons; readonly cout: number | null } {
  const ls = c.lignes.filter((l) => l.agent === agent);
  const jetons = { entree: ls.reduce((s, l) => s + l.entree, 0), sortie: ls.reduce((s, l) => s + l.sortie, 0) };
  const couts = ls.filter((l) => l.entree + l.sortie > 0).map((l) => leCoutEstime(l, l.modele));
  return { courses: ls.reduce((s, l) => s + l.courses, 0), jetons, cout: couts.some((x) => x === null) ? null : couts.reduce<number>((s, x) => s + (x ?? 0), 0) };
}

/** PUR — le coût estimé du mois pour toute l'app ; `null` si un modèle est sans prix. */
export function leCoutDuMois(c: Conso): number | null {
  const couts = c.lignes.filter((l) => l.entree + l.sortie > 0).map((l) => leCoutEstime(l, l.modele));
  return couts.some((x) => x === null) ? null : couts.reduce<number>((s, x) => s + (x ?? 0), 0);
}

/** Ce qui se lance malgré une pause : un essai (`try_agent`), « Lancer maintenant » de la console. PUR. */
export const passeLaPause = (d: Readonly<Record<string, unknown>>): boolean => d.type === 'essai' || d.essai === true || d.console === true;

/** PUR — ce qui empêche une course de tourner, en mots pour le journal de la console ; `null` : elle tourne. */
export function ceQuiArreteLaCourse(c: Conso, agent: string, declencheur: Readonly<Record<string, unknown>>): string | null {
  if (c.enPause.includes(agent) && !passeLaPause(declencheur)) return 'the owner paused this agent in the vavi console (Agents)';
  return null;
}

/** PUR — un appel à l'IA de plus est-il permis ? `null` : oui ; sinon ce que l'agent lit. `pendant` : les jetons déjà pris par la course en cours. */
export function lePlafondDuMois(c: Conso, pendant: Jetons): string | null {
  if (c.plafond === null) return null;
  return c.jetons + pendant.entree + pendant.sortie >= c.plafond
    ? `the monthly AI token cap of this app is reached (${c.plafond.toLocaleString('en-US')} tokens, set by the owner in the vavi console, Agents): it runs again next month or when the owner raises it`
    : null;
}

/** PUR — le plafond écrit par la personne (« 2 000 000 », « 2M », « 500k », vide : aucun) ; une forme fausse est un refus. */
export function lirePlafond(texte: string): Issue<number | null> {
  const t = texte.trim().toLowerCase().replace(/[\s\u00a0\u202f_]/g, '');
  if (t === '') return { lu: true, valeur: null };
  const avec = /^(\d+(?:[.,]\d+)?)([km])$/.exec(t);
  const sans = /^\d{1,3}(?:([.,'])\d{3}(?:\1\d{3})*)?$|^\d+$/.test(t) ? t.replace(/[.,']/g, '') : null;
  if (!avec && sans === null) return { lu: false, pourquoi: 'écrivez un nombre de jetons, par exemple 2000000, 2M ou 500k' };
  const n = avec ? Math.round(Number(avec[1]!.replace(',', '.')) * (avec[2] === 'm' ? 1_000_000 : 1_000)) : Number(sans);
  if (!Number.isSafeInteger(n) || n > PLAFOND_AU_PLUS) return { lu: false, pourquoi: 'un milliard de jetons par mois au plus' };
  return { lu: true, valeur: n };
}
