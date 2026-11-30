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

/** PURE — le texte de la migration. */
export function laMigrationDesInvites(): string {
  return ['-- LES INVITÉS D\'UN PROJET — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/projets/les-invites.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script.', SQL_DES_INVITES.trim(), ''].join('\n');
}

type Base = Pick<SupabaseClient, 'from'>;

/** Les adresses invitées d'un projet (le propriétaire les voit). */
export async function lesInvites(base: Base, projet: string): Promise<Issue<readonly string[]>> {
  const r = await base.from('vavi_invites').select('courriel').eq('projet', projet).order('invite_le').returns<{ courriel: string }[]>();
  return r.error ? { lu: false, pourquoi: r.error.message } : lu(r.data.map((x) => x.courriel));
}

/** Invite une adresse ; `false` : le projet a déjà tous ses invités. Inviter deux fois la même ne change rien. */
export async function inviter(base: Base, projet: string, courriel: string): Promise<Issue<boolean>> {
  const deja = await lesInvites(base, projet);
  if (!deja.lu) return deja;
  if (deja.valeur.includes(courriel)) return lu(true);
  if (deja.valeur.length >= INVITES_PAR_PROJET) return lu(false);
  const r = await base.from('vavi_invites').insert({ projet, courriel });
  return r.error ? { lu: false, pourquoi: r.error.message } : lu(true);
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

export interface ProjetPartage { readonly id: string; readonly nom: string }

/** Les projets où cette adresse est invitée (« Projets partagés avec vous »). */
export async function lesProjetsPartages(base: Base, courriel: string): Promise<Issue<readonly ProjetPartage[]>> {
  const a = lAdresseDeLInvite(courriel);
  if (!a) return lu([]);
  const i = await base.from('vavi_invites').select('projet').eq('courriel', a).limit(200).returns<{ projet: string }[]>();
  if (i.error) return { lu: false, pourquoi: i.error.message };
  if (i.data.length === 0) return lu([]);
  const p = await base.from('vavi_projets').select('id, nom').in('id', i.data.map((x) => x.projet)).is('supprime_le', null).order('nom').returns<ProjetPartage[]>();
  return p.error ? { lu: false, pourquoi: p.error.message } : lu(p.data);
}
