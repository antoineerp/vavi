/**
 * Les résultats d'une app relus en base (`les-resultats.ts`) : ses visites, ses messages, ses ventes confirmées, son
 * démarchage, l'IA de ses agents ce mois-ci, ses indicateurs. Serveur seulement, sous la clé de service.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { lesVisites } from '@/lib/formulaires/sur-supabase';
import { lesDeuxPeriodes, resumerLAudience } from '@/lib/formulaires/l-audience';
import { leCoutDuMois, lireLaConso } from '@/lib/agents/la-conso';
import { schemaDuProjet } from '@/lib/relais/le-schema-d-une-app';
import type { DonneesBrutes } from './les-resultats';

export type Issue<T> = { readonly lu: true; readonly valeur: T } | { readonly lu: false; readonly pourquoi: string };

const compter = async (q: PromiseLike<{ count: number | null; error: { message: string } | null }>): Promise<number> => {
  const r = await q;
  if (r.error) throw new Error(r.error.message);
  return r.count ?? 0;
};

/** Les données de la période (les `jours` derniers jours, jusqu'à aujourd'hui) et de celle d'avant, pour comparer. */
export async function lesDonneesDesResultats(base: SupabaseClient, projet: string, jours: number, maintenant = new Date()): Promise<Issue<DonneesBrutes>> {
  const schema = schemaDuProjet(projet);
  if (!schema) return { lu: false, pourquoi: 'projet inconnu' };
  const aujourdhui = maintenant.toISOString().slice(0, 10);
  const debut = new Date(Date.parse(`${aujourdhui}T00:00:00Z`) - (jours - 1) * 86_400_000).toISOString();
  const avant = new Date(Date.parse(debut) - jours * 86_400_000).toISOString();
  const mois = `${aujourdhui.slice(0, 7)}-01T00:00:00Z`;
  const tete = { count: 'exact' as const, head: true };
  try {
    const [visites, ventes, conso, messages, messagesAvant, prepares, envoyes, ecartes, attente, desinscrits] = await Promise.all([
      lesVisites(base, projet, 2 * jours),
      base.from('vavi_ventes_confirmees').select('devise, montant_centimes, confirmee_le').eq('schema_de_l_app', schema).gte('confirmee_le', avant < mois ? avant : mois).limit(20_000)
        .returns<{ devise: string; montant_centimes: number; confirmee_le: string }[]>(),
      base.rpc('vavi_conso_des_agents', { p_projet: projet }),
      compter(base.from('vavi_messages').select('id', tete).eq('projet', projet).eq('statut', 'recu').gte('cree_le', debut)),
      compter(base.from('vavi_messages').select('id', tete).eq('projet', projet).eq('statut', 'recu').gte('cree_le', avant).lt('cree_le', debut)),
      compter(base.from('vavi_a_valider').select('id', tete).eq('projet', projet).gte('cree_le', debut)),
      compter(base.from('vavi_a_valider').select('id', tete).eq('projet', projet).eq('etat', 'envoye').gte('traite_le', debut)),
      compter(base.from('vavi_a_valider').select('id', tete).eq('projet', projet).eq('etat', 'ecarte').gte('traite_le', debut)),
      compter(base.from('vavi_a_valider').select('id', tete).eq('projet', projet).eq('etat', 'a_valider')),
      compter(base.from('vavi_opposition').select('adresse', tete).eq('projet', projet).gte('depuis', debut)),
    ]);
    if (!visites.lu) return visites;
    if (ventes.error) return { lu: false, pourquoi: ventes.error.message };
    const periodes = lesDeuxPeriodes(visites.valeur, jours, aujourdhui);
    const v = ventes.data ?? [];
    const parDevise = new Map<string, { nombre: number; centimes: number }>();
    for (const x of v.filter((y) => y.confirmee_le >= debut)) {
      const d = parDevise.get(x.devise) ?? { nombre: 0, centimes: 0 };
      parDevise.set(x.devise, { nombre: d.nombre + 1, centimes: d.centimes + x.montant_centimes });
    }
    const c = conso.error ? null : lireLaConso(conso.data);
    return {
      lu: true,
      valeur: {
        visites: periodes.actuelle.length, visitesAvant: periodes.precedente.length,
        messages, messagesAvant,
        ventes: [...parDevise.entries()].map(([devise, x]) => ({ devise: devise.toUpperCase(), ...x })),
        ventesAvant: v.filter((y) => y.confirmee_le >= avant && y.confirmee_le < debut).length,
        campagnes: resumerLAudience(periodes.actuelle).campagnes,
        demarchage: { prepares, envoyes, ecartes, attente, desinscrits },
        coutDuMois: c?.lu ? leCoutDuMois(c.valeur) : null,
        ventesDuMois: v.filter((y) => y.confirmee_le >= mois).length,
      },
    };
  } catch (x) {
    return { lu: false, pourquoi: String((x as Error)?.message ?? x) };
  }
}

/** Les indicateurs d'app.json, calculés par la base de l'app (`analyser()`) ; `null` : l'app n'en déclare pas. */
export async function lesIndicateursCalcules(base: SupabaseClient, projet: string): Promise<Issue<Readonly<Record<string, unknown>> | null>> {
  const schema = schemaDuProjet(projet);
  if (!schema) return { lu: false, pourquoi: 'projet inconnu' };
  const r = await base.rpc('vavi_console_les_indicateurs', { p_schema: schema });
  if (r.error) return { lu: false, pourquoi: r.error.message };
  const d = r.data as unknown;
  return { lu: true, valeur: d && typeof d === 'object' && !Array.isArray(d) ? d as Record<string, unknown> : null };
}
