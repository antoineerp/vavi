/**
 * POST /api/pay/rappels — le rappel des paniers abandonnés (`lib/vente/les-paniers-abandonnes.ts`), appelé par pg_cron
 * toutes les heures. Sans secret : un appel n'écrit qu'aux acheteurs qui ont coché le rappel, une fois chacun (le panier
 * est pris en base AVANT l'envoi). Le courriel part par le courrier de la plateforme, au nom de la boutique.
 */
import { reponse } from '@/app/_partage/les-capacites-reelles';
import { laVenteReelle } from '@/app/_partage/la-vente-reelle';
import { leCourrierDeLaPlateforme } from '@/lib/formulaires/sur-supabase';
import { relancerLesPaniers } from '@/lib/vente/les-paniers-abandonnes';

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
    const r = await relancerLesPaniers({ ...laVenteReelle(), courrier: (m) => courrier({ ...m, repondreA: null }) });
    if (!r) return reponse(503, { error: 'base indisponible' });
    if (r.envoyes + r.rates > 0) console.log(`[paniers] ${r.envoyes} rappel(s) envoyé(s), ${r.rates} raté(s)`);
    return reponse(200, r);
  } finally {
    enTournee = false;
  }
}
