/**
 * LE TÉLÉPHONE D'UNE APP, BRANCHÉ SUR LE RÉEL (29/11) : les requêtes de Twilio lues et vérifiées (signature du jeton du
 * propriétaire, son compte seul) et l'agent qui répond, lu de la version publiée
 * (`vavi_agents_reveils`). Le numéro se branche à la publication et à la pose des clés (`lib/mcp/le-contexte-reel.ts`).
 */
import 'server-only';
import { clientDeService } from '@/lib/supabase/service';
import { lOperateur, type Operateur } from '@/lib/capacites/le-sms';
import { signatureValide, type Accueil } from '@/lib/capacites/le-telephone';
import { schemaDuProjet } from '@/lib/relais/le-schema-d-une-app';
import { lesSecretsDuProjet } from './les-capacites-reelles';

export const xml = (statut: number, corps: string): Response => new Response(corps, { status: statut, headers: { 'content-type': 'text/xml; charset=utf-8' } });

/** La requête de Twilio, si elle est signée par le compte du propriétaire de cette app ; sinon `null`. */
export async function laRequeteDeTwilio(requete: Request, projet: string, adresse: string): Promise<{ params: Record<string, string>; operateur: Operateur } | null> {
  if (!schemaDuProjet(projet)) return null;
  const params: Record<string, string> = {};
  try {
    for (const [k, v] of await requete.formData()) if (typeof v === 'string') params[k] = v;
  } catch { return null; }
  const o = await lOperateur(lesSecretsDuProjet(projet));
  if (!o.lu || !o.valeur) return null;
  if (!signatureValide(o.valeur.jeton, adresse, params, requete.headers.get('x-twilio-signature'))) return null;
  if (params.AccountSid !== o.valeur.sid) return null;
  return { params, operateur: o.valeur };
}

/** L'agent qui répond au téléphone dans la version publiée, et ce qu'il dit ; `null` : aucun. */
export async function lAgentDuTelephone(projet: string): Promise<{ agent: string; accueil: Accueil } | null> {
  const r = await clientDeService().from('vavi_agents_reveils').select('agent, reveil').eq('projet', projet).eq('reveil->>type', 'appel').limit(1)
    .maybeSingle<{ agent: string; reveil: Accueil }>();
  return r.error || !r.data ? null : { agent: r.data.agent, accueil: r.data.reveil };
}
