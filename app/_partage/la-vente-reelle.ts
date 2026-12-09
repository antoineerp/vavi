/**
 * La vente branchée sur le réel : la base de la plateforme (clé de service), les projets, le compte Stripe relié de chaque
 * projet (`lib/stripe-connect`) sous la clé de vavi, Stripe par `fetch`. Les routes `/api/pay/…` la reçoivent ; `lib/vente`
 * n'en sait rien.
 */
import 'server-only';
import { avantDePayer } from '@/lib/calendriers/les-calendriers-reels';
import { ouvrirUnSecret } from '@/lib/mcp/les-jetons';
import { clientDeService } from '@/lib/supabase/service';
import { leProjetServi } from '@/lib/projets/les-projets';
import { comptesSurSupabase } from '@/lib/stripe-connect/sur-supabase';
import { CLE_DE_VAVI, CLE_PUBLIQUE_DE_VAVI, SECRET_DU_WEBHOOK_DE_VAVI } from '@/lib/stripe-connect/le-compte';
import type { DependancesDeLaVente } from '@/lib/vente/la-vente';
import type { DependancesDesCommandes, LaPersonne } from '@/lib/vente/les-commandes';
import type { DependancesDuRemboursement } from '@/lib/vente/le-remboursement';
import { agirPourUnCompte } from '@/lib/relais/agir-pour-un-compte';
import { TABLE_DE_LA_COMMANDE } from '@/lib/backend/app/la-commande';
import { leCourrierDeLaPlateforme } from '@/lib/formulaires/sur-supabase';
import { laPersonneDuJeton } from './les-comptes-reels';

export function laVenteReelle(): DependancesDeLaVente {
  const base = clientDeService();
  return {
    rpc: (fonction, args) => base.rpc(fonction, args),
    leProjet: (id) => leProjetServi(base, id),
    async leCompte(id) {
      const cle = process.env[CLE_DE_VAVI]?.trim();
      if (!cle) return null;
      const c = await comptesSurSupabase(base).lire(id);
      return c.lu && c.valeur ? { cle, compte: c.valeur } : null;
    },
    secretDuWebhook: process.env[SECRET_DU_WEBHOOK_DE_VAVI]?.trim() || null,
    stripe: (url, init) => fetch(url, init),
    clePublique: process.env[CLE_PUBLIQUE_DE_VAVI]?.trim() || null,
    journal: (ligne) => { console.error(ligne); },
    avantDePayer: (id, schema, proprietaire, lignes) => avantDePayer(base, id, ouvrirUnSecret, proprietaire, schema, lignes),
  };
}

/** L'acheteur connecté : le jeton de sa session, relu auprès de Supabase ; `null` : un achat sans compte. */
export async function lAcheteurConnecte(requete: Request): Promise<string | null> {
  const jeton = /^Bearer\s+(\S+)$/i.exec(requete.headers.get('authorization') ?? '')?.[1];
  return (await laPersonneDuJeton(jeton ?? null, null))?.compte ?? null;
}

/** Le corps JSON d'une requête, un objet ; sinon `{}` (la vente dit ce qui manque). */
export async function leCorps(requete: Request): Promise<Record<string, unknown>> {
  const c = (await requete.json().catch(() => null)) as unknown;
  return c && typeof c === 'object' && !Array.isArray(c) ? c as Record<string, unknown> : {};
}

/** Les commandes après le paiement : la base, le geste fait comme le compte (`voie_neuve_pour`), le courrier de la plateforme. */
export function lesCommandesReelles(): DependancesDesCommandes {
  const base = clientDeService();
  const courrier = leCourrierDeLaPlateforme();
  return {
    rpc: (fonction, args) => base.rpc(fonction, args),
    leProjet: (id) => leProjetServi(base, id),
    transiter: (compte, schema, args) => agirPourUnCompte(base, compte, 'voie_neuve_appeler', { p_schema: schema, p_fonction: `${TABLE_DE_LA_COMMANDE}_transiter`, p_arguments: args }),
    courrier: courrier ? (m) => courrier({ ...m, repondreA: null }) : null,
    journal: (ligne) => { console.error(ligne); },
  };
}

/** Le remboursement depuis la console : la vente réelle (Stripe sur le compte relié), et le courrier de la plateforme. */
export function leRemboursementReel(): DependancesDuRemboursement {
  const courrier = leCourrierDeLaPlateforme();
  return { ...laVenteReelle(), courrier: courrier ? (m) => courrier({ ...m, repondreA: null }) : null };
}

/** La personne d'une session d'app : son compte, son adresse et si elle l'a confirmée ; `null` : pas de session valide. */
export async function laPersonneConnectee(requete: Request): Promise<LaPersonne | null> {
  const jeton = /^Bearer\s+(\S+)$/i.exec(requete.headers.get('authorization') ?? '')?.[1];
  return laPersonneDuJeton(jeton ?? null, null);
}
