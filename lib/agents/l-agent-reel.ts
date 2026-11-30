/**
 * Un agent, branché sur le réel : son code lu au magasin dans le build vert, la clé Anthropic du propriétaire ouverte, le
 * plafond quotidien compté en base, puis le moteur. Servi au serveur MCP (`try_agent`, sur une copie) et à la route du
 * bouton d'une page (sur la base de l'app).
 */
import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Magasin } from '@/lib/publication/le-magasin';
import { racineDuBuild } from '@/lib/publication/publier';
import { DOSSIER_DES_AGENTS } from '@/lib/publication/servir';
import { INTERNET_DES_AGENTS } from '@/lib/atelier/construire';
import { leSecretScelle } from '@/lib/projets/les-projets';
import { MODELE_PAR_DEFAUT, SECRET_DE_L_IA } from '@/lib/capacites/l-ia';
import { IA_PAR_JOUR, type Agent } from '@/lib/backend/app/les-agents';
import { lesComptesQuiOntRelie, lesConnecteursDuProjet } from '@/lib/connecteurs/les-connecteurs-du-projet';
import { plateformePour } from '@/lib/relais/agir-pour-un-compte';
import { SEAU_DES_PIECES, type DependancesDesPieces } from '@/lib/capacites/les-pieces-jointes';
import { leManifesteStocke } from '@/lib/projets/l-arbre-d-un-projet';
import { lancerUnAgent, type Course } from './le-moteur';
import { lIssue } from './les-courses';
import { ceQuiArreteLaCourse, lePlafondDuMois, lesJetonsDe, lireLaConso, type Conso } from './la-conso';
import { lesBriquesReelles, lesHotesDeLAgent } from './les-briques';
import { PAGES_PAR_JOUR } from './la-page-lue';

export interface AgentAFaireTourner {
  readonly base: SupabaseClient; readonly magasin: Magasin;
  /** Ouvre un secret scellé du projet (`lib/mcp/les-jetons`). */
  readonly ouvrir: (projet: string, nom: string, scelle: unknown) => { readonly lu: true; readonly valeur: string } | { readonly lu: false; readonly pourquoi: string };
  /** Scelle un secret du projet : un compte relié renouvelé y est gardé. */
  readonly sceller: (projet: string, nom: string, valeur: string) => string;
  readonly projet: string; readonly empreinte: string; readonly agent: Pick<Agent, 'nom' | 'ia_par_jour'>;
  /** Le schéma où il agit : celui de l'app, ou d'une copie. */
  readonly schema: string; readonly compte: string; readonly declencheur: Record<string, unknown>;
  /** Une course qui n'est pas passée par la file (le bouton d'une page, un essai) : notée en base, finie, ses jetons comptés. */
  readonly noter?: boolean;
}

/** Le mois en cours de l'app et ses réglages (`vavi_conso_des_agents`). */
async function laConso(base: SupabaseClient, projet: string): Promise<{ readonly lu: true; readonly valeur: Conso } | { readonly lu: false; readonly pourquoi: string }> {
  const r = await base.rpc('vavi_conso_des_agents', { p_projet: projet });
  return r.error ? { lu: false, pourquoi: r.error.message } : lireLaConso(r.data);
}

/** Les envois d'un agent par jour, par canal : un agent qui boucle ne vide pas le compte du propriétaire chez son fournisseur, ni le processeur du serveur (voix, vidéos). */
export const ENVOIS_PAR_JOUR = { courriel: 200, sms: 50, appel: 20, voix: 100, video: 20, page: PAGES_PAR_JOUR } as const;

/** Les pièces jointes, lues et rangées, dans le schéma où l'agent agit (celui de l'app, ou sa copie pendant un essai). */
function lesPiecesDeLAgent(base: SupabaseClient, schema: string): DependancesDesPieces {
  // Un agent range un fichier qu'il a fait (un PDF) dans le champ d'une ligne : la base décide (`piece_joindre`, sous la RLS
  // du compte). Pendant un essai, le protocole ne l'appelle jamais.
  return {
    schema: async () => ({ lu: true, valeur: schema }),
    base: (c, s, f, a) => plateformePour(base, c, s, f, a),
    async lire(chemin) {
      const { data, error } = await base.storage.from(SEAU_DES_PIECES).download(chemin);
      if (error) return /not.?found|404|400/i.test(error.message) ? { lu: true, valeur: null } : { lu: false, pourquoi: error.message };
      return { lu: true, valeur: new Uint8Array(await data.arrayBuffer()) };
    },
    async deposer(chemin, octets, type) {
      const { error } = await base.storage.from(SEAU_DES_PIECES).upload(chemin, octets, { contentType: type || 'application/octet-stream', upsert: false });
      return error ? error.message : null;
    },
    async supprimer(chemins) {
      if (chemins.length === 0) return null;
      const { error } = await base.storage.from(SEAU_DES_PIECES).remove([...chemins]);
      return error ? error.message : null;
    },
  };
}

export async function faireTournerUnAgent(o: AgentAFaireTourner): Promise<Course | { readonly raison: string }> {
  const c = await courir(o);
  if (o.noter) {
    const n = await o.base.rpc('vavi_noter_une_course', { p_projet: o.projet, p_agent: o.agent.nom, p_declencheur: o.declencheur, p_issue: lIssue(c) });
    if (n.error) console.error(`[agent] ${o.projet.slice(0, 8)} ${o.agent.nom} : la course n'est pas notée (${n.error.message})`);
  }
  return c;
}

async function courir(o: AgentAFaireTourner): Promise<Course | { readonly raison: string }> {
  // Ce que le propriétaire règle dans la console (`la-conso.ts`) : une pause arrête la course avant tout.
  const conso = await laConso(o.base, o.projet);
  if (!conso.lu) return { raison: `the settings of the agents could not be read (${conso.pourquoi})` };
  const arret = ceQuiArreteLaCourse(conso.valeur, o.agent.nom, o.declencheur);
  if (arret) return { raison: arret };
  const pendant = { entree: 0, sortie: 0 };
  const modele = process.env.VAVI_MODELE_DES_APPS || MODELE_PAR_DEFAUT;
  const code = await o.magasin.lire(`${racineDuBuild(o.projet, o.empreinte)}/${DOSSIER_DES_AGENTS}/${o.agent.nom}.cjs`).catch(() => 'absent' as const);
  if (code === 'absent') return { raison: `the green build has no code for the agent ${o.agent.nom} (src/agents/${o.agent.nom}.ts): build again` };
  const internet = await o.magasin.lire(`${racineDuBuild(o.projet, o.empreinte)}/${DOSSIER_DES_AGENTS}/${INTERNET_DES_AGENTS}`).then((x) => (x === 'absent' ? null : x.octets.toString('utf8'))).catch(() => null);
  const s = await leSecretScelle(o.base, o.projet, SECRET_DE_L_IA);
  if (!s.lu) return { raison: `the secret keys of the project could not be read (${s.pourquoi})` };
  const ouverte = s.valeur === null ? null : o.ouvrir(o.projet, SECRET_DE_L_IA, s.valeur);
  const max = o.agent.ia_par_jour ?? IA_PAR_JOUR.defaut;
  const p = await o.base.from('vavi_projets').select('proprietaire').eq('id', o.projet).maybeSingle<{ proprietaire: string }>();
  const proprietaire = p.error ? null : p.data?.proprietaire ?? null;
  const course = await lancerUnAgent({
    code: code.octets, declencheur: o.declencheur,
    briques: lesBriquesReelles({
      base: o.base, schema: o.schema, compte: o.compte, cleIA: ouverte?.lu ? ouverte.valeur : null,
      modele,
      jetons: (usage) => { const j = lesJetonsDe(usage); pendant.entree += j.entree; pendant.sortie += j.sortie; },
      connecteurs: (qui) => lesConnecteursDuProjet(o.base, o.projet, { ouvrir: o.ouvrir, sceller: o.sceller }, qui),
      proprietaire,
      comptesQuiOntRelie: (nom) => lesComptesQuiOntRelie(o.base, o.projet, nom),
      projet: o.projet, agent: o.agent.nom,
      ...(process.env.VAVI_VOIX ? { voix: process.env.VAVI_VOIX } : {}),
      internet: lesHotesDeLAgent(internet, o.agent.nom),
      async manifeste() {
        const f = await o.base.from('vavi_fichiers').select('contenu').eq('projet', o.projet).eq('chemin', 'app.json').maybeSingle<{ contenu: string }>();
        if (f.error) return { lu: false, pourquoi: `the database did not answer (${f.error.message})` };
        const m = leManifesteStocke(f.data?.contenu);
        return m.lu ? { lu: true, valeur: m.manifeste } : { lu: false, pourquoi: 'app.json could not be read' };
      },
      pieces: lesPiecesDeLAgent(o.base, o.schema),
      async secret(nom) {
        const x = await leSecretScelle(o.base, o.projet, nom);
        if (!x.lu) return x;
        if (x.valeur === null) return { lu: true, valeur: null };
        const v = o.ouvrir(o.projet, nom, x.valeur);
        return v.lu ? { lu: true, valeur: v.valeur } : { lu: false, pourquoi: v.pourquoi };
      },
      plafondDEnvoi: async (canal) => {
        const r = await o.base.rpc('vavi_plafond', { p_cle: `agent-${canal}:${o.projet}:${o.agent.nom}`, p_fenetre_s: 86_400, p_max: ENVOIS_PAR_JOUR[canal] });
        return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: r.data === true };
      },
      plafondIA: async () => {
        // Le plafond du mois de toute l'app, relu à chaque appel (une autre course a pu consommer entre-temps), puis celui du jour de l'agent.
        const m = await laConso(o.base, o.projet);
        if (!m.lu) return m;
        const mois = lePlafondDuMois(m.valeur, pendant);
        if (mois) return { lu: true, valeur: mois };
        const r = await o.base.rpc('vavi_plafond', { p_cle: `agent-ia:${o.projet}:${o.agent.nom}:${max}`, p_fenetre_s: 86_400, p_max: max });
        return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: r.data === true };
      },
    }),
  });
  return { ...course, jetons: { ...pendant }, modele };
}
