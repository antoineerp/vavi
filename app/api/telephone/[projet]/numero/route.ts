/** POST /api/telephone/<projet>/numero — `capacites.telephone.numero()` : le numéro qui répond pour l'app (TWILIO_NUMERO du propriétaire). */
import { laPorte, lesSecretsDuProjet, reponse } from '@/app/_partage/les-capacites-reelles';
import { lOperateur } from '@/lib/capacites/le-sms';

export const dynamic = 'force-dynamic';

export async function POST(requete: Request, { params }: { params: Promise<{ projet: string }> }) {
  const { projet } = await params;
  const porte = await laPorte(requete, projet, 'telephone', { fenetreS: 300, parProjet: 600, parCompte: 60 });
  if (!porte.ouverte) return reponse(porte.statut, porte.corps);
  const o = await lOperateur(lesSecretsDuProjet(projet));
  if (!o.lu) return reponse(503, { error: 'compte d’opérateur illisible', detail: o.pourquoi });
  if (!o.valeur) return reponse(503, { error: 'aucun numéro branché pour cette app', detail: 'le propriétaire pose TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN et TWILIO_NUMERO' });
  return reponse(200, { numero: o.valeur.de });
}
