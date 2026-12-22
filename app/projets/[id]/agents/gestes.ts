'use server';
/**
 * Les gestes de l'écran « Agents » (`lib/agents/la-conso.ts`) : mettre un agent en pause ou le reprendre, poser le plafond
 * de jetons du mois pour toute l'app, lancer maintenant un agent à heure fixe, créer la clé des appels entrants. Chacun vérifie le compte connecté et que le
 * projet est à lui ; les trois premiers servent aussi l'espace du client, à qui en a le droit (07/12).
 */
import { redirect } from 'next/navigation';
import { laConsoleDuGeste, laConsoleDuProjet as laConsoleDUnProjet } from '@/app/_partage/la-console';
import { adresseDeLaPlateforme } from '@/lib/mcp/l-adresse';
import { lirePlafond, TOUTE_L_APP } from '@/lib/agents/la-conso';
import { SECRET_DES_APPELS_ENTRANTS, uneCleNeuve } from '@/lib/agents/l-appel-entrant';
import { scellerUnSecret } from '@/lib/mcp/les-jetons';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const NOM = /^[a-z][a-z0-9_]{0,62}$/;
const retour = (id: string, q: Record<string, string>): never => redirect(`/projets/${id}/agents?${new URLSearchParams(q)}`);

/** Le propriétaire, ou dans l'espace du client la personne qui a le droit `agents` (07/12). */
async function laConsoleDuProjet(id: string) {
  const { c, p } = await laConsoleDuGeste(id, `/projets/${id}/agents`, 'agents');
  if (!p.lu) return retour(id, { erreur: 'panne' });
  return c;
}

/** Le propriétaire seul (la clé des appels entrants se lit en clair : jamais dans l'espace du client). */
async function laConsoleDuProprietaire(id: string) {
  const c = await laConsoleDUnProjet(id, `/projets/${id}/agents`);
  const p = await c.projets.lire(c.compte, id);
  if (!p.lu) return retour(id, { erreur: 'panne' });
  if (!p.valeur) redirect('/projets');
  return c;
}

export async function mettreEnPause(id: string, agent: string, enPause: boolean) {
  if (!ID.test(id) || !NOM.test(agent)) redirect('/projets');
  const c = await laConsoleDuProjet(id);
  const r = await c.base.from('vavi_agents_reglages').upsert({ projet: id, agent, en_pause: enPause, change_le: new Date().toISOString() }, { onConflict: 'projet,agent' });
  if (r.error) return retour(id, { erreur: 'panne' });
  retour(id, { fait: enPause ? 'pause' : 'reprise', agent });
}

export async function poserLePlafond(id: string, formulaire: FormData) {
  if (!ID.test(id)) redirect('/projets');
  const c = await laConsoleDuProjet(id);
  const p = lirePlafond(String(formulaire.get('plafond') ?? '').slice(0, 40));
  if (!p.lu) return retour(id, { erreur: 'mal_forme', detail: p.pourquoi });
  const r = await c.base.from('vavi_agents_reglages').upsert({ projet: id, agent: TOUTE_L_APP, jetons_par_mois: p.valeur, change_le: new Date().toISOString() }, { onConflict: 'projet,agent' });
  if (r.error) return retour(id, { erreur: 'panne' });
  retour(id, { fait: p.valeur === null ? 'sans_plafond' : 'plafond' });
}

/** Un agent à heure fixe de la version publiée, lancé tout de suite : sa course entre dans la file, comme à son heure. */
export async function lancerMaintenant(id: string, agent: string) {
  if (!ID.test(id) || !NOM.test(agent)) redirect('/projets');
  const c = await laConsoleDuProjet(id);
  const v = await c.base.from('vavi_agents_reveils').select('reveil').eq('projet', id).eq('agent', agent).maybeSingle<{ reveil: { type?: string } }>();
  if (v.error) return retour(id, { erreur: 'panne' });
  if (v.data?.reveil?.type !== 'horaire') return retour(id, { erreur: 'pas_publie', agent });
  const r = await c.base.from('vavi_agents_courses').insert({ projet: id, agent, declencheur: { type: 'horaire', a: new Date().toISOString(), console: true } });
  if (r.error) return retour(id, { erreur: 'panne' });
  void fetch(`${adresseDeLaPlateforme()}/api/agents/tic`, { method: 'POST' }).catch(() => undefined);
  retour(id, { fait: 'lance', agent });
}

/**
 * La clé des appels entrants de l'app (01/12, `lib/agents/l-appel-entrant.ts`) : vavi la crée, scellée comme un secret ;
 * la renouveler arrête l'ancienne aussitôt. Elle se lit dans cet écran, jamais dans la conversation.
 */
export async function creerLaCleDesAppels(id: string) {
  if (!ID.test(id)) redirect('/projets');
  const c = await laConsoleDuProprietaire(id);
  const r = await c.projets.poserUnSecret(c.compte, id, SECRET_DES_APPELS_ENTRANTS, scellerUnSecret(id, SECRET_DES_APPELS_ENTRANTS, uneCleNeuve()));
  if (!r.lu) return retour(id, { erreur: 'panne' });
  retour(id, { fait: 'cle' });
}
