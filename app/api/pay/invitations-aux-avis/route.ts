/**
 * POST /api/pay/invitations-aux-avis — l'invitation des acheteurs à noter leur commande (`lib/vente/les-avis.ts`), appelée
 * par pg_cron toutes les heures. Sans secret : un appel n'écrit qu'aux acheteurs d'une commande payée il y a une semaine,
 * d'une boutique à avis, une fois chacun (la commande est prise en base AVANT l'envoi).
 */
import { reponse } from '@/app/_partage/les-capacites-reelles';
import { laVenteReelle } from '@/app/_partage/la-vente-reelle';
import { leCourrierDeLaPlateforme } from '@/lib/formulaires/sur-supabase';
import { inviterAuxAvis } from '@/lib/vente/les-avis';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 120;

let enTournee = false;

export async function POST() {
  if (enTournee) return reponse(202, { deja: true });
  enTournee = true;
  try {
    const courrier = leCourrierDeLaPlateforme();
    if (!courrier) return reponse(503, { error: 'le courrier de la plateforme n’est pas configuré (RESEND_API_KEY, VAVI_EXPEDITEUR)' });
    const r = await inviterAuxAvis({ ...laVenteReelle(), courrier: (m) => courrier({ ...m, repondreA: null }) });
    if (!r) return reponse(503, { error: 'base indisponible' });
    if (r.envoyees + r.ratees > 0) console.log(`[avis] ${r.envoyees} invitation(s) envoyée(s), ${r.ratees} ratée(s)`);
    return reponse(200, r);
  } finally {
    enTournee = false;
  }
}
