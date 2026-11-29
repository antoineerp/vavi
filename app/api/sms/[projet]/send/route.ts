/** POST /api/sms/<projet>/send — `capacites.sms.envoyer` : par le compte Twilio du propriétaire (`lib/capacites/le-sms.ts`). */
import { laPorte, leCorpsJson, lesSecretsDuProjet, reponse } from '@/app/_partage/les-capacites-reelles';
import { envoyerLeSms, lireLeSms, lOperateur, SECRETS_DU_SMS } from '@/lib/capacites/le-sms';
import { leNumeroPeutRecevoir, lOppositionSurSupabase } from '@/lib/demarchage/l-envoi-garde';
import { clientDeService } from '@/lib/supabase/service';

export const dynamic = 'force-dynamic';

export async function POST(requete: Request, { params }: { params: Promise<{ projet: string }> }) {
  const { projet } = await params;
  const porte = await laPorte(requete, projet, 'sms', { fenetreS: 300, parProjet: 100, parCompte: 30 });
  if (!porte.ouverte) return reponse(porte.statut, porte.corps);
  const corps = await leCorpsJson(requete);
  const s = lireLeSms(corps);
  if (!s.lu) return reponse(400, { error: s.pourquoi });
  // Un numéro de la liste d'opposition de l'app ne reçoit rien, sauf un service rendu (`lib/demarchage`).
  const non = await leNumeroPeutRecevoir(s.valeur.a, { projet, service: corps.service === true, opposition: lOppositionSurSupabase(clientDeService()) });
  if (non) return reponse(409, { error: 'ce numéro ne veut plus recevoir de messages de cette app', detail: non });
  const o = await lOperateur(lesSecretsDuProjet(projet));
  if (!o.lu) return reponse(503, { error: 'compte d’opérateur illisible', detail: o.pourquoi });
  if (!o.valeur) return reponse(503, { error: 'les SMS ne sont pas branchés pour cette app', detail: `le propriétaire pose ${SECRETS_DU_SMS.join(', ')}` });
  const r = await envoyerLeSms((u, i) => fetch(u, i), o.valeur, s.valeur);
  return r.lu ? reponse(200, { sid: r.valeur.sid }) : reponse(502, { error: 'le SMS n’est pas parti', detail: r.pourquoi });
}
