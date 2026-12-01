/**
 * POST /api/agents/<projet>/webhook/<agent> — un logiciel du propriétaire (son n8n, Make, Zapier) réveille un agent au
 * réveil `webhook` de la version publiée (`lib/agents/l-appel-entrant.ts`). La clé des appels entrants de l'app
 * (`Authorization: Bearer …`) ouvre ; le corps devient `ctx.declencheur.donnees` ; la course entre dans la file, comme un
 * appel reçu au téléphone, et l'agent tourne pour le propriétaire. Répond tout de suite 202, sans attendre l'agent.
 */
import { reponse, lesSecretsDuProjet } from '@/app/_partage/les-capacites-reelles';
import { clientDeService } from '@/lib/supabase/service';
import { schemaDuProjet } from '@/lib/relais/le-schema-d-une-app';
import { COURSES } from '@/lib/agents/le-sql-des-agents';
import { adresseDeLaPlateforme } from '@/lib/mcp/l-adresse';
import { APPELS_ENTRANTS_PAR_JOUR, laCleEstBonne, laCleRecue, lireLAppel, OCTETS_D_UN_APPEL, SECRET_DES_APPELS_ENTRANTS } from '@/lib/agents/l-appel-entrant';

export const dynamic = 'force-dynamic';

const NOM = /^[a-z][a-z0-9_]{0,62}$/;

export async function POST(requete: Request, { params }: { params: Promise<{ projet: string; agent: string }> }) {
  const { projet, agent } = await params;
  if (!schemaDuProjet(projet) || !NOM.test(agent)) return reponse(404, { error: 'unknown address' });
  const base = clientDeService();
  const v = await base.from('vavi_agents_reveils').select('reveil').eq('projet', projet).eq('agent', agent).maybeSingle<{ reveil: { type?: string } }>();
  if (v.error) return reponse(503, { error: 'vavi is unavailable, try again in a minute' });
  if (v.data?.reveil?.type !== 'webhook') return reponse(404, { error: 'no agent of the published version receives calls at this address', detail: 'declare it with reveil { "type": "webhook" }, then publish' });
  const cle = await lesSecretsDuProjet(projet)(SECRET_DES_APPELS_ENTRANTS);
  if (!cle.lu) return reponse(503, { error: 'vavi is unavailable, try again in a minute' });
  if (!cle.valeur) return reponse(401, { error: 'this app has no incoming key yet', detail: 'the owner creates it in the vavi console, screen Agents' });
  if (!laCleEstBonne(cle.valeur, laCleRecue(requete.headers))) return reponse(401, { error: 'wrong or missing key', detail: 'send the header Authorization: Bearer <the key shown in the vavi console, screen Agents>' });
  const [pause, attente] = await Promise.all([
    base.from('vavi_agents_reglages').select('en_pause').eq('projet', projet).eq('agent', agent).maybeSingle<{ en_pause: boolean }>(),
    base.from('vavi_agents_courses').select('id', { count: 'exact', head: true }).eq('projet', projet).eq('agent', agent).is('fini_le', null),
  ]);
  if (pause.error || attente.error) return reponse(503, { error: 'vavi is unavailable, try again in a minute' });
  if (pause.data?.en_pause) return reponse(409, { error: 'the owner paused this agent in the vavi console (Agents): the call is not kept' });
  if ((attente.count ?? 0) >= COURSES.enAttenteParAgent) return reponse(429, { error: `${COURSES.enAttenteParAgent} calls already wait for this agent`, detail: 'slow down, try again in a few minutes' });
  const longueur = Number(requete.headers.get('content-length') ?? 0);
  if (longueur > OCTETS_D_UN_APPEL) return reponse(413, { error: `the body is over ${OCTETS_D_UN_APPEL / 1024} KB` });
  const recu = lireLAppel(await requete.text().catch(() => ''), requete.headers.get('content-type'));
  if (!recu.lu) return reponse(recu.statut, { error: recu.pourquoi });
  const plafond = await base.rpc('vavi_plafond', { p_cle: `webhook:${projet}:${agent}`, p_fenetre_s: 86_400, p_max: APPELS_ENTRANTS_PAR_JOUR });
  if (plafond.error) return reponse(503, { error: 'vavi is unavailable, try again in a minute' });
  if (plafond.data !== true) return reponse(429, { error: `the cap of ${APPELS_ENTRANTS_PAR_JOUR} calls a day for this agent is reached`, detail: 'try again tomorrow' });
  const course = await base.from('vavi_agents_courses').insert({ projet, agent, declencheur: { type: 'webhook', donnees: recu.donnees, recu_le: new Date().toISOString() } })
    .select('id').maybeSingle<{ id: number }>();
  if (course.error) {
    console.error(`[webhook] ${projet.slice(0, 8)} ${agent} course non posée : ${course.error.message}`);
    return reponse(503, { error: 'the call could not be queued, try again in a minute' });
  }
  void fetch(`${adresseDeLaPlateforme()}/api/agents/tic`, { method: 'POST' }).catch(() => undefined);
  console.log(`[webhook] ${projet.slice(0, 8)} ${agent} : course ${course.data?.id ?? '?'} en file`);
  return reponse(202, { received: true, run: course.data?.id ?? null });
}
