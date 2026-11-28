/**
 * LES CALENDRIERS, BRANCHÉS SUR LE RÉEL — une seule source pour la console, le relevé de pg_cron, le paiement et
 * l'adresse servie : les secrets scellés du projet (`vavi_secrets`), la porte de sortie (`fetchSortant`, https vers un
 * hôte public seul), et la base de l'app au nom de son propriétaire (`plateforme_pour`, sous la marque de la plateforme).
 * Le scellement est injecté (`lib/mcp/les-jetons`) : ce module n'en connaît pas la clé.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { leProjetServi } from '@/lib/projets/les-projets';
import { leManifesteStocke } from '@/lib/projets/l-arbre-d-un-projet';
import { schemaDuProjet } from '@/lib/relais/le-schema-d-une-app';
import { plateformePour } from '@/lib/relais/agir-pour-un-compte';
import { fetchSortant } from '@/lib/connecteurs/la-sortie';
import type { Manifeste } from '@/lib/backend/app/manifeste';
import type { Issue } from './le-format-ical';
import { duSecret, estUnCalendrier, FRAIS_AVANT_UN_PAIEMENT_MS, releverUnCalendrier, type CalendrierLu, type DependancesDuReleve } from './les-calendriers';

export type Ouvrir = (projet: string, nom: string, scelle: unknown) => Issue<string>;

/** Les tables qui échangent un calendrier : celles dont les périodes ne se chevauchent pas. PUR. */
export const lesTablesACalendrier = (m: Manifeste): { nom: string; libelle: string; exclusive: boolean; ressource: boolean }[] =>
  m.tables.filter((t) => t.periode?.exclusive).map((t) => ({ nom: t.nom, libelle: t.libelle, exclusive: true, ressource: Boolean(t.periode?.ressource) }));

/** Les calendriers branchés d'un projet, ouverts ; un secret illisible est passé (il est dit dans la console). */
export async function lesCalendriersDuProjet(base: SupabaseClient, projet: string, ouvrir: Ouvrir): Promise<Issue<CalendrierLu[]>> {
  const r = await base.from('vavi_secrets').select('nom, valeur').eq('projet', projet).like('nom', 'CALENDRIER\\_%').returns<{ nom: string; valeur: string }[]>();
  if (r.error) return { lu: false, pourquoi: r.error.message };
  return { lu: true, valeur: r.data.filter((s) => estUnCalendrier(s.nom)).flatMap((s) => {
    const o = ouvrir(projet, s.nom, s.valeur);
    const c = o.lu ? duSecret(s.nom, o.valeur) : null;
    return c ? [c] : [];
  }) };
}

/** Ce que vavi a lu de chaque calendrier, la dernière fois. */
export async function lesDerniersReleves(base: SupabaseClient, projet: string): Promise<Map<string, { releve_le: string; ok: boolean; periodes: number | null; message: string | null }>> {
  const r = await base.from('vavi_calendriers_releves').select('nom, releve_le, ok, periodes, message').eq('projet', projet)
    .returns<{ nom: string; releve_le: string; ok: boolean; periodes: number | null; message: string | null }[]>();
  return new Map((r.data ?? []).map((x) => [x.nom, x]));
}

function lesDependances(base: SupabaseClient, projet: string, proprietaire: string, schema: string): DependancesDuReleve {
  return {
    async lire(adresse) {
      const r = await fetchSortant(adresse, { hotesAutorises: [], toutHotePublic: true, methode: 'GET', entetes: { accept: 'text/calendar, */*' } });
      if (!('statut' in r)) return { lu: false, pourquoi: `the address is refused (${r.raison}: ${r.detail})` };
      return r.ok ? { lu: true, valeur: r.corps } : { lu: false, pourquoi: `the platform answered ${r.statut}` };
    },
    async remplacer(c, periodes) {
      const r = await plateformePour(base, proprietaire, schema, `${c.table}_externes`, { p_source: c.nom, p_ressource: c.ressource ?? '', p_periodes: periodes });
      return r.lu ? { lu: true, valeur: Number(r.valeur) || 0 } : { lu: false, pourquoi: r.pourquoi };
    },
  };
}

/**
 * Relit les calendriers d'un projet (ceux d'une table seulement, avec `table`), et garde l'issue de chacun.
 * `fraisMs` : un calendrier relu il y a moins que cela n'est pas relu.
 */
export async function releverLeProjet(base: SupabaseClient, projet: string, ouvrir: Ouvrir, o: { readonly table?: string; readonly fraisMs?: number } = {}): Promise<Issue<{ calendriers: number; relus: number; echecs: string[] }>> {
  const schema = schemaDuProjet(projet);
  const p = await leProjetServi(base, projet);
  if (!schema || !p.lu || !p.valeur) return { lu: false, pourquoi: 'unknown project' };
  const m = leManifesteStocke(p.valeur.appJson);
  if (!m.lu) return { lu: false, pourquoi: 'app.json does not hold' };
  const tables = new Set(lesTablesACalendrier(m.manifeste).map((t) => t.nom));
  const cs = await lesCalendriersDuProjet(base, projet, ouvrir);
  if (!cs.lu) return cs;
  const derniers = o.fraisMs ? await lesDerniersReleves(base, projet) : new Map();
  const d = lesDependances(base, projet, p.valeur.proprietaire, schema);
  const echecs: string[] = [];
  let relus = 0;
  const concernes = cs.valeur.filter((x) => tables.has(x.table) && (!o.table || x.table === o.table));
  for (const c of concernes) {
    const avant = derniers.get(c.nom);
    if (o.fraisMs && avant?.ok && Date.now() - Date.parse(avant.releve_le) < o.fraisMs) continue;
    const r = await releverUnCalendrier(c, d);
    relus++;
    if (!r.lu) echecs.push(r.pourquoi);
    await base.from('vavi_calendriers_releves').upsert({ projet, nom: c.nom, releve_le: new Date().toISOString(), ok: r.lu, periodes: r.lu ? r.valeur : null, message: r.lu ? null : r.pourquoi.slice(0, 500) });
  }
  return { lu: true, valeur: { calendriers: concernes.length, relus, echecs } };
}

/**
 * Juste avant un paiement : les calendriers des tables vendues sont relus (s'ils ont plus de 2 minutes), puis la base dit
 * si une ligne payée recouvre désormais une période prise ailleurs (`<table>_ailleurs`). Rend la raison du refus, ou `null`.
 */
export async function avantDePayer(base: SupabaseClient, projet: string, ouvrir: Ouvrir, proprietaire: string, schema: string, lignes: readonly { readonly table: string; readonly id: string }[]): Promise<string | null> {
  for (const table of new Set(lignes.map((l) => l.table))) {
    const r = await releverLeProjet(base, projet, ouvrir, { table, fraisMs: FRAIS_AVANT_UN_PAIEMENT_MS });
    if (!r.lu || r.valeur.calendriers === 0) continue;
    for (const l of lignes.filter((x) => x.table === table)) {
      const a = await plateformePour(base, proprietaire, schema, `${table}_ailleurs`, { p_id: l.id });
      // Une table sans période exclusive n'a pas cette fonction : rien à vérifier.
      if (a.lu && a.valeur === true) return 'these dates have just been booked elsewhere';
    }
  }
  return null;
}

/** Un calendrier retiré : ses périodes lues ne prennent plus rien, et son dernier relevé s'efface. */
export async function oublierUnCalendrier(base: SupabaseClient, projet: string, c: CalendrierLu): Promise<Issue<true>> {
  const schema = schemaDuProjet(projet);
  const p = await leProjetServi(base, projet);
  if (!schema || !p.lu || !p.valeur) return { lu: false, pourquoi: 'unknown project' };
  const r = await plateformePour(base, p.valeur.proprietaire, schema, `${c.table}_externes`, { p_source: c.nom, p_ressource: c.ressource ?? '', p_periodes: [] });
  await base.from('vavi_calendriers_releves').delete().eq('projet', projet).eq('nom', c.nom);
  // Une table qui n'a plus de période exclusive n'a plus cette fonction : il n'y a rien à libérer.
  return r.lu || /does not exist|introuvable|not find/i.test(r.pourquoi) ? { lu: true, valeur: true } : { lu: false, pourquoi: r.pourquoi };
}
