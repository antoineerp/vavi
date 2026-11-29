/**
 * LA FILE « À VALIDER » — un agent prépare un message (`ctx.courriel.preparer`, `ctx.sms.preparer`) ; le propriétaire le
 * relit, le corrige, l'envoie ou l'écarte dans la console. C'est la règle d'un premier contact (Antoine, 29/11 : aucun
 * envoi de démarchage qui part seul) : l'IA écrit, une personne décide.
 *
 * `apres` : la ligne de l'app à changer quand le message part (un prospect qui passe à « contacté », la date de la
 * relance) ; la console l'écrit comme une saisie du propriétaire, relue à la déclaration de la table.
 *
 * Neuf dans vavi (Antoine, 29/11). Remplace, pour l'app « Prospects vavi », le lien `mailto:` et le bouton « Je l'ai
 * envoyé » qu'il fallait écrire dans chaque app.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { lireLEnvoi } from '@/lib/capacites/le-courriel';
import { lireLeSms } from '@/lib/capacites/le-sms';

export type Issue<T> = { readonly lu: true; readonly valeur: T } | { readonly lu: false; readonly pourquoi: string };

/** Au plus tant de messages en attente par app : un agent qui boucle ne remplit pas la console. */
export const EN_ATTENTE_AU_PLUS = 500;

const IDENTIFIANT = /^[a-z][a-z0-9_]{0,62}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface Apres { readonly table: string; readonly id: string; readonly valeurs: Readonly<Record<string, string | number | boolean | null>> }
export interface Preparation { readonly canal: 'courriel' | 'sms'; readonly a: string; readonly sujet: string | null; readonly texte: string; readonly apres: Apres | null }

const objet = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Ce que l'agent prépare, relu. PUR. UN destinataire : chaque message se relit pour la personne à qui il parle. */
export function lireLaPreparation(canal: 'courriel' | 'sms', a: Record<string, unknown>): Issue<Preparation> {
  if (Array.isArray(a.a)) return { lu: false, pourquoi: `${canal}.preparer: one recipient per message (\`a\` is one address); prepare one message per person` };
  let base: { a: string; sujet: string | null; texte: string };
  if (canal === 'courriel') {
    const e = lireLEnvoi({ to: a.a, subject: a.sujet, text: a.texte });
    if (!e.lu) return { lu: false, pourquoi: `courriel.preparer: ${e.pourquoi}` };
    base = { a: e.valeur.a[0]!, sujet: e.valeur.sujet, texte: e.valeur.texte };
  } else {
    const s = lireLeSms({ to: a.a, body: a.texte });
    if (!s.lu) return { lu: false, pourquoi: `sms.preparer: ${s.pourquoi}` };
    base = { a: s.valeur.a, sujet: null, texte: s.valeur.texte };
  }
  if (a.apres === undefined || a.apres === null) return { lu: true, valeur: { canal, ...base, apres: null } };
  const x = a.apres;
  if (!objet(x) || typeof x.table !== 'string' || !IDENTIFIANT.test(x.table) || typeof x.id !== 'string' || !UUID.test(x.id) || !objet(x.valeurs))
    return { lu: false, pourquoi: `${canal}.preparer: \`apres\` is { table, id, valeurs }: the row of the app to change when the owner sends the message` };
  const valeurs: Record<string, string | number | boolean | null> = {};
  for (const [k, v] of Object.entries(x.valeurs)) {
    if (!IDENTIFIANT.test(k)) return { lu: false, pourquoi: `${canal}.preparer: \`apres.valeurs\`: « ${k.slice(0, 40)} » is not a column name` };
    if (v !== null && !['string', 'number', 'boolean'].includes(typeof v)) return { lu: false, pourquoi: `${canal}.preparer: \`apres.valeurs.${k}\` is a text, a number, a boolean or null` };
    valeurs[k] = v as string | number | boolean | null;
  }
  if (Object.keys(valeurs).length === 0) return { lu: false, pourquoi: `${canal}.preparer: \`apres.valeurs\` names at least one column` };
  return { lu: true, valeur: { canal, ...base, apres: { table: x.table, id: x.id.toLowerCase(), valeurs } } };
}

export interface MessageAValider extends Preparation {
  readonly id: string; readonly agent: string; readonly etat: 'a_valider' | 'envoye' | 'ecarte' | 'refuse';
  readonly detail: string | null; readonly cree_le: string; readonly traite_le: string | null;
}

/** Range le message dans la file ; refusé quand la file de l'app est pleine. */
export async function ranger(base: SupabaseClient, projet: string, agent: string, p: Preparation): Promise<Issue<string>> {
  const n = await base.from('vavi_a_valider').select('id', { count: 'exact', head: true }).eq('projet', projet).eq('etat', 'a_valider');
  if (n.error) return { lu: false, pourquoi: `the database did not answer (${n.error.message})` };
  if ((n.count ?? 0) >= EN_ATTENTE_AU_PLUS) return { lu: false, pourquoi: `${EN_ATTENTE_AU_PLUS} messages already wait for the owner (console « À valider »): prepare more once they are sent or set aside` };
  const r = await base.from('vavi_a_valider').insert({ projet, agent, canal: p.canal, a: p.a, sujet: p.sujet, texte: p.texte, apres: p.apres }).select('id').single<{ id: string }>();
  return r.error ? { lu: false, pourquoi: `the database did not answer (${r.error.message})` } : { lu: true, valeur: r.data.id };
}

export async function lesMessages(base: SupabaseClient, projet: string, etat: 'a_valider' | 'traites', limite = 100): Promise<Issue<readonly MessageAValider[]>> {
  let q = base.from('vavi_a_valider').select('id, agent, canal, a, sujet, texte, apres, etat, detail, cree_le, traite_le').eq('projet', projet);
  q = etat === 'a_valider' ? q.eq('etat', 'a_valider').order('cree_le', { ascending: true }) : q.neq('etat', 'a_valider').order('traite_le', { ascending: false });
  const r = await q.limit(limite).returns<MessageAValider[]>();
  return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: r.data ?? [] };
}

export async function leMessage(base: SupabaseClient, projet: string, id: string): Promise<Issue<MessageAValider | null>> {
  const r = await base.from('vavi_a_valider').select('id, agent, canal, a, sujet, texte, apres, etat, detail, cree_le, traite_le').eq('projet', projet).eq('id', id).maybeSingle<MessageAValider>();
  return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: r.data ?? null };
}

/** Le message traité : seulement s'il attendait encore (deux clics ne l'envoient pas deux fois). `false` : déjà traité. */
export async function prendre(base: SupabaseClient, projet: string, id: string): Promise<Issue<boolean>> {
  const r = await base.from('vavi_a_valider').update({ etat: 'refuse', detail: 'en cours d’envoi', traite_le: new Date().toISOString() })
    .eq('projet', projet).eq('id', id).eq('etat', 'a_valider').select('id').returns<{ id: string }[]>();
  return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: (r.data ?? []).length === 1 };
}

export async function marquer(base: SupabaseClient, projet: string, id: string, etat: 'envoye' | 'ecarte' | 'refuse' | 'a_valider', detail: string | null, modif?: { sujet: string | null; texte: string }): Promise<Issue<null>> {
  const r = await base.from('vavi_a_valider').update({ etat, detail, traite_le: etat === 'a_valider' ? null : new Date().toISOString(), ...(modif ?? {}) }).eq('projet', projet).eq('id', id);
  return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: null };
}
