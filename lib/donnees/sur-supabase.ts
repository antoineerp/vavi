/**
 * Les données d'une app, lues et écrites par les fonctions de `le-sql-des-donnees.ts` (réservées à la plateforme). Le
 * schéma est celui du projet, que l'appelant a vérifié être au compte. Ne lève pas : `lu: false` dit pourquoi.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

export type Issue<T> = { readonly lu: true; readonly valeur: T } | { readonly lu: false; readonly pourquoi: string };
export type Ligne = Readonly<Record<string, unknown>>;

export type Suppression = { readonly supprimees: number; readonly gardees: number; readonly lot: string | null };
export type LotALaCorbeille = { readonly lot: string; readonly nombre: number; readonly le: string };

export interface LesDonnees {
  lire(schema: string, table: string, o: { readonly cherche?: string; readonly decalage?: number; readonly limite?: number }): Promise<Issue<{ readonly total: number; readonly lignes: readonly Ligne[] }>>;
  ecrire(schema: string, table: string, id: string | null, valeurs: Readonly<Record<string, unknown>>, proprietaire: string, ouverts: readonly string[] | null): Promise<Issue<Ligne | null>>;
  /** Des lignes à la corbeille (30 jours) : les `ids`, ou `toutes` celles que `cherche` trouve ; une ligne à cycle seulement dans ses états ouverts. */
  supprimer(schema: string, table: string, quoi: { readonly ids: readonly string[] } | { readonly toutes: true; readonly cherche?: string }, ouverts: readonly string[] | null): Promise<Issue<Suppression>>;
  /** Un lot de la corbeille rendu à l'app (le nombre de lignes revenues ; 0 : lot inconnu ou expiré). */
  restaurer(schema: string, lot: string): Promise<Issue<number>>;
  /** Les derniers lots encore restaurables d'une table. */
  corbeille(schema: string, table: string): Promise<Issue<readonly LotALaCorbeille[]>>;
  /** Les lignes d'une table à période qui touchent la fenêtre [du, au) (62 jours au plus), triées par leur début. */
  periode(schema: string, table: string, debut: string, fin: string, du: Date, au: Date): Promise<Issue<readonly Ligne[]>>;
}

/**
 * Une fonction de la base que la plateforme appelle et qui n'y est pas encore (sa migration n'est pas collée) : dite par
 * ce mot, que la console traduit, jamais par le message brut de PostgREST (Antoine, 28/11 : le planning affichait
 * « Could not find the function public.vavi_console_periode… »).
 */
export const FONCTION_ABSENTE = 'fonction_absente';
const pourquoi = (e: { code?: string; message: string }, fonction: string): string => {
  if (e.code === 'PGRST202' || e.code === '42883' || /could not find the function/i.test(e.message)) {
    console.error(`[donnees] la fonction ${fonction} manque en base : sa migration est à coller`);
    return FONCTION_ABSENTE;
  }
  return enMots(e);
};

/**
 * PURE — un refus de la base, en mots, jamais le message anglais de PostgreSQL : ce que vavi lève lui-même (une règle,
 * une période prise) reste tel quel ; le reste se dit par son code, la colonne nommée quand il y en a une.
 */
export function enMots(e: { code?: string; message: string }): string {
  const m = e.message ?? '';
  if (m.startsWith('règle : ') || e.code === '23P01' || e.code === 'P0001' || e.code === '22023') return m;
  const colonne = /column "([^"]+)"/.exec(m)?.[1];
  switch (e.code) {
    case '23502': return colonne ? `le champ « ${colonne} » doit être rempli` : 'un champ obligatoire est vide';
    case '23505': return 'cette valeur existe déjà';
    case '23503': return 'la ligne liée n’existe pas, ou plus';
    case '23514': return 'une valeur n’est pas acceptée (hors des choix ou des limites permis)';
    case '22P02': case '22007': case '22008': return 'une valeur n’a pas la bonne forme (un nombre, une date)';
    case '22003': return 'un nombre est trop grand';
    case '42501': return 'ce geste n’est pas permis';
    default: return /^[\x20-\x7e]*$/.test(m) ? `la base a refusé (code ${e.code ?? 'inconnu'})` : m;
  }
}

export function donneesSurSupabase(base: SupabaseClient): LesDonnees {
  return {
    async lire(schema, table, o) {
      const r = await base.rpc('vavi_console_lire', { p_schema: schema, p_table: table, p_cherche: o.cherche ?? null, p_decalage: o.decalage ?? 0, p_limite: o.limite ?? 50 });
      if (r.error) return { lu: false, pourquoi: pourquoi(r.error, 'vavi_console_lire') };
      const d = r.data as { total: number; lignes: Ligne[] };
      return { lu: true, valeur: { total: Number(d.total), lignes: d.lignes } };
    },
    async ecrire(schema, table, id, valeurs, proprietaire, ouverts) {
      const r = await base.rpc('vavi_console_ecrire', { p_schema: schema, p_table: table, p_id: id, p_valeurs: valeurs, p_proprietaire: proprietaire, p_ouverts: ouverts });
      return r.error ? { lu: false, pourquoi: pourquoi(r.error, 'vavi_console_ecrire') } : { lu: true, valeur: (r.data as Ligne | null) ?? null };
    },
    async supprimer(schema, table, quoi, ouverts) {
      const r = await base.rpc('vavi_console_supprimer_lignes', { p_schema: schema, p_table: table, p_ids: 'ids' in quoi ? quoi.ids : null,
        p_toutes: 'toutes' in quoi, p_cherche: 'toutes' in quoi ? (quoi.cherche ?? null) : null, p_ouverts: ouverts });
      if (r.error) return { lu: false, pourquoi: pourquoi(r.error, 'vavi_console_supprimer_lignes') };
      const d = r.data as { supprimees: number; gardees: number; lot: string | null };
      return { lu: true, valeur: { supprimees: Number(d.supprimees), gardees: Number(d.gardees), lot: d.lot ?? null } };
    },
    async restaurer(schema, lot) {
      const r = await base.rpc('vavi_console_restaurer_lignes', { p_schema: schema, p_lot: lot });
      return r.error ? { lu: false, pourquoi: pourquoi(r.error, 'vavi_console_restaurer_lignes') } : { lu: true, valeur: Number(r.data ?? 0) };
    },
    async corbeille(schema, table) {
      const r = await base.rpc('vavi_console_corbeille', { p_schema: schema, p_table: table });
      return r.error ? { lu: false, pourquoi: pourquoi(r.error, 'vavi_console_corbeille') } : { lu: true, valeur: (r.data as LotALaCorbeille[] | null) ?? [] };
    },
    async periode(schema, table, debut, fin, du, au) {
      const r = await base.rpc('vavi_console_periode', { p_schema: schema, p_table: table, p_debut: debut, p_fin: fin, p_du: du.toISOString(), p_au: au.toISOString() });
      return r.error ? { lu: false, pourquoi: pourquoi(r.error, 'vavi_console_periode') } : { lu: true, valeur: (r.data as Ligne[] | null) ?? [] };
    },
  };
}
