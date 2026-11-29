/**
 * POST /api/voix/<projet>/dire — `capacites.voix.dire` : le texte dit par une voix libre qui tourne sur le serveur de vavi
 * (`lib/capacites/la-voix.ts`), rendu en MP3. Aucun tiers ne reçoit le texte ; la porte tient le plafond (le processeur
 * du serveur est partagé par toutes les apps).
 */
import { NextResponse } from 'next/server';
import { laPorte, leCorpsJson, reponse } from '@/app/_partage/les-capacites-reelles';
import { direUnTexte, lireLaDemandeDeVoix } from '@/lib/capacites/la-voix';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function POST(requete: Request, { params }: { params: Promise<{ projet: string }> }) {
  const { projet } = await params;
  const porte = await laPorte(requete, projet, 'voix', { fenetreS: 600, parProjet: 60, parCompte: 20 });
  if (!porte.ouverte) return reponse(porte.statut, porte.corps);
  const d = lireLaDemandeDeVoix(await leCorpsJson(requete));
  if (!d.lu) return reponse(400, { error: d.pourquoi });
  const r = await direUnTexte(d.valeur, { modeles: process.env.VAVI_VOIX });
  if (!r.lu) return reponse(503, { error: 'la voix n’a pas pu être faite', detail: r.pourquoi });
  return new NextResponse(Buffer.from(r.valeur.octets), { status: 200, headers: {
    'content-type': 'audio/mpeg', 'cache-control': 'no-store',
    'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`voix-${d.valeur.langue}.mp3`)}`,
    'x-vavi-secondes': String(r.valeur.secondes),
  } });
}
