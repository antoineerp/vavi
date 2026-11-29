/**
 * LES RÉSULTATS D'UNE APP — ce que ses actions marketing et commerciales ont rapporté, sur une période (Antoine, 29/11 :
 * « suivre les retombées de ces actions », des KPI de résultats). Tout est un FAIT relu en base, jamais estimé ni promis :
 *
 *   · l'entonnoir : visites du site en ligne (sans cookie) → messages reçus par ses formulaires (hors spam) → ventes
 *     confirmées par Stripe, et leur chiffre d'affaires ;
 *   · les campagnes : les visites par `utm_campaign` (le lien de campagne se fabrique ici, `leLienDeCampagne`) ;
 *   · le démarchage : messages préparés par les agents, envoyés, écartés, adresses désinscrites (`lib/demarchage`) ;
 *   · le coût du mois : l'IA des agents (prix public estimé) et, quand il y a des ventes ce mois-ci, le coût par vente ;
 *   · les indicateurs qu'app.json déclare (`indicateurs`), calculés par la base de l'app comme dans ses pages.
 * Une mesure qu'on ne peut pas calculer vaut `null` (« — »), jamais 0. PUR.
 *
 * Neuf dans vavi (29/11). Remplace : rien ; la console montrait visites, messages et paiements sur trois écrans séparés,
 * sans rien relier.
 */

export interface DonneesBrutes {
  readonly visites: number; readonly visitesAvant: number;
  readonly messages: number; readonly messagesAvant: number;
  /** Les ventes de la période, par devise. */
  readonly ventes: readonly { readonly devise: string; readonly nombre: number; readonly centimes: number }[];
  readonly ventesAvant: number;
  readonly campagnes: readonly { readonly campagne: string; readonly visites: number }[];
  readonly demarchage: { readonly prepares: number; readonly envoyes: number; readonly ecartes: number; readonly attente: number; readonly desinscrits: number };
  /** L'IA des agents ce mois-ci, en dollars (prix public) ; `null` : inconnue. */
  readonly coutDuMois: number | null;
  readonly ventesDuMois: number;
}

export interface Resultats extends DonneesBrutes {
  /** Messages reçus pour 100 visites ; `null` sans visite. */
  readonly tauxDeContact: number | null;
  /** Ventes pour 100 messages reçus ; `null` sans message. */
  readonly tauxDeVente: number | null;
  readonly nombreDeVentes: number;
  readonly coutParVente: number | null;
  readonly ecarts: { readonly visites: number | null; readonly messages: number | null; readonly ventes: number | null };
}

const pour100 = (a: number, b: number): number | null => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);
const ecart = (maintenant: number, avant: number): number | null => (avant > 0 ? Math.round(((maintenant - avant) / avant) * 100) : null);

export function lesResultats(d: DonneesBrutes): Resultats {
  const nombreDeVentes = d.ventes.reduce((s, v) => s + v.nombre, 0);
  return {
    ...d, nombreDeVentes,
    tauxDeContact: pour100(d.messages, d.visites),
    tauxDeVente: pour100(nombreDeVentes, d.messages),
    coutParVente: d.coutDuMois !== null && d.ventesDuMois > 0 ? Math.round((d.coutDuMois / d.ventesDuMois) * 100) / 100 : null,
    ecarts: { visites: ecart(d.visites, d.visitesAvant), messages: ecart(d.messages, d.messagesAvant), ventes: ecart(nombreDeVentes, d.ventesAvant) },
  };
}

const MOT = /^[a-z0-9][a-z0-9_-]{0,59}$/;
/** Un nom de source ou de campagne mis en forme (« Salon Lyon 2026 » → « salon-lyon-2026 »). `null` : vide. PUR. */
export function unNomDeCampagne(brut: string): string | null {
  const n = brut.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return MOT.test(n) ? n : null;
}

/** Le lien d'une campagne : l'adresse d'une page du site, avec `utm_source`, `utm_medium` et `utm_campaign`. PUR. */
export function leLienDeCampagne(adresse: string, source: string, support: string, campagne: string): { readonly lu: true; readonly lien: string } | { readonly lu: false; readonly pourquoi: string } {
  let u: URL;
  try { u = new URL(adresse.trim()); } catch { return { lu: false, pourquoi: 'adresse' }; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return { lu: false, pourquoi: 'adresse' };
  const s = unNomDeCampagne(source), m = unNomDeCampagne(support), c = unNomDeCampagne(campagne);
  if (!s || !c) return { lu: false, pourquoi: 'campagne' };
  u.searchParams.set('utm_source', s);
  if (m) u.searchParams.set('utm_medium', m);
  u.searchParams.set('utm_campaign', c);
  return { lu: true, lien: u.toString() };
}

const fmt = (langue: 'fr' | 'en', n: number) => n.toLocaleString(langue === 'fr' ? 'fr-FR' : 'en-US');
const argent = (langue: 'fr' | 'en', centimes: number, devise: string) => (centimes / 100).toLocaleString(langue === 'fr' ? 'fr-FR' : 'en-US', { style: 'currency', currency: devise });
const pc = (langue: 'fr' | 'en', x: number | null) => (x === null ? '—' : `${x.toLocaleString(langue === 'fr' ? 'fr-FR' : 'en-US')} %`);
const ec = (x: number | null) => (x === null ? '' : ` (${x > 0 ? '+' : ''}${x} %)`);

/** Le bilan de la semaine, en texte, pour le courriel du lundi. PUR. */
export function leBilan(r: Resultats, o: { readonly langue: 'fr' | 'en'; readonly app: string; readonly adresse: string }): { readonly sujet: string; readonly texte: string } {
  const l = o.langue;
  const ventes = r.ventes.length ? r.ventes.map((v) => `${fmt(l, v.nombre)} (${argent(l, v.centimes, v.devise)})`).join(', ') : '0';
  const camp = r.campagnes.slice(0, 5).map((x) => `  · ${x.campagne} : ${fmt(l, x.visites)}`);
  const lignes = l === 'fr' ? [
    `Bonjour,`, ``, `Voici la semaine de « ${o.app} », comparée à la semaine d’avant :`, ``,
    `· Visites du site : ${fmt(l, r.visites)}${ec(r.ecarts.visites)}`,
    `· Messages reçus : ${fmt(l, r.messages)}${ec(r.ecarts.messages)} — ${pc(l, r.tauxDeContact)} des visites`,
    `· Ventes : ${ventes}${ec(r.ecarts.ventes)}`,
    `· Démarchage : ${fmt(l, r.demarchage.envoyes)} message(s) envoyé(s), ${fmt(l, r.demarchage.attente)} à valider, ${fmt(l, r.demarchage.desinscrits)} désinscription(s)`,
    ...(camp.length ? [``, `Campagnes (visites) :`, ...camp] : []),
    ...(r.demarchage.attente > 0 ? [``, `${fmt(l, r.demarchage.attente)} message(s) attendent votre validation.`] : []),
    ``, `Tout le détail : ${o.adresse}`, ``, `— vavi`, ``, `Vous ne voulez plus ce bilan ? Désactivez-le dans l’écran « Résultats » de la console.`,
  ] : [
    `Hello,`, ``, `Here is the week of “${o.app}”, compared with the week before:`, ``,
    `· Site visits: ${fmt(l, r.visites)}${ec(r.ecarts.visites)}`,
    `· Messages received: ${fmt(l, r.messages)}${ec(r.ecarts.messages)} — ${pc(l, r.tauxDeContact)} of visits`,
    `· Sales: ${ventes}${ec(r.ecarts.ventes)}`,
    `· Outreach: ${fmt(l, r.demarchage.envoyes)} message(s) sent, ${fmt(l, r.demarchage.attente)} to approve, ${fmt(l, r.demarchage.desinscrits)} unsubscribe(s)`,
    ...(camp.length ? [``, `Campaigns (visits):`, ...camp] : []),
    ...(r.demarchage.attente > 0 ? [``, `${fmt(l, r.demarchage.attente)} message(s) wait for your approval.`] : []),
    ``, `All the details: ${o.adresse}`, ``, `— vavi`, ``, `No longer want this report? Turn it off on the “Results” screen of the console.`,
  ];
  return { sujet: l === 'fr' ? `La semaine de ${o.app} : ${fmt(l, r.visites)} visites, ${fmt(l, r.messages)} messages, ${fmt(l, r.nombreDeVentes)} ventes` : `The week of ${o.app}: ${fmt(l, r.visites)} visits, ${fmt(l, r.messages)} messages, ${fmt(l, r.nombreDeVentes)} sales`, texte: lignes.join('\n') };
}

/** Une semaine vaut un bilan quand quelque chose s'y est passé : on n'écrit pas au propriétaire pour lui dire « rien ». PUR. */
export const vautUnBilan = (r: Resultats): boolean => r.visites + r.messages + r.nombreDeVentes + r.demarchage.envoyes + r.demarchage.attente > 0;
