/**
 * LA PORTÉE D'UN BRANCHEMENT DE CLAUDE — un branchement LIÉ n'ouvre qu'UN projet, tenu par le serveur, jamais par une
 * consigne (Antoine, 06/12 : un freelance qui lance un projet pour un client ne doit rien voir d'un autre client).
 *
 * Un branchement lié est une ligne `vavi_branchements` (son `attache`, le compte, le projet ; `null` : le projet que Claude
 * créera, lié à sa création). Il a sa propre adresse de connecteur (`/api/mcp/lien/<attache>`) : Claude.ai tient un
 * connecteur par adresse, donc un par client ; le jeton d'accès porte l'attache, et la porte refuse qu'il serve ailleurs.
 * Ce qui le tient :
 *   · chaque outil qui nomme un projet est refusé AVANT de jouer s'il nomme un autre projet (`horsDeLaPortee`) ;
 *   · les projets vus par les gestes passent par `dansLaPortee` : la liste n'en montre qu'un, tout autre se lit « inconnu »
 *     (une défense de plus, si un geste lisait un projet qu'aucun argument ne nomme) ;
 *   · `create_project` n'est permis qu'au branchement encore vide, et le projet créé y est lié aussitôt.
 * Sans attache (le connecteur commun, les jetons d'avant le 06/12) : tous les projets du compte, comme avant.
 *
 * Ce que vavi ne tient PAS : la mémoire de Claude.ai elle-même (ses souvenirs entre conversations). Le pas à pas
 * `how_to: "one_project_per_client"` dit à la personne comment la cloisonner de son côté.
 */
import type { Issue } from './les-jetons';
import type { Projets } from '@/lib/projets/les-projets';
import { adresseDeLaPlateforme, CHEMIN_MCP } from './l-adresse';

export const CHEMIN_DE_LA_MIGRATION_DES_BRANCHEMENTS = 'supabase/migrations/20261206200000_les_branchements.sql';

export const SQL_DES_BRANCHEMENTS = String.raw`
-- UN BRANCHEMENT DE CLAUDE LIÉ À UN SEUL PROJET : le projet NULL tant que Claude ne l'a pas créé.
CREATE TABLE IF NOT EXISTS public.vavi_branchements (
  attache UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  compte UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  projet UUID REFERENCES public.vavi_projets(id) ON DELETE CASCADE,
  cree_le TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vavi_branchements_par_compte ON public.vavi_branchements (compte);
ALTER TABLE public.vavi_branchements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_branchements FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vavi_branchements TO service_role;

-- LA MÉMOIRE DU PROJET PLUS LONGUE (06/12) : client, charte, décisions, demandes.
ALTER TABLE public.vavi_projets DROP CONSTRAINT IF EXISTS vavi_projets_notes_check;
ALTER TABLE public.vavi_projets ADD CONSTRAINT vavi_projets_notes_check CHECK (notes IS NULL OR length(notes) <= 12000);
NOTIFY pgrst, 'reload schema';
`;

export function laMigrationDesBranchements(): string {
  return ['-- LES BRANCHEMENTS LIÉS À UN PROJET — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/mcp/la-portee.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script.', SQL_DES_BRANCHEMENTS.trim(), ''].join('\n');
}

/** Ce qu'un appel peut toucher : le projet du branchement (`null` : pas encore créé). */
export interface Portee { readonly attache: string; readonly projet: string | null }

export interface Branchement { readonly attache: string; readonly compte: string; readonly projet: string | null; readonly creeLe: string }

export interface Branchements {
  /** Un branchement neuf du compte, lié à ce projet (qui doit être le sien) ou au projet à créer (`null`). */
  creer(compte: string, projet: string | null): Promise<Issue<string>>;
  /** `null` : aucun (retiré, ou jamais créé). */
  lire(attache: string): Promise<Issue<Branchement | null>>;
  lister(compte: string): Promise<Issue<readonly Branchement[]>>;
  /** Lie le projet créé au branchement encore vide ; `false` : il ne l'était plus. */
  lier(attache: string, projet: string): Promise<Issue<boolean>>;
  retirer(compte: string, attache: string): Promise<Issue<true>>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const estUneAttache = (x: unknown): x is string => typeof x === 'string' && UUID.test(x);

/** L'adresse du connecteur d'un branchement lié. */
export const adresseDuBranchement = (attache: string, base = adresseDeLaPlateforme()): string => `${base}${CHEMIN_MCP}/lien/${attache}`;

/** PURE — l'attache que nomme une adresse de connecteur (`…/api/mcp/lien/<attache>`), une barre finale près ; `null` sinon. */
export function lAttacheDeLAdresse(adresse: unknown, base = adresseDeLaPlateforme()): string | null {
  if (typeof adresse !== 'string') return null;
  const prefixe = `${base}${CHEMIN_MCP}/lien/`;
  const reste = adresse.replace(/\/+$/, '');
  if (!reste.startsWith(prefixe)) return null;
  const a = reste.slice(prefixe.length);
  return estUneAttache(a) ? a : null;
}

/** PURE — le projet qu'un appel d'outil nomme, s'il sort de la portée ; `null` : il y reste (ou n'en nomme aucun). */
export function horsDeLaPortee(portee: Portee | undefined, args: unknown): string | null {
  if (!portee) return null;
  const nomme = args && typeof args === 'object' ? (args as { project?: unknown }).project : undefined;
  if (nomme === undefined) return null;
  return nomme === portee.projet ? null : String(nomme);
}

/**
 * Les projets vus à travers la portée : la liste ne montre que le projet du branchement, et toute lecture ou écriture d'un
 * autre se dit « projet inconnu », comme un projet d'un autre compte. Sans portée : les projets tels quels.
 */
export function dansLaPortee(projets: Projets, portee: Portee | undefined): Projets {
  if (!portee) return projets;
  const pasLu = { lu: false as const, pourquoi: 'this project is outside the project this connection opens' };
  return new Proxy(projets, {
    get(cible, nom, recepteur) {
      const f = Reflect.get(cible, nom, recepteur) as unknown;
      if (typeof f !== 'function') return f;
      if (nom === 'lister') {
        return async (compte: string) => {
          const l = await cible.lister(compte);
          return l.lu ? { lu: true as const, valeur: l.valeur.filter((p) => p.id === portee.projet) } : l;
        };
      }
      // `creer` : seul `create_project` l'appelle, et ne l'appelle qu'au branchement encore vide (`les-gestes.ts`).
      if (nom === 'creer') return (f as (...a: unknown[]) => unknown).bind(cible);
      return async (compte: string, projet: unknown, ...reste: unknown[]) =>
        (projet === portee.projet ? (f as (...a: unknown[]) => unknown).apply(cible, [compte, projet, ...reste]) : pasLu);
    },
  });
}

type Base = { from(t: string): any }; // eslint-disable-line @typescript-eslint/no-explicit-any
const ligne = (x: { attache: string; compte: string; projet: string | null; cree_le: string }): Branchement =>
  ({ attache: x.attache, compte: x.compte, projet: x.projet, creeLe: x.cree_le });

export function branchementsSurSupabase(base: Base): Branchements {
  return {
    async creer(compte, projet) {
      if (projet !== null) {
        const p = await base.from('vavi_projets').select('id').eq('id', projet).eq('proprietaire', compte).is('supprime_le', null).maybeSingle();
        if (p.error) return { lu: false, pourquoi: p.error.message };
        if (!p.data) return { lu: false, pourquoi: 'projet inconnu' };
      }
      const r = await base.from('vavi_branchements').insert({ compte, projet }).select('attache').single();
      return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: r.data.attache as string };
    },
    async lire(attache) {
      if (!estUneAttache(attache)) return { lu: true, valeur: null };
      const r = await base.from('vavi_branchements').select('attache, compte, projet, cree_le').eq('attache', attache).maybeSingle();
      return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: r.data ? ligne(r.data) : null };
    },
    async lister(compte) {
      const r = await base.from('vavi_branchements').select('attache, compte, projet, cree_le').eq('compte', compte).order('cree_le', { ascending: false });
      return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: (r.data ?? []).map(ligne) };
    },
    async lier(attache, projet) {
      const r = await base.from('vavi_branchements').update({ projet }).eq('attache', attache).is('projet', null).select('attache');
      return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: (r.data ?? []).length === 1 };
    },
    async retirer(compte, attache) {
      if (!estUneAttache(attache)) return { lu: true, valeur: true };
      const r = await base.from('vavi_branchements').delete().eq('attache', attache).eq('compte', compte);
      return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: true };
    },
  };
}
