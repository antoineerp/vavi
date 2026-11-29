/**
 * POST /api/telephone/<projet>/message — Twilio, le message transcrit : l'agent au réveil `appel` est mis en course avec le
 * numéro et le texte (pour le propriétaire, sur la version publiée, comme ses autres réveils), puis vavi raccroche.
 */
import { clientDeService } from '@/lib/supabase/service';
import { APPELS_RECUS_PAR_JOUR, lAdresseDuMessage, leTwimlDeFin, leTwimlDeRefus, lireLeMessage } from '@/lib/capacites/le-telephone';
import { adresseDeLaPlateforme } from '@/lib/mcp/l-adresse';
import { lAgentDuTelephone, laRequeteDeTwilio, xml } from '@/app/_partage/le-telephone-reel';

export const dynamic = 'force-dynamic';

export async function POST(requete: Request, { params }: { params: Promise<{ projet: string }> }) {
  const { projet } = await params;
  const plateforme = adresseDeLaPlateforme();
  const t = await laRequeteDeTwilio(requete, projet, lAdresseDuMessage(plateforme, projet));
  if (!t) return xml(403, leTwimlDeRefus());
  const a = await lAgentDuTelephone(projet);
  const m = lireLeMessage(t.params);
  if (!a || !m.lu) return xml(200, leTwimlDeFin(a?.accueil ?? null));
  const base = clientDeService();
  const plafond = await base.rpc('vavi_plafond', { p_cle: `appel-recu:${projet}`, p_fenetre_s: 86_400, p_max: APPELS_RECUS_PAR_JOUR });
  if (plafond.error || plafond.data !== true) {
    console.error(`[telephone] ${projet.slice(0, 8)} message non transmis : ${plafond.error?.message ?? 'plafond du jour atteint'}`);
    return xml(200, leTwimlDeFin(a.accueil));
  }
  const course = await base.from('vavi_agents_courses').insert({ projet, agent: a.agent,
    declencheur: { type: 'appel', numero: m.valeur.numero, transcription: m.valeur.transcription, confiance: m.valeur.confiance, recu_le: new Date().toISOString() } });
  if (course.error) console.error(`[telephone] ${projet.slice(0, 8)} course non posée : ${course.error.message}`);
  else void fetch(`${plateforme}/api/agents/tic`, { method: 'POST' }).catch(() => undefined);
  console.log(`[telephone] ${projet.slice(0, 8)} appel ${m.valeur.appel.slice(0, 10)} : ${m.valeur.transcription.length} caractères → ${a.agent}`);
  return xml(200, leTwimlDeFin(a.accueil));
}
