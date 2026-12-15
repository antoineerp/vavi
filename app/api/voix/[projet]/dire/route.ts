/**
 * POST /api/voix/<projet>/dire — RETIRÉE le 15/12 : `capacites.voix.dire` faisait dire un texte par une voix de synthèse
 * (un modèle d'IA) sur le serveur de vavi ; l'annuaire des connecteurs de Claude refuse un serveur qui fait de l'audio par
 * IA. Une app d'avant qui l'appelle reçoit 410 et le dit ; rien n'est synthétisé.
 */
import { reponse } from '@/app/_partage/les-capacites-reelles';

export const dynamic = 'force-dynamic';

export async function POST(): Promise<Response> {
  return reponse(410, { error: 'la voix de synthèse n’existe plus dans vavi', detail: 'vavi no longer makes speech audio' });
}
