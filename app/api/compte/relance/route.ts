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
import { administrationSurSupabase, lesFaitsDeLaRelanceDuPremierProjet, lesFaitsDuRappel } from '@/lib/administration/sur-supabase';
import { laLangueConnue, leCourrierDeRappel, leCourrierDuPremierProjet, lesComptesARappeler, lesComptesARelancerPourLeProjet } from '@/lib/administration/le-premier-pas';
import { TEXTES } from '@/app/_partage/textes';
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
    // La relance du premier projet (29/12) : Claude branché, aucun projet. Illisible : on n'écrit à personne, le rappel
    // du branchement reste rendu.
    const projet = { envoyes: 0, rates: 0 };
    const fp = await lesFaitsDeLaRelanceDuPremierProjet(base);
    if (fp.lu) {
      const invites = new Set([...fp.valeur.comptesInvites, ...comptes.valeur.filter((c) => c.courriel && fp.valeur.adressesInvitees.has(c.courriel.toLowerCase())).map((c) => c.id)]);
      const aRelancer = lesComptesARelancerPourLeProjet({ comptes: comptes.valeur, ...fp.valeur, invites, exclus, maintenant: Date.now() });
      for (const c of aRelancer) {
        const pris = await base.from('vavi_relances_du_premier_projet').insert({ compte: c.id });
        if (pris.error) continue;
        const u = await base.auth.admin.getUserById(c.id);
        const langue = laLangueConnue((u.data?.user?.user_metadata as { langue?: unknown } | undefined)?.langue);
        const m = leCourrierDuPremierProjet({ langue, premiers: { fr: TEXTES.fr.commencer.premierTexte, en: TEXTES.en.commencer.premierTexte } });
        const ok = await courrier({ a: c.courriel!, sujet: m.sujet, texte: m.texte, repondreA: null }).catch(() => false);
        if (ok) projet.envoyes++;
        else { projet.rates++; await base.from('vavi_relances_du_premier_projet').delete().eq('compte', c.id); }
      }
      if (aRelancer.length) console.log(`[relance] ${projet.envoyes} relance(s) du premier projet envoyée(s), ${projet.rates} ratée(s)`);
    } else console.error(`[relance] premier projet illisible : ${fp.pourquoi}`);
    return reponse(200, { envoyes, rates, premierProjet: projet });
  } finally {
    enTournee = false;
  }
}
