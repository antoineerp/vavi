/**
 * L'agent SEO d'un site, branché sur le réel (`lib/veille-seo/la-veille.ts`) : le build en ligne lu au magasin, les
 * passages et les visites en base, Search Console par le compte que le propriétaire a relié (`search_console`, lecture
 * seule), le modèle sur SA clé Anthropic. Servi à la tournée du lundi (`/api/seo/veille`) et au bouton « Lancer
 * maintenant » de l'écran « Référencement ».
 */
import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { magasinS3 } from '@/lib/publication/le-magasin';
import { racineDuBuild } from '@/lib/publication/publier';
import { FICHIER_DE_DECOUVERTE, lireLaDecouverte } from '@/lib/seo/la-decouverte';
import { lesPassages } from '@/lib/seo/les-passages-des-robots';
import { lesVisites } from '@/lib/formulaires/sur-supabase';
import { appelerLeModele, MODELE_PAR_DEFAUT, SECRET_DE_L_IA } from '@/lib/capacites/l-ia';
import { leSecretScelle } from '@/lib/projets/les-projets';
import { ouvrirUnSecret, scellerUnSecret } from '@/lib/mcp/les-jetons';
import { appelerUnConnecteur } from '@/lib/connecteurs/les-connecteurs';
import { lesConnecteursDuProjet } from '@/lib/connecteurs/les-connecteurs-du-projet';
import { CHEMIN_DU_REFERENCEMENT, leReferencementStocke } from '@/lib/contenus/le-contenu';
import { leDomaineDuProjet } from '@/lib/domaines/les-domaines';
import { laProprieteDuSite, laRequeteGoogle, leLundi, lireLaReponseGoogle, type Google } from '@/lib/veille-seo/le-releve';
import { veiller, type IssueDeLaVeille } from '@/lib/veille-seo/la-veille';
import { garderLeReleve, garderLesPropositions, leReleveDAvant, lesPropositions } from '@/lib/veille-seo/sur-supabase';
import { adresseMontreeDeLApp } from './l-adresse-des-apps';

/** Les adresses où le site est servi en ligne : son domaine à soi actif, puis son adresse vavi. */
async function lesRacines(base: SupabaseClient, projet: string): Promise<string[]> {
  const d = await leDomaineDuProjet(base, projet);
  const vavi = (await adresseMontreeDeLApp(projet, 'en_ligne')).replace(/\/+$/, '');
  return [...(d.lu && d.valeur?.actifLe ? [`https://${d.valeur.hote}`] : []), vavi];
}

async function laSearchConsole(base: SupabaseClient, projet: string): Promise<Google | { readonly pourquoi: string } | null> {
  const dep = lesConnecteursDuProjet(base, projet, { ouvrir: ouvrirUnSecret, sceller: scellerUnSecret });
  const noms = await dep.noms();
  if (!noms.ok || !noms.valeur.includes('search_console')) return null;
  const sites = await appelerUnConnecteur('search_console', { chemin: '/sites' }, dep);
  if (!sites.ok || !sites.repondu) return { pourquoi: sites.ok ? `Search Console answered ${sites.statut}` : sites.detail };
  let propriete: string | null = null;
  for (const r of await lesRacines(base, projet)) { propriete = laProprieteDuSite(sites.donnees, r); if (propriete) break; }
  if (!propriete) return { pourquoi: 'the site is not among the Search Console properties of the connected account' };
  const q = await appelerUnConnecteur('search_console', { chemin: `/sites/${encodeURIComponent(propriete)}/searchAnalytics/query`, methode: 'POST', requete: laRequeteGoogle(new Date()) }, dep);
  if (!q.ok || !q.repondu) return { pourquoi: q.ok ? `Search Console answered ${q.statut}` : q.detail };
  return lireLaReponseGoogle(q.donnees) ?? { pourquoi: 'Search Console gave an unreadable answer' };
}

export async function veillerSurLeReel(base: SupabaseClient, projet: string, empreinte: string): Promise<IssueDeLaVeille> {
  const magasin = magasinS3();
  if (!magasin.lu) return { fait: false, pourquoi: 'the build store is not configured' };
  const semaine = leLundi(new Date());
  return veiller({
    semaine,
    async decouverte() {
      const o = await magasin.magasin.lire(`${racineDuBuild(projet, empreinte)}/${FICHIER_DE_DECOUVERTE}`).catch(() => 'absent' as const);
      return o === 'absent' ? null : lireLaDecouverte(o.octets.toString('utf8'));
    },
    async imageDePartage() {
      const f = await base.from('vavi_fichiers').select('contenu').eq('projet', projet).eq('chemin', CHEMIN_DU_REFERENCEMENT).maybeSingle<{ contenu: string }>();
      return Boolean(leReferencementStocke(f.data?.contenu).image);
    },
    passages: () => lesPassages(base, projet, 7),
    async visites() { const v = await lesVisites(base, projet, 7); return v.lu ? v.valeur : null; },
    google: () => laSearchConsole(base, projet).catch((x) => ({ pourquoi: String((x as Error)?.message ?? x).slice(0, 200) })),
    precedent: () => leReleveDAvant(base, projet, semaine),
    async enAttente() { const p = await lesPropositions(base, projet, ['a_valider']); return p ? p.map((x) => x.proposition) : null; },
    async cleIA() {
      const s = await leSecretScelle(base, projet, SECRET_DE_L_IA);
      if (!s.lu || s.valeur === null) return null;
      const o = ouvrirUnSecret(projet, SECRET_DE_L_IA, s.valeur);
      return o.lu ? o.valeur : null;
    },
    modele: process.env.VAVI_MODELE_DES_APPS || MODELE_PAR_DEFAUT,
    appeler: (cle, requete) => appelerLeModele(fetch, cle, requete, AbortSignal.timeout(120_000)),
    garderLeReleve: (r, resume, jetons) => garderLeReleve(base, projet, r, resume, jetons),
    garderLesPropositions: (ps) => garderLesPropositions(base, projet, semaine, ps),
  });
}
