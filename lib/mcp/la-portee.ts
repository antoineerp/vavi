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
 * L'INVITÉ AVEC SON CLAUDE (Antoine, 20/12) : un invité du projet à qui le propriétaire a donné le droit `claude` crée,
 * depuis SON compte vavi, un branchement lié au projet du propriétaire (`invite` : son adresse). Claude agit alors au nom
 * du propriétaire, sur ce projet seul, avec l'abonnement Claude de l'invité ; l'hébergement reste sur l'offre du
 * propriétaire. Le droit est relu à CHAQUE appel (`leCompteQuiAgit`) : l'invité retiré, ou son droit décoché, l'accès
 * tombe au suivant. L'invité ne crée aucun projet (`refusDeLInvite`), et chaque chantier qu'il ouvre porte son adresse (`vavi_chantiers.auteur`), que l'historique montre.
 *
 * Ce que vavi ne tient PAS : la mémoire de Claude.ai elle-même (ses souvenirs entre conversations). Le pas à pas
 * `how_to: "one_project_per_client"` dit à la personne comment la cloisonner de son côté.
 */
import type { Issue } from './les-jetons';
import type { Projets } from '@/lib/projets/les-projets';
import { adresseDeLaPlateforme, CHEMIN_MCP } from './l-adresse';
import { lAdresseDeLInvite, lesDroitsDeLInvite, SQL_DU_DROIT_CLAUDE, type DroitDUnInvite } from '@/lib/projets/les-invites';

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

export const CHEMIN_DE_LA_MIGRATION_DE_L_INVITE_AVEC_SON_CLAUDE = 'supabase/migrations/20261220160000_l_invite_avec_son_claude.sql';

export const SQL_DE_L_INVITE_AVEC_SON_CLAUDE = String.raw`
-- L'INVITÉ AVEC SON CLAUDE (20/12) : le droit « claude », l'adresse de l'invité sur son branchement, l'auteur d'un chantier.
${SQL_DU_DROIT_CLAUDE.trim()}
ALTER TABLE public.vavi_branchements ADD COLUMN IF NOT EXISTS invite TEXT
  CHECK (invite IS NULL OR (invite = lower(invite) AND length(invite) <= 254));
ALTER TABLE public.vavi_chantiers ADD COLUMN IF NOT EXISTS auteur TEXT CHECK (auteur IS NULL OR length(auteur) <= 254);
NOTIFY pgrst, 'reload schema';
`;

export function laMigrationDeLInviteAvecSonClaude(): string {
  return ['-- L\'INVITÉ AVEC SON CLAUDE — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/mcp/la-portee.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script.', SQL_DE_L_INVITE_AVEC_SON_CLAUDE.trim(), ''].join('\n');
}

export function laMigrationDesBranchements(): string {
  return ['-- LES BRANCHEMENTS LIÉS À UN PROJET — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/mcp/la-portee.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script.', SQL_DES_BRANCHEMENTS.trim(), ''].join('\n');
}

/** L'invité qui agit par ce branchement (20/12) : son adresse et ses droits, relus à l'appel. */
export interface InviteQuiAgit { readonly compte: string; readonly courriel: string; readonly droits: readonly DroitDUnInvite[] }

/** Ce qu'un appel peut toucher : le projet du branchement (`null` : pas encore créé) ; `invite` : un invité agit. */
export interface Portee { readonly attache: string; readonly projet: string | null; readonly invite?: InviteQuiAgit }

/** `invite` : l'adresse de l'invité dont c'est le branchement, sur le projet d'un autre (20/12) ; `null` : le propriétaire. */
export interface Branchement { readonly attache: string; readonly compte: string; readonly projet: string | null; readonly creeLe: string; readonly invite: string | null }

export interface Branchements {
  /** Un branchement neuf du compte, lié à ce projet (qui doit être le sien) ou au projet à créer (`null`). */
  creer(compte: string, projet: string | null): Promise<Issue<string>>;
  /** Un branchement de l'invité (son compte, son adresse) au projet où il a le droit `claude` ; `projet inconnu` sinon. */
  creerPourUnInvite(compte: string, courriel: string, projet: string): Promise<Issue<string>>;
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

/** Les outils qu'un invité n'appelle jamais : il travaille sur le projet du propriétaire, il n'en crée aucun. */
const JAMAIS_POUR_UN_INVITE = new Set(['create_project']);

/**
 * PURE — pourquoi cet outil est refusé à l'invité qui agit par ce branchement ; `null` : permis. Tout le projet lui est
 * ouvert, clés comprises (Antoine, 22/12 : « qu'il puisse tout modifier », comme dans la console) ; il n'en crée pas
 * d'autre. Ce que vavi tient déjà pour tous : la base ne retire jamais une table ni une colonne quand app.json la
 * quitte, donc aucun outil n'efface de données.
 */
export function refusDeLInvite(portee: Portee | undefined, outil: string): string | null {
  const i = portee?.invite;
  if (!i) return null;
  if (JAMAIS_POUR_UN_INVITE.has(outil)) return 'You work on a project you were invited to: you cannot create another project from this connection. Nothing was done.';
  return null;
}

export type CompteQuiAgit =
  | { readonly passe: true; readonly compte: string; readonly invite?: InviteQuiAgit }
  | { readonly passe: false; readonly panne?: string; readonly pourquoi: string };

/**
 * Le compte au nom duquel les outils jouent pour ce branchement : son compte ; pour le branchement d'un invité, le
 * propriétaire du projet, tant que l'adresse y est invitée avec le droit `claude` (relu ici, à chaque appel).
 */
export async function leCompteQuiAgit(b: Branchement, lireLesDroits: (projet: string, courriel: string) => Promise<Issue<{ readonly proprietaire: string; readonly droits: readonly DroitDUnInvite[] } | null>>): Promise<CompteQuiAgit> {
  if (!b.invite) return { passe: true, compte: b.compte };
  if (!b.projet) return { passe: false, pourquoi: 'branchement d’invité sans projet' };
  const d = await lireLesDroits(b.projet, b.invite);
  if (!d.lu) return { passe: false, panne: d.pourquoi, pourquoi: 'vavi n’a pas pu relire cette invitation' };
  if (!d.valeur || !d.valeur.droits.includes('claude')) return { passe: false, pourquoi: 'le propriétaire du projet a retiré cet accès' };
  return { passe: true, compte: d.valeur.proprietaire, invite: { compte: b.compte, courriel: b.invite, droits: d.valeur.droits } };
}

/** Un projet partagé avec ce compte (son invitation) : `claude`, le propriétaire y a coché « Modifier l'app avec son propre Claude ». */
export interface ProjetPartageVu { readonly id: string; readonly nom: string; readonly claude: boolean }

/**
 * LE CONNECTEUR COMMUN ET LES PROJETS PARTAGÉS (Antoine, 22/12 : le Claude de l'invité de Teravelo ne trouvait pas le
 * projet). Un appel du connecteur commun (sans attache) qui nomme un projet dont ce compte n'est pas le propriétaire,
 * mais où son adresse est invitée avec le droit `claude`, joue comme un branchement d'invité : au nom du propriétaire,
 * sur ce projet seul, le droit relu à cet appel. `null` : rien à changer (son projet, aucun projet nommé, pas de droit :
 * le projet reste « inconnu », comme avant). Avant : l'invité devait créer un branchement dans « Mes projets ».
 */
export async function lInviteSurLeConnecteurCommun(compte: string, courriel: string | null, args: unknown, d: {
  readonly proprietaireDe: (projet: string) => Promise<Issue<string | null>>;
  readonly lireLesDroits: (projet: string, courriel: string) => Promise<Issue<{ readonly proprietaire: string; readonly droits: readonly DroitDUnInvite[] } | null>>;
}): Promise<{ readonly compte: string; readonly portee: Portee } | { readonly panne: string } | null> {
  const nomme = args && typeof args === 'object' ? (args as { project?: unknown }).project : undefined;
  if (!courriel || !estUneAttache(nomme)) return null;
  const p = await d.proprietaireDe(nomme);
  if (!p.lu) return { panne: p.pourquoi };
  if (!p.valeur || p.valeur === compte) return null;
  const droits = await d.lireLesDroits(nomme, courriel);
  if (!droits.lu) return { panne: droits.pourquoi };
  if (!droits.valeur || !droits.valeur.droits.includes('claude')) return null;
  return { compte: droits.valeur.proprietaire, portee: { attache: `commun:${compte}`, projet: nomme, invite: { compte, courriel: courriel.toLowerCase(), droits: droits.valeur.droits } } };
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
const ligne = (x: { attache: string; compte: string; projet: string | null; cree_le: string; invite?: string | null }): Branchement =>
  ({ attache: x.attache, compte: x.compte, projet: x.projet, creeLe: x.cree_le, invite: x.invite ?? null });
const COLONNES = 'attache, compte, projet, cree_le, invite';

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
    async creerPourUnInvite(compte, courriel, projet) {
      const a = lAdresseDeLInvite(courriel);
      if (!a || !estUneAttache(projet)) return { lu: false, pourquoi: 'projet inconnu' };
      const d = await lesDroitsDeLInvite(base as never, projet, a);
      if (!d.lu) return d;
      if (!d.valeur || !d.valeur.droits.includes('claude') || d.valeur.proprietaire === compte) return { lu: false, pourquoi: 'projet inconnu' };
      const r = await base.from('vavi_branchements').insert({ compte, projet, invite: a }).select('attache').single();
      return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: r.data.attache as string };
    },
    async lire(attache) {
      if (!estUneAttache(attache)) return { lu: true, valeur: null };
      const r = await base.from('vavi_branchements').select(COLONNES).eq('attache', attache).maybeSingle();
      return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: r.data ? ligne(r.data) : null };
    },
    async lister(compte) {
      const r = await base.from('vavi_branchements').select(COLONNES).eq('compte', compte).order('cree_le', { ascending: false });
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
