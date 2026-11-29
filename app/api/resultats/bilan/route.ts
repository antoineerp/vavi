/**
 * POST /api/resultats/bilan — le bilan du lundi (`lib/resultats`), appelé par pg_cron chaque lundi matin. Sans secret : un
 * appel n'envoie que les bilans de la semaine pas encore partis (`vavi_bilans_envoyes`, une semaine, un bilan au plus
 * par projet), et seulement pour une app en ligne, au bilan voulu, dont la semaine a eu quelque chose (`vautUnBilan`).
 * Le courriel part par le courrier de la plateforme (Resend de vavi) vers le propriétaire, jamais vers un visiteur.
 */
import { reponse } from '@/app/_partage/les-capacites-reelles';
import { clientDeService } from '@/lib/supabase/service';
import { leCourrierDeLaPlateforme } from '@/lib/formulaires/sur-supabase';
import { adresseDeLaPlateforme } from '@/lib/mcp/l-adresse';
import { leBilan, lesResultats, vautUnBilan } from '@/lib/resultats/les-resultats';
import { lesDonneesDesResultats } from '@/lib/resultats/sur-supabase';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

let enTournee = false;

/** Le lundi de la semaine d'une date (UTC), « AAAA-MM-JJ ». */
const leLundi = (d: Date): string => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7))).toISOString().slice(0, 10);

export async function POST() {
  if (enTournee) return reponse(202, { deja: true });
  enTournee = true;
  try {
    const courrier = leCourrierDeLaPlateforme();
    if (!courrier) return reponse(503, { error: 'le courrier de la plateforme n’est pas configuré (RESEND_API_KEY, VAVI_EXPEDITEUR)' });
    const base = clientDeService();
    const semaine = leLundi(new Date());
    const [projets, refus, faits] = await Promise.all([
      base.from('vavi_projets').select('id, nom, proprietaire').not('en_ligne_empreinte', 'is', null).is('supprime_le', null).limit(5000)
        .returns<{ id: string; nom: string; proprietaire: string }[]>(),
      base.from('vavi_resultats_reglages').select('projet').eq('bilan', false).returns<{ projet: string }[]>(),
      base.from('vavi_bilans_envoyes').select('projet').eq('semaine', semaine).returns<{ projet: string }[]>(),
    ]);
    if (projets.error || refus.error || faits.error) return reponse(503, { error: 'base indisponible' });
    const sauf = new Set([...(refus.data ?? []), ...(faits.data ?? [])].map((x) => x.projet));
    let envoyes = 0, calmes = 0, rates = 0;
    for (const p of (projets.data ?? []).filter((x) => !sauf.has(x.id))) {
      // La semaine finie : du lundi d'avant à hier, dimanche.
      const d = await lesDonneesDesResultats(base, p.id, 7, new Date(Date.now() - 86_400_000));
      if (!d.lu) { rates++; console.error(`[bilan] ${p.id.slice(0, 8)} : ${d.pourquoi}`); continue; }
      const r = lesResultats(d.valeur);
      if (!vautUnBilan(r)) { calmes++; continue; }
      // La semaine se prend AVANT l'envoi : deux tournées ne l'envoient pas deux fois.
      const pris = await base.from('vavi_bilans_envoyes').insert({ projet: p.id, semaine });
      if (pris.error) continue;
      const u = await base.auth.admin.getUserById(p.proprietaire);
      const a = u.data?.user?.email;
      if (!a) { rates++; continue; }
      const langue = (u.data.user?.user_metadata as { langue?: string } | undefined)?.langue === 'en' ? 'en' : 'fr';
      const b = leBilan(r, { langue, app: p.nom, adresse: `${adresseDeLaPlateforme()}/projets/${p.id}/resultats?jours=7` });
      const ok = await courrier({ a, sujet: b.sujet, texte: b.texte, repondreA: null }).catch(() => false);
      if (ok) envoyes++;
      else { rates++; await base.from('vavi_bilans_envoyes').delete().eq('projet', p.id).eq('semaine', semaine); }
    }
    console.log(`[bilan] semaine du ${semaine} : ${envoyes} envoyé(s), ${calmes} sans rien à dire, ${rates} raté(s)`);
    return reponse(200, { semaine, envoyes, calmes, rates });
  } finally {
    enTournee = false;
  }
}
