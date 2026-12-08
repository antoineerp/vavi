/**
 * POST /api/compte/relance — le rappel « ajoutez vavi dans Claude » (`lib/administration/le-premier-pas.ts`), appelé par
 * pg_cron toutes les heures. Sans secret : un appel n'écrit qu'aux comptes que `lesComptesARappeler` désigne (connectés
 * sans branchement ni projet, depuis 3 heures à 7 jours, jamais rappelés, jamais administrateurs), une fois chacun : la
 * relance est prise en base AVANT l'envoi. Le courriel part par le courrier de la plateforme (Resend de vavi).
 */
import { reponse } from '@/app/_partage/les-capacites-reelles';
import { clientDeService } from '@/lib/supabase/service';
import { leCourrierDeLaPlateforme } from '@/lib/formulaires/sur-supabase';
import { adresseDeLaPlateforme, adresseMcp, lienDInstallation } from '@/lib/mcp/l-adresse';
import { administrationSurSupabase, lesFaitsDuRappel } from '@/lib/administration/sur-supabase';
import { leCourrierDeRappel, lesComptesARappeler } from '@/lib/administration/le-premier-pas';
import { estAdministrateur, VARIABLE_DES_ADMINISTRATEURS } from '@/lib/administration/le-tableau';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

let enTournee = false;

export async function POST() {
  if (enTournee) return reponse(202, { deja: true });
  enTournee = true;
  try {
    const courrier = leCourrierDeLaPlateforme();
    if (!courrier) return reponse(503, { error: 'le courrier de la plateforme n’est pas configuré (RESEND_API_KEY, VAVI_EXPEDITEUR)' });
    const base = clientDeService();
    const [comptes, faits] = await Promise.all([administrationSurSupabase(base, '').lesComptes(), lesFaitsDuRappel(base)]);
    if (!comptes.lu || !faits.lu) return reponse(503, { error: `base indisponible : ${!comptes.lu ? comptes.pourquoi : !faits.lu ? faits.pourquoi : ''}` });
    const exclus = new Set(comptes.valeur.filter((c) => estAdministrateur(process.env[VARIABLE_DES_ADMINISTRATEURS], { id: c.id, courriel: c.courriel, confirme: true })).map((c) => c.id));
    const cibles = lesComptesARappeler({ comptes: comptes.valeur, ...faits.valeur, exclus, maintenant: Date.now() });
    const plateforme = adresseDeLaPlateforme();
    let envoyes = 0, rates = 0;
    for (const c of cibles) {
      const pris = await base.from('vavi_relances_du_branchement').insert({ compte: c.id });
      if (pris.error) continue;
      const u = await base.auth.admin.getUserById(c.id);
      const langue = (u.data?.user?.user_metadata as { langue?: string } | undefined)?.langue === 'en' ? 'en' : 'fr';
      const m = leCourrierDeRappel({ langue, installer: lienDInstallation(adresseMcp(plateforme)), commencer: `${plateforme}/commencer`, adresse: adresseMcp(plateforme) });
      const ok = await courrier({ a: c.courriel!, sujet: m.sujet, texte: m.texte, repondreA: null }).catch(() => false);
      if (ok) envoyes++;
      else { rates++; await base.from('vavi_relances_du_branchement').delete().eq('compte', c.id); }
    }
    if (cibles.length) console.log(`[relance] ${envoyes} rappel(s) du branchement envoyé(s), ${rates} raté(s)`);
    return reponse(200, { envoyes, rates });
  } finally {
    enTournee = false;
  }
}
