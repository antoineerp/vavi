/**
 * LA MARQUE D'UNE AGENCE (Antoine, 30/11 : la marque blanche pour les freelances) — le nom qu'un compte à l'offre Agence
 * donne à sa console : ses clients invités (`les-invites.ts`) le voient à la place de « vavi » dans leurs écrans, et dans
 * le courriel qui les invite. Sans offre Agence en cours, rien ne change : vavi reste nommé.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

type Issue<T> = { readonly lu: true; readonly valeur: T } | { readonly lu: false; readonly pourquoi: string };

export const LONGUEUR_D_UNE_MARQUE = 60;

/** PURE — le nom tapé, propre (espaces réduits, sans balise ni retour), ou `null` : vide ou illisible. */
export function leNomDeLaMarque(brut: unknown): string | null {
  const n = String(brut ?? '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim();
  return n && n.length <= LONGUEUR_D_UNE_MARQUE ? n : null;
}

/** PURE — la marque se montre tant que l'offre Agence est en cours (payée, en grâce ou offerte). */
export const laMarqueSeMontre = (e: { readonly etat: string; readonly offre?: string }): boolean => (e.etat === 'actif' || e.etat === 'grace') && e.offre === 'agence';

export const CHEMIN_DE_LA_MIGRATION_DES_MARQUES = 'supabase/migrations/20261130150000_les_marques.sql';
export const SQL_DES_MARQUES = String.raw`
CREATE TABLE IF NOT EXISTS public.vavi_marques (
  compte UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nom TEXT NOT NULL CHECK (char_length(nom) BETWEEN 1 AND ${LONGUEUR_D_UNE_MARQUE} AND nom !~ '[<>]'),
  modifie_le TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.vavi_marques ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_marques FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vavi_marques TO service_role;
`;

/** PURE — le texte de la migration. */
export function laMigrationDesMarques(): string {
  return ['-- LES MARQUES DES AGENCES — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/projets/la-marque.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script.', SQL_DES_MARQUES.trim(), ''].join('\n');
}

type Base = Pick<SupabaseClient, 'from'>;

export async function laMarque(base: Base, compte: string): Promise<Issue<string | null>> {
  const r = await base.from('vavi_marques').select('nom').eq('compte', compte).maybeSingle<{ nom: string }>();
  return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: r.data?.nom ?? null };
}

/** Pose le nom, ou le retire (`null`). */
export async function poserLaMarque(base: Base, compte: string, nom: string | null): Promise<Issue<true>> {
  const r = nom === null ? await base.from('vavi_marques').delete().eq('compte', compte)
    : await base.from('vavi_marques').upsert({ compte, nom, modifie_le: new Date().toISOString() });
  return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: true };
}
