/** L'agent SEO branché sur la base de la plateforme (clé de service). Serveur seulement. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { lireUnReleve, type Releve } from './le-releve';
import type { Proposition } from './les-propositions';

export interface PropositionGardee { readonly id: string; readonly semaine: string; readonly proposition: Proposition; readonly etat: 'a_valider' | 'appliquee' | 'ecartee' | 'remplacee'; readonly creeLe: string; readonly decideLe: string | null }

/** Relue telle que gardée ; ce qui ne se lit pas est laissé. PUR. */
export function lireUneProposition(x: Record<string, unknown>): PropositionGardee | null {
  const p = x.proposition as Proposition | null;
  if (!p || (p.genre !== 'referencement' && p.genre !== 'claude') || typeof p.page !== 'string') return null;
  if (p.genre === 'referencement' && (!p.apres || typeof p.apres.titre !== 'string' || typeof p.apres.description !== 'string')) return null;
  if (p.genre === 'claude' && typeof p.demande !== 'string') return null;
  return { id: String(x.id), semaine: String(x.semaine), proposition: p, etat: x.etat as PropositionGardee['etat'], creeLe: String(x.cree_le), decideLe: (x.decide_le as string | null) ?? null };
}

/** L'agent est-il voulu pour ce projet ? Sans réglage : oui. `null` : la base n'a pas répondu. */
export async function lAgentEstActif(base: SupabaseClient, projet: string): Promise<boolean | null> {
  const r = await base.from('vavi_seo_reglages').select('actif').eq('projet', projet).maybeSingle<{ actif: boolean }>();
  return r.error ? null : r.data?.actif ?? true;
}

export async function reglerLAgent(base: SupabaseClient, projet: string, actif: boolean): Promise<boolean> {
  const r = await base.from('vavi_seo_reglages').upsert({ projet, actif, change_le: new Date().toISOString() });
  return !r.error;
}

export async function lesProjetsSansAgent(base: SupabaseClient): Promise<ReadonlySet<string> | null> {
  const r = await base.from('vavi_seo_reglages').select('projet').eq('actif', false).returns<{ projet: string }[]>();
  return r.error ? null : new Set(r.data.map((x) => x.projet));
}

export interface ReleveGarde { readonly releve: Releve; readonly resume: string | null; readonly jetons: number; readonly faitLe: string }

/** Les derniers relevés, du plus récent au plus ancien ; `null` : la base n'a pas répondu. */
export async function lesReleves(base: SupabaseClient, projet: string, combien: number): Promise<readonly ReleveGarde[] | null> {
  const r = await base.from('vavi_seo_releves').select('releve, resume, jetons, fait_le').eq('projet', projet).order('semaine', { ascending: false }).limit(combien);
  if (r.error) return null;
  return (r.data as Record<string, unknown>[]).flatMap((x) => {
    const releve = lireUnReleve(x.releve);
    return releve ? [{ releve, resume: (x.resume as string | null) ?? null, jetons: Number(x.jetons) || 0, faitLe: String(x.fait_le) }] : [];
  });
}

/** Le relevé d'avant la semaine donnée. */
export async function leReleveDAvant(base: SupabaseClient, projet: string, semaine: string): Promise<Releve | null> {
  const r = await base.from('vavi_seo_releves').select('releve').eq('projet', projet).lt('semaine', semaine).order('semaine', { ascending: false }).limit(1).maybeSingle<{ releve: unknown }>();
  return r.error || !r.data ? null : lireUnReleve(r.data.releve);
}

/** Une semaine, un relevé : relancé, il remplace celui de la semaine. */
export async function garderLeReleve(base: SupabaseClient, projet: string, r: Releve, resume: string | null, jetons: number): Promise<boolean> {
  const x = await base.from('vavi_seo_releves').upsert({ projet, semaine: r.semaine, releve: r, resume, jetons, fait_le: new Date().toISOString() });
  return !x.error;
}

export async function lesPropositions(base: SupabaseClient, projet: string, etats: readonly PropositionGardee['etat'][], combien = 50): Promise<readonly PropositionGardee[] | null> {
  const r = await base.from('vavi_seo_propositions').select('id, semaine, proposition, etat, cree_le, decide_le').eq('projet', projet).in('etat', [...etats])
    .order('cree_le', { ascending: false }).limit(combien);
  return r.error ? null : (r.data as Record<string, unknown>[]).flatMap((x) => { const p = lireUneProposition(x); return p ? [p] : []; });
}

/** Les nouvelles propositions ; une plus ancienne, du même genre et pour la même page, encore à valider, est « remplacée ». */
export async function garderLesPropositions(base: SupabaseClient, projet: string, semaine: string, ps: readonly Proposition[]): Promise<boolean> {
  for (const genre of ['referencement', 'claude'] as const) {
    const pages = ps.filter((p) => p.genre === genre).map((p) => p.page);
    if (pages.length === 0) continue;
    const r = await base.from('vavi_seo_propositions').update({ etat: 'remplacee', decide_le: new Date().toISOString() })
      .eq('projet', projet).eq('etat', 'a_valider').eq('genre', genre).in('page', pages);
    if (r.error) return false;
  }
  const x = await base.from('vavi_seo_propositions').insert(ps.map((p) => ({ projet, semaine, genre: p.genre, page: p.page, proposition: p })));
  return !x.error;
}

/** Une proposition encore à valider, de CE projet ; `null` : absente ou déjà décidée. */
export async function laPropositionAValider(base: SupabaseClient, projet: string, id: string): Promise<PropositionGardee | null> {
  const r = await base.from('vavi_seo_propositions').select('id, semaine, proposition, etat, cree_le, decide_le').eq('projet', projet).eq('id', id).eq('etat', 'a_valider').maybeSingle();
  return r.error || !r.data ? null : lireUneProposition(r.data as Record<string, unknown>);
}

export async function deciderUneProposition(base: SupabaseClient, projet: string, id: string, etat: 'appliquee' | 'ecartee'): Promise<boolean> {
  const r = await base.from('vavi_seo_propositions').update({ etat, decide_le: new Date().toISOString() }).eq('projet', projet).eq('id', id).eq('etat', 'a_valider');
  return !r.error;
}
