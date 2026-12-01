/**
 * Les agents d'une app (Antoine, 26/11, « Quatre briques, Claude écrit l'agent ») : ce qui travaille sans personne
 * devant l'écran, à une heure, à l'arrivée d'une ligne, ou au bouton d'une personne. app.json DÉCLARE seulement quand
 * il se réveille et ce qu'il peut dépenser ; ce qu'il fait, Claude l'écrit lui-même en code, dans
 * `src/agents/<nom>.ts`. La plateforme fournit les briques (le réveil, l'IA sur la clé du propriétaire, la base sous
 * ses règles d'accès, le journal et le plafond) et rien d'autre : aucune sorte d'agent n'est fixée d'avance.
 *
 * Ce qu'il remplace : l'agent de constructor-v13 (generateur-v2/app/les-agents.ts : mission, tables lues, table à
 * propositions), qu'un moteur fixe exécutait et que vavi ne servait pas (`<Agent>` appelait une route absente).
 */
import { z } from 'zod';
import { Identifiant } from './identifiant';
import { CADENCES, PAROLE } from './les-automatisations';

export const IA_PAR_JOUR = { defaut: 30, max: 500 } as const;

/** Au plus tant d'adresses par agent : une liste qu'on lit d'un coup d'œil dans la console. */
export const ADRESSES_PAR_AGENT = 20;

/**
 * PURE — une adresse écrite comme une URL (`https://api.exemple.com/v1`) ou en majuscules est RÉPARÉE en son nom d'hôte
 * (réparer plutôt que refuser, 25/11) ; le sens ne change pas : c'est l'hôte qui est autorisé.
 */
export function enNomDHote(brut: unknown): unknown {
  if (typeof brut !== 'string') return brut;
  const t = brut.trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  return t.split(/[/?#]/)[0]!.replace(/:\d+$/, '').replace(/\.$/, '');
}

/**
 * Un hôte public, par son NOM (jamais une adresse IP) ; `*.domaine.tld` couvre ses sous-domaines, jamais un suffixe nu
 * (`*.com`). Ce que l'agent lit ou appelle sur internet SANS clé : un service qui demande une clé est un connecteur.
 */
export const HoteAutorise = z.preprocess(enNomDHote, z.string()
  .regex(/^(\*\.)?([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/, 'un nom d’hôte public (« api.open-meteo.com », « *.data.gouv.fr »), jamais une adresse IP')
  .refine((h) => !h.startsWith('*.') || h.slice(2).includes('.'), 'un joker couvre un domaine (« *.data.gouv.fr »), jamais un suffixe entier (« *.fr »)')
  .refine((h) => !/(^|\.)(localhost|local|internal|vavi\.dev)$/.test(h), 'une adresse interne ou de vavi lui-même n’est jamais autorisée'));

export const Reveil = z.union([
  z.object({ type: z.literal('horaire'), cadence: z.enum(CADENCES),
    heure: z.number().int().min(0).max(23).optional().describe('l’heure, à Paris ; absente : minuit (ou chaque heure pour `horaire`)'),
    jour: z.number().int().min(0).max(6).optional().describe('pour une cadence hebdomadaire : le jour, dimanche valant zéro ; absent : lundi') })
    .describe('à heure fixe'),
  z.object({ type: z.literal('evenement'), table: Identifiant.describe('une ligne y est créée : l’agent la reçoit') })
    .describe('à l’arrivée d’une ligne'),
  z.object({ type: z.literal('bouton'), par: z.array(Identifiant).min(1).describe('les rôles qui le lancent depuis une page (`<Agent nom>`)') })
    .describe('quand une personne le lance'),
  z.object({ type: z.literal('appel'),
    accueil: z.string().min(PAROLE.min).max(PAROLE.max).describe('ce que vavi dit en décrochant, avant d’écouter le message (« Bonjour, vous êtes bien chez … : laissez votre message »)'),
    conclusion: z.string().min(PAROLE.min).max(PAROLE.max).optional().describe('ce que vavi dit après le message, avant de raccrocher ; absente : il raccroche'),
    langue: z.preprocess((x) => (typeof x === 'string' ? x.replace('_', '-').replace(/^([a-z]{2})-([a-z]{2})$/i, (_, a: string, b: string) => `${a.toLowerCase()}-${b.toUpperCase()}`) : x),
      z.string().regex(/^[a-z]{2}-[A-Z]{2}$/, 'une langue parlée : fr-FR, en-GB, es-ES…')).optional().describe('la langue de l’accueil et du message ; absente : fr-FR') })
    .describe('quand on appelle le numéro Twilio du propriétaire (TWILIO_NUMERO) : vavi décroche, dit l’accueil, écoute et transcrit le message ; l’agent reçoit le numéro et le texte (`ctx.declencheur`)'),
  z.object({ type: z.literal('webhook') })
    .describe('quand un logiciel du propriétaire l’appelle (son n8n, Make, Zapier : 01/12) : POST à l’adresse de l’agent montrée dans l’écran Agents, avec la clé des appels entrants de l’app ; l’agent reçoit le corps (`ctx.declencheur.donnees`)'),
]);
export type Reveil = z.infer<typeof Reveil>;

export const Agent = z.object({
  nom: Identifiant.describe('son code est `src/agents/<nom>.ts`'),
  libelle: z.string().min(1).describe('son nom à l’écran'),
  dit: z.string().min(10).max(300).describe('ce qu’il fait, en une phrase que le propriétaire lit dans la console'),
  reveil: Reveil,
  ia_par_jour: z.number().int().min(0).max(IA_PAR_JOUR.max).default(IA_PAR_JOUR.defaut)
    .describe('le plafond de ses appels à l’IA par jour, sur la clé du propriétaire'),
  internet: z.array(HoteAutorise).max(ADRESSES_PAR_AGENT).default([]).transform((hs) => [...new Set(hs)])
    .describe('les hôtes publics que son code lit ou appelle sans clé (`ctx.web.appeler`), montrés au propriétaire dans la console ; vide : aucun'),
}).describe('un agent : app.json dit quand il se réveille ; son code, `src/agents/<nom>.ts`, dit ce qu’il fait');
export type Agent = z.infer<typeof Agent>;

/** Le chemin du code d'un agent. */
export const cheminDeLAgent = (nom: string): string => `src/agents/${nom}.ts`;

/** Un agent nomme une table et des rôles qui existent ; une étape `agent` d'automatisation en nomme un. */
export function lireLesAgents(m: {
  readonly agents: readonly Agent[]; readonly tables: readonly { readonly nom: string }[]; readonly roles: readonly { readonly nom: string }[];
  readonly automatisations: readonly { readonly nom: string; readonly etapes: readonly { readonly type: string; readonly agent?: string }[] }[];
}, ctx: z.RefinementCtx): void {
  const dire = (message: string) => ctx.addIssue({ code: 'custom', message });
  const noms = m.agents.map((a) => a.nom);
  for (const a of m.agents) {
    const ici = `l’agent ${a.nom}`;
    if (noms.indexOf(a.nom) !== noms.lastIndexOf(a.nom)) dire(`${ici} est déclaré deux fois`);
    const r = a.reveil;
    if (r.type === 'evenement' && !m.tables.some((t) => t.nom === r.table)) dire(`${ici} se réveille sur la table ${r.table}, qui n’est pas déclarée`);
    if (r.type === 'bouton') for (const x of r.par.filter((y) => !m.roles.some((z) => z.nom === y))) dire(`${ici} : le rôle ${x} n’est pas déclaré`);
    if (r.type === 'horaire' && r.jour !== undefined && r.cadence !== 'hebdomadaire') dire(`${ici} : \`jour\` ne vaut que pour une cadence hebdomadaire`);
  }
  const auTelephone = m.agents.filter((a) => a.reveil.type === 'appel').map((a) => a.nom);
  if (auTelephone.length > 1) dire(`un seul agent répond au téléphone (le numéro est un) : ${auTelephone.join(', ')}`);
  for (const au of m.automatisations) for (const e of au.etapes) {
    if (e.type === 'agent' && e.agent && !noms.includes(e.agent)) dire(`l’automatisation ${au.nom} : l’agent ${e.agent} n’est pas déclaré dans \`agents\``);
  }
}
