/**
 * LES DISPONIBILITÉS DANS LA CONSOLE (Antoine, 08/12) — ce que le propriétaire change lui-même, sans modèle, dans sa base :
 * les horaires d'ouverture (de toutes les ressources, ou d'une seule) et les fermetures (congés, travaux, une chambre hors
 * service). Par la porte de la plateforme (`plateforme_pour`, sa marque), au nom du propriétaire ; la base les tient
 * (`lib/backend/pipeline/les-disponibilites-en-base.ts`).
 *
 * Ce qu'il remplace : rien ; le propriétaire créait une fausse réservation pour fermer un jour.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { plateformePour } from '@/lib/relais/agir-pour-un-compte';
import { horairesLus, JOURS, uneHeure, type Horaires, type Jour } from '@/lib/backend/app/les-disponibilites';
import type { Issue } from './le-format-ical';

export interface HorairesTenus { readonly ressource: string; readonly horaires: Horaires | null; readonly par: 'declaration' | 'console' }
export interface FermetureTenue { readonly id: number; readonly ressource: string | null; readonly debut: string; readonly fin: string; readonly motif: string | null }
export interface LesDisponibilitesTenues { readonly horaires: readonly HorairesTenus[]; readonly fermetures: readonly FermetureTenue[] }

/** Une base posée avant le 08/12 n'a pas encore ces fonctions : la console la repose, puis réessaie. */
export const ABSENTE = /does not exist|introuvable|not find|42883/i;

type Porte = { readonly base: SupabaseClient; readonly proprietaire: string; readonly schema: string; readonly table: string };
const appeler = async <T>(p: Porte, fonction: string, args: Record<string, unknown>): Promise<Issue<T>> => {
  const r = await plateformePour(p.base, p.proprietaire, p.schema, `${p.table}_${fonction}`, args);
  return r.lu ? { lu: true, valeur: r.valeur as T } : { lu: false, pourquoi: r.pourquoi };
};

export const lesDisponibilitesTenues = (p: Porte) => appeler<LesDisponibilitesTenues>(p, 'disponibilites', {});
/** Des horaires `null` : toujours ouvert pour toutes ; pour une ressource, elle reprend ceux de toutes. */
export const poserLesHoraires = (p: Porte, ressource: string, horaires: Horaires | null) => appeler<boolean>(p, 'horaires', { p_ressource: ressource, p_horaires: horaires });
export const fermer = (p: Porte, f: { ressource: string | null; debut: string; fin: string; motif: string }) =>
  appeler<number>(p, 'fermer', { p_ressource: f.ressource ?? '', p_debut: f.debut, p_fin: f.fin, p_motif: f.motif });
export const rouvrir = (p: Porte, id: number) => appeler<boolean>(p, 'rouvrir', { p_id: id });

/** PURE — l'instant (ISO) du minuit d'un jour AAAA-MM-JJ dans un fuseau. */
export function minuitA(jour: string, fuseau: string): string {
  const naif = Date.parse(`${jour}T00:00:00Z`);
  const ecart = (ms: number): number => {
    const x = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: fuseau, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(new Date(ms)).map((e) => [e.type, e.value]));
    return Date.UTC(+x.year!, +x.month! - 1, +x.day!, +x.hour!, +x.minute!) - ms;
  };
  return new Date(naif - ecart(naif - ecart(naif))).toISOString();
}

/** PURE — un jour écrit « 09:00-12:00, 14:00-18:00 » (ou « 9h-12h ») en plages ; vide : fermé. */
export function lesPlagesEcrites(texte: string): (readonly [string, string])[] | null {
  const t = texte.trim();
  if (!t) return [];
  const plages = t.split(/[,;/]|\bet\b/).map((x) => x.trim()).filter(Boolean).map((x) => x.split(/\s*[-–à]\s*/));
  if (plages.some((x) => x.length !== 2)) return null;
  return plages.map(([a, b]) => [String(uneHeure(a)), String(uneHeure(b))] as const);
}

/** PURE — les sept champs d'un formulaire (`lun` … `dim`) en horaires relus, ou ce qui ne va pas. */
export function lesHorairesDuFormulaire(champs: (j: Jour) => string): { lu: true; valeur: Horaires } | { lu: false; pourquoi: string } {
  const brut: Record<string, unknown> = {};
  for (const j of JOURS) {
    const p = lesPlagesEcrites(champs(j));
    if (p === null) return { lu: false, pourquoi: `${j} : écrivez des plages comme 09:00-12:00, 14:00-18:00` };
    if (p.length) brut[j] = p;
  }
  return horairesLus(brut);
}

/** PURE — des horaires en texte, un jour (pour remplir le formulaire). */
export const enTexte = (h: Horaires | null, j: Jour): string => (h?.[j] ?? []).map(([a, b]) => `${a}-${b}`).join(', ');
