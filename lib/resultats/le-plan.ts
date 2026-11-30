/**
 * LE PLAN MARKETING ET COMMERCIAL D'UNE APP — `src/plan.json`, écrit par Claude après l'entretien avec le propriétaire
 * (`console.how_to.marketing_plan`), lu par l'écran « Plan » de la console, qui le confronte aux résultats réels du mois
 * (`les-resultats.ts`) et aux courses de ses agents (Antoine, 29/11 : « un vrai directeur marketing ou commercial, capable
 * de mettre en place un plan marketing et un plan d'action commercial avec des agents qui le réalisent et suivent les
 * retombées »).
 *
 * vavi ne réécrit jamais le plan (zéro écrivain) : une entrée qui ne se lit pas est laissée de côté et DITE, dans la
 * console et à Claude, pour qu'il la corrige. Les objectifs sont ceux que le propriétaire a donnés ; vavi ne les invente
 * pas et ne promet aucun résultat. PUR.
 */
export const CHEMIN_DU_PLAN = 'src/plan.json';

export const MESURES = ['visites', 'messages', 'ventes', 'chiffre_affaires', 'envoyes'] as const;
export type Mesure = (typeof MESURES)[number];

export interface Objectif { readonly mesure: Mesure; readonly par_mois: number }
export interface Cible { readonly nom: string; readonly pourquoi: string | null }
export interface Action {
  readonly titre: string; readonly canal: string | null;
  /** `moi` : le propriétaire ; `agent:<nom>` : un agent d'app.json qui la fait. */
  readonly qui: { readonly agent: string } | 'moi';
  readonly quand: string | null;
  /** Le nom de campagne de ses liens (`utm_campaign`) : ses visites se comptent. */
  readonly campagne: string | null;
}
export interface Plan {
  readonly offre: string | null; readonly cibles: readonly Cible[]; readonly objectifs: readonly Objectif[];
  readonly canaux: readonly string[]; readonly actions: readonly Action[]; readonly budget_par_mois: number | null;
}

const objet = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const texte = (x: unknown, max = 300): string | null => (typeof x === 'string' && x.trim() ? x.trim().slice(0, max) : null);
const AGENT = /^agent:([a-z][a-z0-9_]{0,62})$/;
const CAMPAGNE = /^[a-z0-9][a-z0-9_-]{0,59}$/;

/** Le plan lu ; `ecarts` : ce qui ne se lit pas, dit en clair. `null` : aucun plan (le fichier manque). PUR. */
export function lireLePlan(brut: string | null | undefined, agents: readonly string[]): { readonly plan: Plan; readonly ecarts: readonly string[] } | null {
  if (brut === null || brut === undefined) return null;
  const ecarts: string[] = [];
  let j: unknown;
  try { j = JSON.parse(brut); } catch { return { plan: { offre: null, cibles: [], objectifs: [], canaux: [], actions: [], budget_par_mois: null }, ecarts: [`${CHEMIN_DU_PLAN} is not valid JSON`] }; }
  if (!objet(j)) return { plan: { offre: null, cibles: [], objectifs: [], canaux: [], actions: [], budget_par_mois: null }, ecarts: [`${CHEMIN_DU_PLAN} is a JSON object`] };
  const liste = (cle: string): unknown[] => {
    const v = j[cle];
    if (v === undefined) return [];
    if (!Array.isArray(v)) { ecarts.push(`\`${cle}\` is a list`); return []; }
    return v.slice(0, 50);
  };
  const cibles = liste('cibles').flatMap((c, i): Cible[] => {
    const nom = objet(c) ? texte(c.nom, 120) : texte(c, 120);
    if (!nom) { ecarts.push(`cibles[${i}] has no \`nom\``); return []; }
    return [{ nom, pourquoi: objet(c) ? texte(c.pourquoi) : null }];
  });
  const objectifs = liste('objectifs').flatMap((o, i): Objectif[] => {
    if (!objet(o) || !(MESURES as readonly unknown[]).includes(o.mesure) || typeof o.par_mois !== 'number' || !(o.par_mois > 0) || o.par_mois > 1e9) {
      ecarts.push(`objectifs[${i}] is { mesure: ${MESURES.join(' | ')}, par_mois: a positive number } (chiffre_affaires in the shop's currency)`);
      return [];
    }
    return [{ mesure: o.mesure as Mesure, par_mois: o.par_mois }];
  });
  const canaux = liste('canaux').flatMap((c) => (texte(c, 80) ? [texte(c, 80)!] : []));
  const actions = liste('actions').flatMap((a, i): Action[] => {
    if (!objet(a) || !texte(a.titre, 200)) { ecarts.push(`actions[${i}] has no \`titre\``); return []; }
    const q = typeof a.qui === 'string' ? a.qui.trim() : 'moi';
    const m = AGENT.exec(q);
    if (q !== 'moi' && !m) { ecarts.push(`actions[${i}].qui is « moi » or « agent:<name> »`); return []; }
    if (m && !agents.includes(m[1]!)) ecarts.push(`actions[${i}]: app.json declares no agent « ${m[1]} »`);
    const campagne = texte(a.campagne, 60);
    if (campagne && !CAMPAGNE.test(campagne)) ecarts.push(`actions[${i}].campagne is lower-case letters, digits, - or _ (as in utm_campaign)`);
    return [{ titre: texte(a.titre, 200)!, canal: texte(a.canal, 80), qui: m ? { agent: m[1]! } : 'moi', quand: texte(a.quand, 80), campagne: campagne && CAMPAGNE.test(campagne) ? campagne : null }];
  });
  const budget = j.budget_par_mois === undefined || j.budget_par_mois === null ? null : typeof j.budget_par_mois === 'number' && j.budget_par_mois >= 0 ? j.budget_par_mois : (ecarts.push('`budget_par_mois` is a number'), null);
  return { plan: { offre: texte(j.offre, 500), cibles, objectifs, canaux, actions, budget_par_mois: budget }, ecarts };
}

/** Où en est un objectif ce mois-ci : le réel, la part atteinte, et le rythme attendu au jour du mois. PUR. */
export function lAvancement(o: Objectif, reel: number, jourDuMois: number, joursDuMois: number): { readonly reel: number; readonly part: number; readonly attendu: number; readonly enAvance: boolean } {
  const attendu = Math.round((o.par_mois * jourDuMois) / joursDuMois * 10) / 10;
  return { reel, part: Math.round((reel / o.par_mois) * 100), attendu, enAvance: reel >= attendu };
}

/** Ce que Claude suit pour mener l'entretien et écrire le plan (`console.how_to.marketing_plan`). */
export const LE_PLAN_PAS_A_PAS: readonly string[] = [
  'Why: the owner wants their site to bring clients. You act as their marketing and sales director: a plan they agreed, agents that do the work, the Results screen that shows what it brings. Never promise figures.',
  '1. Interview, ONE question at a time, each with your default proposal: what they sell and its price; who buys (businesses or private persons, trade, area); what already brings clients; their goal per month (visits, messages, sales or revenue); the time and budget they give each week; which channels they accept (email outreach to businesses, newsletter to consenting clients, Facebook, Instagram, LinkedIn in their own name, Google Business Profile, flyers or events).',
  '2. Write `src/plan.json`: { offre, cibles: [{ nom, pourquoi }], objectifs: [{ mesure: visites | messages | ventes | chiffre_affaires | envoyes, par_mois }], canaux: [], actions: [{ titre, canal, qui: "moi" | "agent:<name>", quand, campagne }], budget_par_mois }. Objectives are the owner\'s, never yours. Show it and wait for their yes.',
  '3. For each action an agent does, declare it in app.json `agents` and write it: find prospects (`capacites.prospects` in a page, or the public register declared in `agents[].internet`), read each one\'s website for its contact address (`ctx.web.lire`, any public page, no declaration), write each first email with ctx.ia, PREPARE it with `ctx.courriel.preparer` (never send outreach alone; `apres` moves the prospect to its next stage), follow up after 7 days the same way, draft posts as rows for the owner to approve before an agent publishes them. Run each with `try_agent`.',
  '4. Every action with links gets its campaign name (`campagne`): give the owner the link made on the Results screen, or write it with utm_source, utm_medium, utm_campaign. Declare `indicateurs` for the pipeline (prospects per stage, as `entonnoir`): they show in the app and on the Results screen.',
  '5. Collecting the email addresses a business publishes on the web is allowed: an agent reads its site with `ctx.web.lire` (the site found in the public register, its Contact or legal-notice page) and keeps each address with its `source`. Aim at business addresses (the company\'s own domain, `du_site`; contact@, or the person\'s address tied to their trade), never a private person\'s. Law (France, EU, CNIL): a business may be emailed about the trade of the person reached, who can always opt out (vavi adds the link and keeps the do-not-email list); a private person only with prior consent; a published address is not free of these rules. Every outreach email is prepared, never sent alone. No automation of a personal LinkedIn profile.',
  'Tools the owner plugs in (console → Connectors), then called with `ctx.connecteur.appeler`: `search_console` (what people search to find the site), `fiche_google` (reviews to answer, updates; Google grants this API on request), `brevo` (add a contact who agreed, campaign statistics; the campaign itself leaves from Brevo), `dropcontact` (professional email from name and company). Use one only if it is plugged in; otherwise say where to plug it.',
  '6. Tell the owner where to follow it: the console screens Plan (objectives vs this month), À valider (messages to send), Results (from visit to sale), and the Monday report by email.',
];
