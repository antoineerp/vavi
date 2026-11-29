/**
 * POST /api/telephone/<projet>/entrant — Twilio, quand on appelle le numéro du propriétaire : vavi décroche, dit l'accueil
 * de l'agent au réveil `appel` (version publiée), écoute et transcrit le message (`lib/capacites/le-telephone.ts`).
 */
import { lAdresseDeLEntrant, lAdresseDuMessage, leTwimlDAccueil, leTwimlDeRefus } from '@/lib/capacites/le-telephone';
import { adresseDeLaPlateforme } from '@/lib/mcp/l-adresse';
import { lAgentDuTelephone, laRequeteDeTwilio, xml } from '@/app/_partage/le-telephone-reel';

export const dynamic = 'force-dynamic';

export async function POST(requete: Request, { params }: { params: Promise<{ projet: string }> }) {
  const { projet } = await params;
  const plateforme = adresseDeLaPlateforme();
  const t = await laRequeteDeTwilio(requete, projet, lAdresseDeLEntrant(plateforme, projet));
  if (!t) return xml(403, leTwimlDeRefus());
  const a = await lAgentDuTelephone(projet);
  if (!a) return xml(200, leTwimlDeRefus());
  return xml(200, leTwimlDAccueil(a.accueil, lAdresseDuMessage(plateforme, projet)));
}
