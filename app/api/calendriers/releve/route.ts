/**
 * POST /api/calendriers/releve — pg_cron l'appelle toutes les 15 minutes (`lib/calendriers/le-sql-des-calendriers.ts`)
 * quand un projet a branché un calendrier : vavi relit chaque calendrier extérieur et en pose les périodes en base. Sans
 * secret : l'appel ne fait que relire ce que les propriétaires ont branché, et un serveur ne fait qu'un relevé à la fois,
 * pas plus d'un toutes les 5 minutes.
 */
import { reponse } from '@/app/_partage/les-capacites-reelles';
import { clientDeService } from '@/lib/supabase/service';
import { ouvrirUnSecret } from '@/lib/mcp/les-jetons';
import { releverLeProjet } from '@/lib/calendriers/les-calendriers-reels';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

let enCours = false;
let dernier = 0;

export async function POST() {
  if (enCours || Date.now() - dernier < 5 * 60_000) return reponse(202, { deja: true });
  enCours = true;
  dernier = Date.now();
  try {
    const base = clientDeService();
    const s = await base.from('vavi_secrets').select('projet').like('nom', 'CALENDRIER\\_%').returns<{ projet: string }[]>();
    if (s.error) return reponse(503, { error: s.error.message });
    let relus = 0;
    let echecs = 0;
    for (const projet of new Set(s.data.map((x) => x.projet))) {
      const r = await releverLeProjet(base, projet, ouvrirUnSecret);
      if (!r.lu) { console.warn(`[calendriers] ${projet.slice(0, 8)} : ${r.pourquoi}`); continue; }
      relus += r.valeur.relus;
      echecs += r.valeur.echecs.length;
    }
    console.log(`[calendriers] ${relus} calendrier(s) relu(s), ${echecs} en échec`);
    return reponse(200, { relus, echecs });
  } finally {
    enCours = false;
  }
}
