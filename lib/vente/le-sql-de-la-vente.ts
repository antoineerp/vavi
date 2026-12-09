// Repris de constructor-v13@5bb786e : lib/bascule/la-vente.ts (`SQL_DE_LA_VENTE`)
/**
 * LA VENTE DANS LA BASE DE LA PLATEFORME — des fonctions que la plateforme seule appelle (`service_role`), sur le schéma
 * d'une app : lire le prix, le libellé, le stock, le taux, le poids et les variantes des articles ; lire un code de remise ;
 * ouvrir la commande au prix lu ; la confirmer UNE fois par paiement (`commande_par_paiement`, que la base de l'app pose) ;
 * la compléter, décompter le stock, la facturer (une séquence sans trou), la relire.
 *
 * Ce qu'elles remplacent : la même vente de constructor-v13, où la table de la commande et sa colonne d'état étaient des
 * paramètres (une table d'app.json pouvait se payer). Dans vavi, la commande est la table que la plateforme pose
 * (`commande`, `lib/backend/app/la-commande.ts`) : son nom n'est plus un paramètre. Tout identifiant reçu est validé contre
 * son motif, puis cité (`%I`), jamais échappé. La migration est écrite par `scripts/ecrire-la-migration-du-socle.ts`.
 */
import { TABLE_DE_LA_COMMANDE, TRANSITION_DU_PAIEMENT } from '@/lib/backend/app/la-commande';
import { IDENTIFIANT_SQL, SCHEMA_D_APP_SQL } from '@/lib/relais/identifiant-sql';

export const CHEMIN_DE_LA_MIGRATION_DE_LA_VENTE = 'supabase/migrations/20261124140000_la_vente.sql';

const C = TABLE_DE_LA_COMMANDE;
const schemaRefuse = (p = 'p_schema') => `${p} IS NULL OR ${p} !~ '${SCHEMA_D_APP_SQL}'`;
const champRefuse = (p: string, optionnel = false) => (optionnel ? `(${p} IS NOT NULL AND ${p} !~ '${IDENTIFIANT_SQL}')` : `${p} IS NULL OR ${p} !~ '${IDENTIFIANT_SQL}'`);
const colonne = (p: string) => `CASE WHEN ${p} IS NULL THEN 'NULL' ELSE format('t.%I', ${p}) END`;

/** Les fonctions, avec leur signature : chacune n'est exécutable que par la plateforme. */
export const FONCTIONS_DE_LA_VENTE = [
  'app_articles_a_vendre(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT[])',
  'app_les_variantes(TEXT, TEXT, TEXT, TEXT[], TEXT[])',
  'app_remise_du_code(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT)',
  'app_commandes_du_courriel(TEXT, TEXT)',
  'app_ouvrir_une_commande(TEXT, UUID, JSONB, INTEGER, INTEGER, TEXT, TEXT, TEXT, JSONB, JSONB, TEXT, TEXT)',
  'app_confirmer_une_vente(TEXT, TEXT, TEXT, INTEGER, TEXT)',
  'app_completer_une_commande(TEXT, TEXT, TEXT, TEXT, JSONB, TEXT)',
  'app_decompter_le_stock(TEXT, TEXT, TEXT, TEXT, INTEGER)',
  'app_rembourser_une_commande(TEXT, TEXT, TEXT, INTEGER, TEXT)',
  'app_facturer_une_commande(TEXT, TEXT)',
  'app_lire_une_commande(TEXT, TEXT)',
] as const;

export const SQL_DE_LA_VENTE = String.raw`
-- Une vente confirmée, une fois par paiement : un second webhook pour la même session ne refait rien.
CREATE TABLE IF NOT EXISTS public.vavi_ventes_confirmees (
  session_id TEXT PRIMARY KEY,
  schema_de_l_app TEXT NOT NULL,
  commande TEXT NOT NULL,
  montant_centimes INTEGER NOT NULL,
  devise TEXT NOT NULL,
  confirmee_le TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.vavi_ventes_confirmees ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_ventes_confirmees FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.vavi_ventes_confirmees TO service_role;

-- Les articles tels que la base les porte : le prix, le libellé, et chaque champ que la table déclare.
CREATE OR REPLACE FUNCTION public.app_articles_a_vendre(p_schema TEXT, p_table TEXT, p_prix TEXT, p_libelle TEXT, p_stock TEXT, p_tva TEXT,
  p_poids TEXT, p_options TEXT, p_categorie TEXT, p_ids TEXT[])
RETURNS TABLE (id TEXT, prix NUMERIC, libelle TEXT, stock NUMERIC, tva NUMERIC, poids NUMERIC, options TEXT, categorie TEXT)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF ${schemaRefuse()} OR ${champRefuse('p_table')} OR ${champRefuse('p_prix')} OR ${champRefuse('p_libelle')}
     OR ${champRefuse('p_stock', true)} OR ${champRefuse('p_tva', true)} OR ${champRefuse('p_poids', true)} OR ${champRefuse('p_options', true)} OR ${champRefuse('p_categorie', true)} THEN
    RAISE EXCEPTION 'vente : identifiant refusé' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY EXECUTE format('SELECT t.id::text, t.%I::numeric, t.%I::text, (%s)::numeric, (%s)::numeric, (%s)::numeric, (%s)::text, (%s)::text FROM %I.%I t WHERE t.id::text = ANY($1)',
    p_prix, p_libelle, ${colonne('p_stock')}, ${colonne('p_tva')}, ${colonne('p_poids')}, ${colonne('p_options')}, ${colonne('p_categorie')}, p_schema, p_table) USING p_ids;
END $$;

-- Les variantes d'une table rattachée à l'article qu'elle décline (sa colonne <mère>_id) : celles du panier (p_ids) et
-- celles des articles du panier (p_meres), chacune avec son article.
CREATE OR REPLACE FUNCTION public.app_les_variantes(p_schema TEXT, p_table TEXT, p_mere TEXT, p_ids TEXT[], p_meres TEXT[])
RETURNS TABLE (id TEXT, mere TEXT)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF ${schemaRefuse()} OR ${champRefuse('p_table')} OR ${champRefuse('p_mere')} THEN
    RAISE EXCEPTION 'vente : identifiant refusé' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY EXECUTE format('SELECT t.id::text, t.%I::text FROM %I.%I t WHERE t.id::text = ANY($1) OR t.%I::text = ANY($2)',
    p_mere, p_schema, p_table, p_mere) USING coalesce(p_ids, '{}'::text[]), coalesce(p_meres, '{}'::text[]);
END $$;

-- Le code de remise saisi (sans tenir compte de la casse), encore actif et pas échu : ce qu'il retire, ses conditions (minimum,
-- usages au plus, première commande, cible) et les commandes payées qui l'ont déjà employé. Aucune ligne : il ne vaut pas.
CREATE OR REPLACE FUNCTION public.app_remise_du_code(p_schema TEXT, p_table TEXT, p_champ TEXT, p_code TEXT,
  p_pourcentage TEXT, p_montant TEXT, p_actif TEXT, p_fin TEXT, p_minimum TEXT, p_utilisations TEXT, p_premiere TEXT, p_cible TEXT)
RETURNS TABLE (pourcentage NUMERIC, montant NUMERIC, minimum NUMERIC, utilisations NUMERIC, premiere BOOLEAN, cible TEXT, usages INTEGER)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF ${schemaRefuse()} OR ${champRefuse('p_table')} OR ${champRefuse('p_champ')} OR ${champRefuse('p_pourcentage', true)}
     OR ${champRefuse('p_montant', true)} OR ${champRefuse('p_actif', true)} OR ${champRefuse('p_fin', true)} OR (p_pourcentage IS NULL) = (p_montant IS NULL)
     OR ${champRefuse('p_minimum', true)} OR ${champRefuse('p_utilisations', true)} OR ${champRefuse('p_premiere', true)} OR ${champRefuse('p_cible', true)} THEN
    RAISE EXCEPTION 'vente : remise refusée' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY EXECUTE format('SELECT (%s)::numeric, (%s)::numeric, (%s)::numeric, (%s)::numeric, (%s)::boolean, (%s)::text, '
    || '(SELECT count(*)::integer FROM %I.${C} c WHERE lower(btrim(c.vente_code)) = lower(btrim($1)) AND c.etat <> ALL (ARRAY[''a_payer'', ''annulee'']))'
    || ' FROM %I.%I t WHERE lower(btrim(t.%I::text)) = lower(btrim($1)) %s %s LIMIT 1',
    ${colonne('p_pourcentage')}, ${colonne('p_montant')}, ${colonne('p_minimum')}, ${colonne('p_utilisations')}, ${colonne('p_premiere')}, ${colonne('p_cible')},
    p_schema, p_schema, p_table, p_champ,
    CASE WHEN p_actif IS NULL THEN '' ELSE format('AND t.%I IS TRUE', p_actif) END,
    CASE WHEN p_fin IS NULL THEN '' ELSE format('AND (t.%I IS NULL OR t.%I::date >= current_date)', p_fin, p_fin) END) USING p_code;
END $$;

-- Les commandes payées d'une adresse e-mail : un code réservé à la première commande n'en veut aucune.
CREATE OR REPLACE FUNCTION public.app_commandes_du_courriel(p_schema TEXT, p_courriel TEXT)
RETURNS INTEGER
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE n INTEGER;
BEGIN
  IF ${schemaRefuse()} THEN RAISE EXCEPTION 'vente : identifiant refusé' USING ERRCODE = '22023'; END IF;
  EXECUTE format('SELECT count(*)::integer FROM %I.${C} c WHERE lower(btrim(c.vente_courriel)) = lower(btrim($1)) AND c.etat <> ALL (ARRAY[''a_payer'', ''annulee''])', p_schema)
    INTO n USING p_courriel;
  RETURN n;
END $$;

-- La commande que le panier ouvre, au prix lu : à ce compte (l'acheteur, ou le propriétaire pour un achat sans compte), à payer ;
-- le code de remise qu'elle emploie y est gardé, pour compter ses usages.
CREATE OR REPLACE FUNCTION public.app_ouvrir_une_commande(p_schema TEXT, p_compte UUID, p_lignes JSONB, p_montant INTEGER, p_livraison INTEGER,
  p_devise TEXT, p_courriel TEXT, p_nom TEXT, p_adresse JSONB, p_tva JSONB, p_mode TEXT, p_code TEXT)
RETURNS TEXT
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
DECLARE v_id TEXT;
BEGIN
  IF ${schemaRefuse()} THEN RAISE EXCEPTION 'vente : identifiant refusé' USING ERRCODE = '22023'; END IF;
  IF p_compte IS NULL THEN RAISE EXCEPTION 'vente : une commande a son compte' USING ERRCODE = '42501'; END IF;
  EXECUTE format('INSERT INTO %I.${C} (owner_id, vente_lignes, vente_montant_centimes, vente_livraison_centimes, vente_devise, vente_courriel, vente_nom, '
    || 'vente_adresse, vente_tva, vente_mode, vente_code) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id::text', p_schema)
    INTO v_id USING p_compte, p_lignes, p_montant, p_livraison, p_devise, p_courriel, p_nom, p_adresse, p_tva, p_mode, p_code;
  RETURN v_id;
END $$;

-- Le paiement confirmé : la base fait « ${TRANSITION_DU_PAIEMENT} » sur la commande, une fois par session de paiement.
CREATE OR REPLACE FUNCTION public.app_confirmer_une_vente(p_session TEXT, p_schema TEXT, p_id TEXT, p_montant INTEGER, p_devise TEXT)
RETURNS JSONB
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
DECLARE v_etat TEXT;
BEGIN
  IF coalesce(p_session, '') = '' OR p_id IS NULL THEN RAISE EXCEPTION 'vente : ni paiement ni commande' USING ERRCODE = '42501'; END IF;
  IF ${schemaRefuse()} THEN RAISE EXCEPTION 'vente : identifiant refusé' USING ERRCODE = '22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('vavi vente ' || p_session, 0));
  IF EXISTS (SELECT 1 FROM public.vavi_ventes_confirmees WHERE session_id = p_session) THEN RETURN jsonb_build_object('deja', true); END IF;
  EXECUTE format('SELECT %I.${C}_par_paiement($1, $2)', p_schema) INTO v_etat USING p_id, '${TRANSITION_DU_PAIEMENT}';
  INSERT INTO public.vavi_ventes_confirmees (session_id, schema_de_l_app, commande, montant_centimes, devise) VALUES (p_session, p_schema, p_id, p_montant, p_devise);
  RETURN jsonb_build_object('deja', v_etat = 'deja', 'etat', v_etat);
END $$;

-- Après le paiement : ce que la page de paiement a recueilli, là où l'acheteur n'a rien saisi ; la commande entière est rendue.
CREATE OR REPLACE FUNCTION public.app_completer_une_commande(p_schema TEXT, p_id TEXT, p_courriel TEXT, p_nom TEXT, p_adresse JSONB, p_session TEXT)
RETURNS JSONB
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
DECLARE v JSONB;
BEGIN
  IF ${schemaRefuse()} THEN RAISE EXCEPTION 'vente : identifiant refusé' USING ERRCODE = '22023'; END IF;
  EXECUTE format('UPDATE %I.${C} AS t SET vente_courriel = coalesce(vente_courriel, $2), vente_nom = coalesce(vente_nom, $3), '
    || 'vente_adresse = coalesce(vente_adresse, $4), vente_session = $5 WHERE id::text = $1 RETURNING to_jsonb(t)', p_schema)
    INTO v USING p_id, p_courriel, p_nom, p_adresse, p_session;
  RETURN v;
END $$;

-- Un remboursement fait chez Stripe, inscrit sur la commande une fois (par son identifiant Stripe) : Stripe est la vérité
-- de l'argent, la commande en garde la trace. Rend la liste des remboursements ; NULL : aucune commande.
CREATE OR REPLACE FUNCTION public.app_rembourser_une_commande(p_schema TEXT, p_id TEXT, p_remboursement TEXT, p_centimes INTEGER, p_motif TEXT)
RETURNS JSONB
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
DECLARE v JSONB; trouvee BOOLEAN;
BEGIN
  IF ${schemaRefuse()} OR coalesce(p_remboursement, '') = '' OR coalesce(p_centimes, 0) <= 0 THEN
    RAISE EXCEPTION 'vente : remboursement refusé' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_schema || ' remboursement ' || p_id, 0));
  EXECUTE format('SELECT true, coalesce(vente_remboursements, ''[]''::jsonb) FROM %I.${C} WHERE id::text = $1', p_schema) INTO trouvee, v USING p_id;
  IF trouvee IS NULL THEN RETURN NULL; END IF;
  IF v @> jsonb_build_array(jsonb_build_object('id', p_remboursement)) THEN RETURN v; END IF;
  v := v || jsonb_build_array(jsonb_build_object('id', p_remboursement, 'centimes', p_centimes, 'le', now(), 'motif', nullif(trim(coalesce(p_motif, '')), '')));
  EXECUTE format('UPDATE %I.${C} SET vente_remboursements = $2 WHERE id::text = $1', p_schema) USING p_id, v;
  RETURN v;
END $$;

-- Le stock décompté, jamais sous zéro ; une quantité négative le remet (un remboursement). Un stock vide (illimité) le reste.
CREATE OR REPLACE FUNCTION public.app_decompter_le_stock(p_schema TEXT, p_table TEXT, p_stock TEXT, p_id TEXT, p_quantite INTEGER)
RETURNS NUMERIC
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
DECLARE v NUMERIC;
BEGIN
  IF ${schemaRefuse()} OR ${champRefuse('p_table')} OR ${champRefuse('p_stock')} THEN RAISE EXCEPTION 'vente : identifiant refusé' USING ERRCODE = '22023'; END IF;
  EXECUTE format('UPDATE %I.%I SET %I = greatest(0, %I - $2) WHERE id::text = $1 AND %I IS NOT NULL RETURNING %I', p_schema, p_table, p_stock, p_stock, p_stock, p_stock)
    INTO v USING p_id, p_quantite;
  RETURN v;
END $$;

-- La facture : son numéro, une séquence sans trou par boutique, posé sous un verrou ; rejouée, la commande garde le sien.
-- Le jeton qui ouvre sa page naît avec elle.
CREATE OR REPLACE FUNCTION public.app_facturer_une_commande(p_schema TEXT, p_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
DECLARE v JSONB; n INTEGER; trouvee BOOLEAN; j TEXT;
BEGIN
  IF ${schemaRefuse()} THEN RAISE EXCEPTION 'vente : identifiant refusé' USING ERRCODE = '22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_schema || ' facture', 0));
  EXECUTE format('SELECT true, vente_facture, vente_jeton FROM %I.${C} WHERE id::text = $1', p_schema) INTO trouvee, v, j USING p_id;
  IF trouvee IS NULL THEN RETURN NULL; END IF;
  IF v IS NOT NULL THEN RETURN v || jsonb_build_object('jeton', j); END IF;
  EXECUTE format('SELECT coalesce(max((vente_facture ->> ''rang'')::integer), 0) + 1 FROM %I.${C} WHERE vente_facture IS NOT NULL', p_schema) INTO n;
  v := jsonb_build_object('rang', n, 'numero', to_char(now(), 'YYYY') || '-' || lpad(n::text, 6, '0'), 'emise_le', now());
  j := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  EXECUTE format('UPDATE %I.${C} SET vente_facture = $2, vente_jeton = $3 WHERE id::text = $1', p_schema) USING p_id, v, j;
  RETURN v || jsonb_build_object('jeton', j);
END $$;

-- Une commande lue par la plateforme : la ligne entière (sa facture, que la plateforme ne sert qu'à qui porte son jeton).
CREATE OR REPLACE FUNCTION public.app_lire_une_commande(p_schema TEXT, p_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE v JSONB;
BEGIN
  IF ${schemaRefuse()} THEN RAISE EXCEPTION 'vente : identifiant refusé' USING ERRCODE = '22023'; END IF;
  EXECUTE format('SELECT to_jsonb(t) FROM %I.${C} t WHERE t.id::text = $1', p_schema) INTO v USING p_id;
  RETURN v;
END $$;

${FONCTIONS_DE_LA_VENTE.map((f) => `REVOKE ALL ON FUNCTION public.${f} FROM PUBLIC, anon, authenticated;\nGRANT EXECUTE ON FUNCTION public.${f} TO service_role;`).join('\n')}
NOTIFY pgrst, 'reload schema';
`;

export const CHEMIN_DE_LA_MIGRATION_DES_REMISES = 'supabase/migrations/20261127110000_les_remises_fines.sql';

/**
 * PURE — LES REMISES FINES ET LA CATÉGORIE (27/11) : la colonne `vente_code` posée sur la commande de chaque boutique déjà là,
 * puis toute la vente rejouée (CREATE OR REPLACE) : les fonctions à leur nouvelle signature naissent à côté des anciennes,
 * que le code déjà déployé appelle encore jusqu'à son remplacement.
 */
export function laMigrationDesRemises(): string {
  return [
    '-- LES REMISES FINES — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/vente/le-sql-de-la-vente.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script. Rejouable.',
    String.raw`DO $$
DECLARE s TEXT;
BEGIN
  FOR s IN SELECT table_schema FROM information_schema.tables WHERE table_name = '${C}' AND table_schema ~ '${SCHEMA_D_APP_SQL}' LOOP
    EXECUTE format('ALTER TABLE %I.${C} ADD COLUMN IF NOT EXISTS vente_code TEXT', s);
  END LOOP;
END $$;`,
    SQL_DE_LA_VENTE.trim(), '',
  ].join('\n');
}

export const CHEMIN_DE_LA_MIGRATION_DU_REMBOURSEMENT = 'supabase/migrations/20261209170000_le_remboursement.sql';

/**
 * PURE — LE REMBOURSEMENT (09/12) : la colonne `vente_remboursements` posée sur la commande de chaque boutique déjà là, puis
 * toute la vente rejouée (CREATE OR REPLACE), dont `app_rembourser_une_commande` et le stock vide qui le reste. Rejouable.
 */
export function laMigrationDuRemboursement(): string {
  return [
    '-- LE REMBOURSEMENT — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/vente/le-sql-de-la-vente.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script. Rejouable.',
    String.raw`DO $$
DECLARE s TEXT;
BEGIN
  FOR s IN SELECT table_schema FROM information_schema.tables WHERE table_name = '${C}' AND table_schema ~ '${SCHEMA_D_APP_SQL}' LOOP
    EXECUTE format('ALTER TABLE %I.${C} ADD COLUMN IF NOT EXISTS vente_remboursements JSONB', s);
  END LOOP;
END $$;`,
    SQL_DE_LA_VENTE.trim(), '',
  ].join('\n');
}

/** PURE — le texte de la migration. */
export function laMigrationDeLaVente(): string {
  return [
    '-- LA VENTE — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/vente/le-sql-de-la-vente.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script.',
    SQL_DE_LA_VENTE.trim(), '',
  ].join('\n');
}
