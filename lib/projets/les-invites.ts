/**
 * LES INVITÉS D'UN PROJET (Antoine, 30/11 : des freelances qui livrent un site à leur client) — le propriétaire invite une
 * adresse ; la personne qui se connecte à vavi avec cette adresse voit le projet dans « Mes projets » et n'y touche que
 * ses TEXTES et ses IMAGES (« Gérer le contenu »), au nom du propriétaire. Ni publier, ni données, ni réglages, ni Claude.
 * Avant : un projet n'avait que son propriétaire.
 *
 * La table n'est lue que par la plateforme (clé de service) : l'invité ne lit pas qui d'autre est invité.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

type Issue<T> = { readonly lu: true; readonly valeur: T } | { readonly lu: false; readonly pourquoi: string };
const lu = <T>(valeur: T): Issue<T> => ({ lu: true, valeur });

/** Un projet n'a pas plus d'invités que cela (un client, ses associés). */
export const INVITES_PAR_PROJET = 10;

/** PURE — l'adresse en minuscules, ou `null` si elle ne se lit pas. */
export function lAdresseDeLInvite(brut: unknown): string | null {
  const a = String(brut ?? '').trim().toLowerCase();
  return a.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a) ? a : null;
}

export const CHEMIN_DE_LA_MIGRATION_DES_INVITES = 'supabase/migrations/20261130130000_les_invites.sql';
export const SQL_DES_INVITES = String.raw`
CREATE TABLE IF NOT EXISTS public.vavi_invites (
  projet UUID NOT NULL REFERENCES public.vavi_projets(id) ON DELETE CASCADE,
  courriel TEXT NOT NULL CHECK (courriel = lower(courriel) AND courriel ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' AND length(courriel) <= 254),
  invite_le TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (projet, courriel)
);
CREATE INDEX IF NOT EXISTS vavi_invites_par_courriel ON public.vavi_invites (courriel);
ALTER TABLE public.vavi_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_invites FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.vavi_invites TO service_role;
`;

/**
 * CE QUE L'INVITÉ VOIT (Antoine, 30/11 : « le client du freelance ne doit avoir accès qu'à la partie qui le concerne ») —
 * le propriétaire coche, pour chaque invité, les écrans qu'il lui ouvre dans l'espace du client (`/manage` du site,
 * `l-espace-du-client.ts`) : le contenu (textes et photos), les visites, le référencement, la mise en ligne. Avant : le
 * contenu seul, pour tous.
 */
export const DROITS_D_UN_INVITE = ['contenu', 'visites', 'referencement', 'publier', 'messages', 'donnees', 'commandes', 'paiements', 'utilisateurs', 'agents', 'a_valider', 'cles', 'claude'] as const;
export type DroitDUnInvite = (typeof DROITS_D_UN_INVITE)[number];

/** PURE — les droits lus (une liste, un champ de formulaire), sans doublon, dans l'ordre de `DROITS_D_UN_INVITE`. */
export function lesDroitsLus(brut: unknown): readonly DroitDUnInvite[] {
  const lus = new Set((Array.isArray(brut) ? brut : [brut]).map((x) => String(x ?? '')));
  return DROITS_D_UN_INVITE.filter((d) => lus.has(d));
}

export const CHEMIN_DE_LA_MIGRATION_DES_DROITS_DES_INVITES = 'supabase/migrations/20261130160000_les_droits_des_invites.sql';
export const SQL_DES_DROITS_DES_INVITES = String.raw`
ALTER TABLE public.vavi_invites ADD COLUMN IF NOT EXISTS droits TEXT[] NOT NULL DEFAULT '{contenu}'
  CHECK (droits <@ ARRAY['contenu', 'visites', 'referencement', 'publier']::TEXT[]);
-- Réinviter une adresse change ses droits.
GRANT UPDATE (droits) ON public.vavi_invites TO service_role;
`;

/** Les droits élargis (07/12) : la contrainte de la colonne suit `DROITS_D_UN_INVITE`. */
export const CHEMIN_DE_LA_MIGRATION_DES_DROITS_ELARGIS = 'supabase/migrations/20261207140000_les_droits_des_invites_elargis.sql';
export const SQL_DES_DROITS_ELARGIS = String.raw`
ALTER TABLE public.vavi_invites DROP CONSTRAINT IF EXISTS vavi_invites_droits_check;
ALTER TABLE public.vavi_invites ADD CONSTRAINT vavi_invites_droits_check
  CHECK (droits <@ ARRAY['contenu', 'visites', 'referencement', 'publier', 'agents', 'a_valider', 'cles']::TEXT[]);
`;

/** Les droits de la gestion (07/12), tels qu'ils étaient ce jour-là. */
export const CHEMIN_DE_LA_MIGRATION_DES_DROITS_DE_GESTION = 'supabase/migrations/20261207150000_les_droits_de_gestion_des_invites.sql';
export const SQL_DES_DROITS_DE_GESTION = String.raw`
ALTER TABLE public.vavi_invites DROP CONSTRAINT IF EXISTS vavi_invites_droits_check;
ALTER TABLE public.vavi_invites ADD CONSTRAINT vavi_invites_droits_check
  CHECK (droits <@ ARRAY['contenu', 'visites', 'referencement', 'publier', 'messages', 'donnees', 'commandes', 'utilisateurs', 'agents', 'a_valider', 'cles']::TEXT[]);
`;

/**
 * Le droit « Paiements » (Antoine, 09/12) : le client relie SON compte Stripe depuis son espace, à son adresse, sans passer
 * par le prestataire ; l'argent de ses ventes va chez lui. La contrainte de la colonne suit `DROITS_D_UN_INVITE`.
 */
export const CHEMIN_DE_LA_MIGRATION_DU_DROIT_DES_PAIEMENTS = 'supabase/migrations/20261209150000_le_droit_des_paiements_des_invites.sql';
export const SQL_DU_DROIT_DES_PAIEMENTS = String.raw`
ALTER TABLE public.vavi_invites DROP CONSTRAINT IF EXISTS vavi_invites_droits_check;
ALTER TABLE public.vavi_invites ADD CONSTRAINT vavi_invites_droits_check
  CHECK (droits <@ ARRAY['contenu', 'visites', 'referencement', 'publier', 'messages', 'donnees', 'commandes', 'paiements', 'utilisateurs', 'agents', 'a_valider', 'cles']::TEXT[]);
`;

/**
 * Le droit « Claude » (Antoine, 20/12) : l'invité branche vavi à SON compte Claude et y demande lui-même des changements
 * de l'app (`lib/mcp/la-portee.ts`), pas seulement les écrans de son espace. La contrainte de la colonne suit
 * `DROITS_D_UN_INVITE` ; celle des paiements est figée telle qu'elle était le 09/12.
 */
export const SQL_DU_DROIT_CLAUDE = String.raw`
ALTER TABLE public.vavi_invites DROP CONSTRAINT IF EXISTS vavi_invites_droits_check;
ALTER TABLE public.vavi_invites ADD CONSTRAINT vavi_invites_droits_check
  CHECK (droits <@ ARRAY[${DROITS_D_UN_INVITE.map((d) => `'${d}'`).join(', ')}]::TEXT[]);
`;

/** PURE — le texte de la migration du droit des paiements. */
export function laMigrationDuDroitDesPaiements(): string {
  return ['-- LE CLIENT RELIE SON COMPTE STRIPE (09/12) : le droit « paiements » — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/projets/les-invites.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script.', SQL_DU_DROIT_DES_PAIEMENTS.trim(), ''].join('\n');
}

/** PURE — le texte de la migration des droits de gestion. */
export function laMigrationDesDroitsDeGestion(): string {
  return ['-- CE QUE CHAQUE INVITÉ PEUT GÉRER (07/12) : messages, données, commandes, utilisateurs — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/projets/les-invites.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script.', SQL_DES_DROITS_DE_GESTION.trim(), ''].join('\n');
}

/** PURE — le texte de la migration des droits élargis. */
export function laMigrationDesDroitsElargis(): string {
  return ['-- CE QUE CHAQUE INVITÉ PEUT AUSSI FAIRE (07/12) : agents, travail à valider, clés — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/projets/les-invites.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script.', SQL_DES_DROITS_ELARGIS.trim(), ''].join('\n');
}

/** PURE — le texte de la migration des droits. */
export function laMigrationDesDroitsDesInvites(): string {
  return ['-- CE QUE CHAQUE INVITÉ VOIT — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/projets/les-invites.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script.', SQL_DES_DROITS_DES_INVITES.trim(), ''].join('\n');
}

/** PURE — le texte de la migration. */
export function laMigrationDesInvites(): string {
  return ['-- LES INVITÉS D\'UN PROJET — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/projets/les-invites.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script.', SQL_DES_INVITES.trim(), ''].join('\n');
}

type Base = Pick<SupabaseClient, 'from'>;

export interface Invite { readonly courriel: string; readonly droits: readonly DroitDUnInvite[] }

/** Les invités d'un projet et ce que chacun voit (le propriétaire les voit). */
export async function lesInvites(base: Base, projet: string): Promise<Issue<readonly Invite[]>> {
  const r = await base.from('vavi_invites').select('courriel, droits').eq('projet', projet).order('invite_le').returns<{ courriel: string; droits: string[] | null }[]>();
  return r.error ? { lu: false, pourquoi: r.error.message } : lu(r.data.map((x) => ({ courriel: x.courriel, droits: lesDroitsLus(x.droits ?? ['contenu']) })));
}

/**
 * Invite une adresse avec ses droits ; `false` : le projet a déjà tous ses invités. Réinviter la même change ses droits.
 */
export async function inviter(base: Base, projet: string, courriel: string, droits: readonly DroitDUnInvite[] = ['contenu']): Promise<Issue<boolean>> {
  const deja = await lesInvites(base, projet);
  if (!deja.lu) return deja;
  if (deja.valeur.some((x) => x.courriel === courriel)) {
    const r = await base.from('vavi_invites').update({ droits }).eq('projet', projet).eq('courriel', courriel);
    return r.error ? { lu: false, pourquoi: r.error.message } : lu(true);
  }
  if (deja.valeur.length >= INVITES_PAR_PROJET) return lu(false);
  const r = await base.from('vavi_invites').insert({ projet, courriel, droits });
  return r.error ? { lu: false, pourquoi: r.error.message } : lu(true);
}

/** Les droits de cette adresse invitée au projet (hors corbeille) et le propriétaire ; `null` : elle n'y est pas invitée. */
export async function lesDroitsDeLInvite(base: Base, projet: string, courriel: string): Promise<Issue<{ readonly proprietaire: string; readonly droits: readonly DroitDUnInvite[] } | null>> {
  const a = lAdresseDeLInvite(courriel);
  if (!a) return lu(null);
  const i = await base.from('vavi_invites').select('droits').eq('projet', projet).eq('courriel', a).maybeSingle<{ droits: string[] | null }>();
  if (i.error) return { lu: false, pourquoi: i.error.message };
  if (!i.data) return lu(null);
  const p = await base.from('vavi_projets').select('proprietaire').eq('id', projet).is('supprime_le', null).maybeSingle<{ proprietaire: string }>();
  if (p.error) return { lu: false, pourquoi: p.error.message };
  return lu(p.data ? { proprietaire: p.data.proprietaire, droits: lesDroitsLus(i.data.droits ?? ['contenu']) } : null);
}

export async function retirer(base: Base, projet: string, courriel: string): Promise<Issue<true>> {
  const r = await base.from('vavi_invites').delete().eq('projet', projet).eq('courriel', courriel);
  return r.error ? { lu: false, pourquoi: r.error.message } : lu(true);
}

/** Le propriétaire du projet si cette adresse y est invitée (et le projet hors corbeille) ; sinon `null`. */
export async function leProprietaireSiInvite(base: Base, projet: string, courriel: string): Promise<Issue<string | null>> {
  const a = lAdresseDeLInvite(courriel);
  if (!a) return lu(null);
  const i = await base.from('vavi_invites').select('projet').eq('projet', projet).eq('courriel', a).maybeSingle<{ projet: string }>();
  if (i.error) return { lu: false, pourquoi: i.error.message };
  if (!i.data) return lu(null);
  const p = await base.from('vavi_projets').select('proprietaire').eq('id', projet).is('supprime_le', null).maybeSingle<{ proprietaire: string }>();
  return p.error ? { lu: false, pourquoi: p.error.message } : lu(p.data?.proprietaire ?? null);
}

/** `droits` : ce que le propriétaire a ouvert à cette adresse (20/12 : `claude`, le branchement de son propre Claude). */
export interface ProjetPartage { readonly id: string; readonly nom: string; readonly droits: readonly DroitDUnInvite[] }

/** Les projets où cette adresse est invitée (« Projets partagés avec vous »). */
export async function lesProjetsPartages(base: Base, courriel: string): Promise<Issue<readonly ProjetPartage[]>> {
  const a = lAdresseDeLInvite(courriel);
  if (!a) return lu([]);
  const i = await base.from('vavi_invites').select('projet, droits').eq('courriel', a).limit(200).returns<{ projet: string; droits: string[] | null }[]>();
  if (i.error) return { lu: false, pourquoi: i.error.message };
  if (i.data.length === 0) return lu([]);
  const droits = new Map(i.data.map((x) => [x.projet, lesDroitsLus(x.droits ?? ['contenu'])] as const));
  const p = await base.from('vavi_projets').select('id, nom').in('id', i.data.map((x) => x.projet)).is('supprime_le', null).order('nom').returns<{ id: string; nom: string }[]>();
  return p.error ? { lu: false, pourquoi: p.error.message } : lu(p.data.map((x) => ({ ...x, droits: droits.get(x.id) ?? ['contenu'] })));
}
