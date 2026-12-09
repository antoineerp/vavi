/**
 * LES PANIERS ABANDONNÉS (Antoine, 09/12 : combler les manques face à Shopify ; relance par courriel seul, consentement et
 * RGPD respectés). Toute boutique :
 *   · au panier, l'acheteur COCHE lui-même « M'envoyer un rappel par courriel si je ne termine pas ma commande » (décoché
 *     par défaut : le consentement est un geste, CNIL) ; la commande ouverte à payer garde ce consentement, sa date, la page
 *     du panier et un jeton (`vente_rappel`) ;
 *   · une heure plus tard, si elle est toujours à payer et que la même adresse n'a pas recommandé depuis, UN courriel part
 *     (pg_cron toutes les heures, `/api/pay/rappels`), pris en base AVANT l'envoi : jamais deux ; jamais après 48 heures ;
 *   · le lien du courriel rouvre la page du panier, qui reprend ses articles (`reprendreUnPanier`, le jeton fait foi), au
 *     prix de la base, comme tout panier.
 * Aucun rappel sans la case cochée ; aucun second rappel ; aucune donnée en plus de celles de la commande.
 * La migration est écrite par `scripts/ecrire-la-migration-du-socle.ts`.
 */
import { TABLE_DE_LA_COMMANDE } from '@/lib/backend/app/la-commande';
import { SCHEMA_D_APP_SQL } from '@/lib/relais/identifiant-sql';
import { schemaDuProjet } from '@/lib/relais/le-schema-d-une-app';
import { lireLeManifeste } from '@/lib/backend/app/manifeste';
import { laBoutique } from './la-boutique';
import { enDevise } from './la-facture';
import type { DependancesDeLaVente } from './la-vente';

export const CHEMIN_DE_LA_MIGRATION_DES_PANIERS_ABANDONNES = 'supabase/migrations/20261209180000_les_paniers_abandonnes.sql';
export const ADRESSE_DES_RAPPELS = 'https://www.vavi.dev/api/pay/rappels';
/** Le rappel part une heure après l'abandon, jamais au-delà de 48 heures. */
export const ATTENTE_DU_RAPPEL_MINUTES = 60;
export const FENETRE_DU_RAPPEL_HEURES = 48;

const C = TABLE_DE_LA_COMMANDE;
const schemaRefuse = `p_schema IS NULL OR p_schema !~ '${SCHEMA_D_APP_SQL}'`;

export const SQL_DES_PANIERS_ABANDONNES = String.raw`
DO $$
DECLARE s TEXT;
BEGIN
  FOR s IN SELECT table_schema FROM information_schema.tables WHERE table_name = '${C}' AND table_schema ~ '${SCHEMA_D_APP_SQL}' LOOP
    EXECUTE format('ALTER TABLE %I.${C} ADD COLUMN IF NOT EXISTS vente_rappel JSONB', s);
  END LOOP;
END $$;

-- L'acheteur a coché la case : la commande à payer garde son consentement, sa date, la page du panier et un jeton.
CREATE OR REPLACE FUNCTION public.app_noter_le_rappel(p_schema TEXT, p_id TEXT, p_projet TEXT, p_retour TEXT)
RETURNS VOID
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF ${schemaRefuse} THEN RAISE EXCEPTION 'vente : identifiant refusé' USING ERRCODE = '22023'; END IF;
  EXECUTE format('UPDATE %I.${C} SET vente_rappel = jsonb_build_object(''consenti_le'', now(), ''projet'', $2, ''retour'', $3, '
    || '''jeton'', replace(gen_random_uuid()::text, ''-'', '''') || replace(gen_random_uuid()::text, ''-'', '''')) '
    || 'WHERE id::text = $1 AND etat = ''a_payer''', p_schema) USING p_id, p_projet, p_retour;
END $$;

-- Les paniers à rappeler, PRIS avant l'envoi (envoye_le) : consentis, toujours à payer, abandonnés depuis p_apres minutes et
-- moins de p_fenetre heures, et la même adresse n'a rien commandé depuis. Une tournée ne les rend qu'une fois.
CREATE OR REPLACE FUNCTION public.app_paniers_a_relancer(p_apres INTEGER, p_fenetre INTEGER)
RETURNS TABLE (schema_de_l_app TEXT, id TEXT, courriel TEXT, nom TEXT, lignes JSONB, montant INTEGER, devise TEXT, rappel JSONB)
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
DECLARE s TEXT;
BEGIN
  FOR s IN SELECT c.table_schema FROM information_schema.columns c WHERE c.table_name = '${C}' AND c.column_name = 'vente_rappel'
    AND c.table_schema ~ '${SCHEMA_D_APP_SQL}' LOOP
    RETURN QUERY EXECUTE format('UPDATE %I.${C} AS c SET vente_rappel = c.vente_rappel || jsonb_build_object(''envoye_le'', now()) '
      || 'WHERE c.etat = ''a_payer'' AND c.vente_rappel ? ''consenti_le'' AND NOT c.vente_rappel ? ''envoye_le'' AND c.vente_courriel IS NOT NULL '
      || 'AND c.created_at < now() - make_interval(mins => $1) AND c.created_at > now() - make_interval(hours => $2) '
      || 'AND NOT EXISTS (SELECT 1 FROM %I.${C} p WHERE lower(p.vente_courriel) = lower(c.vente_courriel) AND p.created_at > c.created_at) '
      || 'RETURNING %L::text, c.id::text, c.vente_courriel, c.vente_nom, c.vente_lignes, c.vente_montant_centimes, c.vente_devise, c.vente_rappel', s, s, s)
      USING p_apres, p_fenetre;
  END LOOP;
END $$;

-- Un rappel dont le courriel n'est pas parti se rend à la tournée suivante.
CREATE OR REPLACE FUNCTION public.app_rendre_le_rappel(p_schema TEXT, p_id TEXT)
RETURNS VOID
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF ${schemaRefuse} THEN RAISE EXCEPTION 'vente : identifiant refusé' USING ERRCODE = '22023'; END IF;
  EXECUTE format('UPDATE %I.${C} SET vente_rappel = vente_rappel - ''envoye_le'' WHERE id::text = $1', p_schema) USING p_id;
END $$;

-- Les articles d'un panier rappelé, à qui porte son jeton, tant que la commande est à payer.
CREATE OR REPLACE FUNCTION public.app_reprendre_un_panier(p_schema TEXT, p_id TEXT, p_jeton TEXT)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE v JSONB;
BEGIN
  IF ${schemaRefuse} OR length(coalesce(p_jeton, '')) < 32 THEN RETURN NULL; END IF;
  EXECUTE format('SELECT vente_lignes FROM %I.${C} WHERE id::text = $1 AND etat = ''a_payer'' AND vente_rappel ->> ''jeton'' = $2', p_schema)
    INTO v USING p_id, p_jeton;
  RETURN v;
END $$;

${['app_noter_le_rappel(TEXT, TEXT, TEXT, TEXT)', 'app_paniers_a_relancer(INTEGER, INTEGER)', 'app_rendre_le_rappel(TEXT, TEXT)', 'app_reprendre_un_panier(TEXT, TEXT, TEXT)']
  .map((f) => `REVOKE ALL ON FUNCTION public.${f} FROM PUBLIC, anon, authenticated;\nGRANT EXECUTE ON FUNCTION public.${f} TO service_role;`).join('\n')}

DO $rappel$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_available_extensions WHERE name = 'pg_cron')
     AND EXISTS (SELECT 1 FROM pg_catalog.pg_available_extensions WHERE name = 'pg_net') THEN
    CREATE EXTENSION IF NOT EXISTS pg_net;
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    PERFORM cron.schedule('vavi-rappel-des-paniers', '37 * * * *', $$SELECT net.http_post(url := '${ADRESSE_DES_RAPPELS}', body := '{}'::jsonb, timeout_milliseconds := 120000)$$);
  ELSE
    RAISE WARNING 'vavi : pg_cron ou pg_net absent, le rappel des paniers ne part pas seul';
  END IF;
END $rappel$;
NOTIFY pgrst, 'reload schema';
`;

/** PURE — le texte de la migration. */
export function laMigrationDesPaniersAbandonnes(): string {
  return [
    '-- LES PANIERS ABANDONNÉS — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/vente/les-paniers-abandonnes.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script. Rejouable.',
    SQL_DES_PANIERS_ABANDONNES.trim(), '',
  ].join('\n');
}

export interface PanierARappeler {
  readonly schema_de_l_app: string; readonly id: string; readonly courriel: string; readonly nom: string | null;
  readonly lignes: unknown; readonly montant: number | null; readonly devise: string | null;
  readonly rappel: { readonly projet?: unknown; readonly retour?: unknown; readonly jeton?: unknown } | null;
}

/** L'adresse qui rouvre le panier : sa page, et `reprendre=<commande>.<jeton>`. `null` : rien de sûr à rouvrir. PURE. */
export function lAdresseDeReprise(p: PanierARappeler): string | null {
  const retour = p.rappel?.retour, jeton = p.rappel?.jeton;
  if (typeof retour !== 'string' || typeof jeton !== 'string') return null;
  try {
    const u = new URL(retour);
    if (u.protocol !== 'https:' && u.hostname !== 'localhost') return null;
    u.searchParams.set('reprendre', `${p.id}.${jeton}`);
    return u.toString();
  } catch { return null; }
}

const MOTS = {
  fr: { sujet: (b: string) => `Votre panier vous attend chez ${b}`, bonjour: (n: string) => `Bonjour${n ? ` ${n}` : ''},`,
    corps: 'Vous avez laissé ces articles dans votre panier :', total: 'Total', reprendre: 'Reprendre votre commande :',
    pourquoi: (b: string) => `Vous recevez ce courriel, unique, parce que vous avez demandé un rappel en remplissant votre panier chez ${b}. Vous ne recevrez pas d’autre rappel pour ce panier.` },
  en: { sujet: (b: string) => `Your cart is waiting at ${b}`, bonjour: (n: string) => `Hello${n ? ` ${n}` : ''},`,
    corps: 'You left these items in your cart:', total: 'Total', reprendre: 'Pick up your order:',
    pourquoi: (b: string) => `You get this single email because you asked for a reminder when filling your cart at ${b}. You will get no other reminder for this cart.` },
} as const;

/** Le courriel d'un panier abandonné : ses articles, son total, le lien qui le rouvre, pourquoi il arrive. PURE. */
export function leCourrielDuRappel(p: PanierARappeler, boutique: { readonly nom: string; readonly langue: string; readonly devise: string }, lien: string) {
  const M = MOTS[boutique.langue === 'fr' ? 'fr' : 'en'];
  const montant = enDevise(boutique.langue, p.devise ?? boutique.devise);
  const lignes = Array.isArray(p.lignes) ? p.lignes as { libelle?: unknown; quantite?: unknown }[] : [];
  const prenom = (p.nom ?? '').trim().split(/\s+/)[0] ?? '';
  return {
    sujet: M.sujet(boutique.nom),
    texte: [M.bonjour(prenom), '', M.corps, ...lignes.map((l) => `- ${typeof l.quantite === 'number' ? l.quantite : 1} × ${String(l.libelle ?? '')}`),
      '', `${M.total} : ${montant(p.montant)}`, '', M.reprendre, lien, '', M.pourquoi(boutique.nom)].join('\n'),
  };
}

export type DependancesDesRappels = Pick<DependancesDeLaVente, 'rpc' | 'leProjet' | 'journal'> & {
  readonly courrier: (m: { readonly a: string; readonly sujet: string; readonly texte: string }) => Promise<boolean>;
};

/** POST /api/pay/rappels — la tournée : chaque panier pris part une fois ; un envoi manqué se rend à la tournée suivante. */
export async function relancerLesPaniers(d: DependancesDesRappels): Promise<{ readonly envoyes: number; readonly rates: number } | null> {
  const r = await d.rpc('app_paniers_a_relancer', { p_apres: ATTENTE_DU_RAPPEL_MINUTES, p_fenetre: FENETRE_DU_RAPPEL_HEURES });
  if (r.error) { d.journal(`[paniers] la tournée ne se lit pas : ${r.error.message}`); return null; }
  let envoyes = 0, rates = 0;
  for (const p of (r.data ?? []) as PanierARappeler[]) {
    const projet = typeof p.rappel?.projet === 'string' ? p.rappel.projet : '';
    const lu = projet && schemaDuProjet(projet) === p.schema_de_l_app ? await d.leProjet(projet) : null;
    let json: unknown = null;
    try { json = JSON.parse(lu?.lu && lu.valeur ? lu.valeur.appJson ?? 'null' : 'null'); } catch { json = null; }
    const m = lireLeManifeste(json);
    const b = m.ok ? laBoutique(m.manifeste) : null;
    const lien = lAdresseDeReprise(p);
    // Une boutique qui ne vend plus, un panier sans lien sûr : rien ne part, et il reste pris.
    if (!b || !lien) { d.journal(`[paniers] ${p.schema_de_l_app} — ${p.id.slice(0, 8)} non rappelé (${!b ? 'boutique illisible' : 'lien'})`); continue; }
    const c = leCourrielDuRappel(p, { nom: b.vendeur[0] ?? '', langue: b.langue, devise: b.devise }, lien);
    const ok = await d.courrier({ a: p.courriel, sujet: c.sujet, texte: c.texte }).catch(() => false);
    if (ok) envoyes++;
    else { rates++; await d.rpc('app_rendre_le_rappel', { p_schema: p.schema_de_l_app, p_id: p.id }); }
  }
  return { envoyes, rates };
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** POST /api/pay/<projet>/reprendre — `{ reprendre: "<commande>.<jeton>" }` : les articles du panier rappelé. */
export async function reprendreUnPanier(d: Pick<DependancesDeLaVente, 'rpc'>, projet: string, corps: Record<string, unknown>): Promise<{ readonly statut: number; readonly corps: Record<string, unknown> }> {
  const schema = schemaDuProjet(projet);
  const [id, jeton] = typeof corps.reprendre === 'string' ? corps.reprendre.split('.') : [];
  if (!schema || !id || !ID.test(id) || !jeton) return { statut: 404, corps: { error: 'this cart cannot be picked up' } };
  const r = await d.rpc('app_reprendre_un_panier', { p_schema: schema, p_id: id, p_jeton: jeton });
  if (r.error) return { statut: 503, corps: { error: 'try again in a moment' } };
  const lignes = Array.isArray(r.data) ? (r.data as { table?: unknown; id?: unknown; quantite?: unknown; option?: unknown }[])
    .filter((l) => typeof l.table === 'string' && typeof l.id === 'string')
    .map((l) => ({ table: l.table, id: l.id, quantite: typeof l.quantite === 'number' ? l.quantite : 1, ...(typeof l.option === 'string' ? { option: l.option } : {}) })) : null;
  return lignes ? { statut: 200, corps: { lignes } } : { statut: 404, corps: { error: 'this cart cannot be picked up' } };
}
