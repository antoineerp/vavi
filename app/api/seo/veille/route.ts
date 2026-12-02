/**
 * POST /api/seo/veille — la tournée de l'agent SEO (`lib/veille-seo`), appelée par pg_cron le lundi matin. Sans secret :
 * un appel ne relève que les sites en ligne, à l'agent voulu, dont la semaine n'a pas encore son relevé ; il s'arrête
 * avant la fin de son temps, la tournée de l'heure suivante reprend où il s'est arrêté.
 */
import { reponse } from '@/app/_partage/les-capacites-reelles';
import { clientDeService } from '@/lib/supabase/service';
import { leLundi } from '@/lib/veille-seo/le-releve';
import { lesProjetsSansAgent } from '@/lib/veille-seo/sur-supabase';
import { veillerSurLeReel } from '@/app/_partage/la-veille-seo-reelle';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const BUDGET_MS = 240_000;
let enTournee = false;

export async function POST() {
  if (enTournee) return reponse(202, { deja: true });
  enTournee = true;
  const debut = Date.now();
  try {
    const base = clientDeService();
    const semaine = leLundi(new Date());
    const [projets, faits, sans] = await Promise.all([
      base.from('vavi_projets').select('id, en_ligne_empreinte').not('en_ligne_empreinte', 'is', null).is('supprime_le', null).limit(5000)
        .returns<{ id: string; en_ligne_empreinte: string }[]>(),
      base.from('vavi_seo_releves').select('projet').eq('semaine', semaine).returns<{ projet: string }[]>(),
      lesProjetsSansAgent(base),
    ]);
    if (projets.error || faits.error || sans === null) return reponse(503, { error: 'base indisponible' });
    const sauf = new Set([...(faits.data ?? []).map((x) => x.projet), ...sans]);
    let faites = 0, propositions = 0, ratees = 0, restent = 0;
    for (const p of (projets.data ?? []).filter((x) => !sauf.has(x.id))) {
      if (Date.now() - debut > BUDGET_MS) { restent++; continue; }
      const r = await veillerSurLeReel(base, p.id, p.en_ligne_empreinte).catch((x) => ({ fait: false as const, pourquoi: String((x as Error)?.message ?? x) }));
      if (r.fait) { faites++; propositions += r.propositions; } else { ratees++; console.error(`[seo] ${p.id.slice(0, 8)} : ${r.pourquoi}`); }
    }
    console.log(`[seo] semaine du ${semaine} : ${faites} site(s) relevé(s), ${propositions} proposition(s), ${ratees} raté(s), ${restent} pour la tournée suivante`);
    return reponse(200, { semaine, faites, propositions, ratees, restent });
  } finally {
    enTournee = false;
  }
}
