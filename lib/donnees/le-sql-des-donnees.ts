/**
 * LE SQL DES DONNÉES DE LA CONSOLE — le propriétaire d'un projet lit et tient les lignes de son app, comme le « backend »
 * du tableau de bord de constructor-v13 (`components/dashboard/DataExplorer.tsx`, `/api/data`), qu'il remplace dans vavi.
 *
 * Trois fonctions réservées à `service_role` : la plateforme vérifie d'abord que le projet est au compte, puis appelle avec
 * le schéma qu'elle DÉRIVE du projet (`schemaDuProjet`), jamais un schéma reçu. Le schéma et la table sont validés puis
 * cités (`%I`) ; les valeurs passent en paramètres (`USING`), relues par le type de la colonne (`jsonb_populate_record`).
 * Les colonnes que la base tient (`id`, `created_at`, `owner_id`, `auteur`, `organisation_id`, `etat`) ne s'écrivent pas
 * ici ; une ligne à cycle ne change et ne part que dans ses états ouverts (`p_ouverts`), comme pour l'app.
 */
export const CHEMIN_DE_LA_MIGRATION_DES_DONNEES = 'supabase/migrations/20261125090000_les_donnees_de_la_console.sql';

export const SQL_DES_DONNEES = String.raw`
CREATE OR REPLACE FUNCTION public.vavi_console_la_table(p_schema TEXT, p_table TEXT)
RETURNS VOID LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF p_schema IS NULL OR p_schema !~ '^app_[a-z0-9_]{1,59}$' THEN RAISE EXCEPTION 'données : schéma refusé' USING ERRCODE = '22023'; END IF;
  IF p_table IS NULL OR p_table !~ '^[a-z_][a-z0-9_]{0,62}$' OR NOT EXISTS (SELECT 1 FROM information_schema.tables t
    WHERE t.table_schema = p_schema AND t.table_name = p_table AND t.table_type = 'BASE TABLE') THEN
    RAISE EXCEPTION 'données : table inconnue' USING ERRCODE = '22023';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.vavi_console_lire(p_schema TEXT, p_table TEXT, p_cherche TEXT, p_decalage INT, p_limite INT)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_filtre TEXT := '';
  v_motif TEXT := NULL;
  v_total BIGINT;
  v_lignes JSONB;
BEGIN
  PERFORM public.vavi_console_la_table(p_schema, p_table);
  IF coalesce(btrim(p_cherche), '') <> '' THEN
    v_motif := '%' || replace(replace(replace(btrim(p_cherche), '\', '\\'), '%', '\%'), '_', '\_') || '%';
    v_filtre := ' WHERE to_jsonb(x)::text ILIKE $1';
  END IF;
  EXECUTE format('SELECT count(*) FROM %I.%I x', p_schema, p_table) || v_filtre INTO v_total USING v_motif;
  EXECUTE format('SELECT coalesce(jsonb_agg(to_jsonb(y)), ''[]''::jsonb) FROM (SELECT x.* FROM %I.%I x', p_schema, p_table) || v_filtre
    || ' ORDER BY x.created_at DESC, x.id LIMIT $2 OFFSET $3) y'
    INTO v_lignes USING v_motif, least(greatest(coalesce(p_limite, 50), 1), 5000), greatest(coalesce(p_decalage, 0), 0);
  RETURN jsonb_build_object('total', v_total, 'lignes', v_lignes);
END $$;

CREATE OR REPLACE FUNCTION public.vavi_console_ecrire(p_schema TEXT, p_table TEXT, p_id UUID, p_valeurs JSONB, p_proprietaire UUID, p_ouverts TEXT[])
RETURNS JSONB LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_cle TEXT;
  v_colonnes TEXT;
  v_lues TEXT;
  v_ligne JSONB;
  v_garde TEXT := '';
BEGIN
  PERFORM public.vavi_console_la_table(p_schema, p_table);
  IF p_valeurs IS NULL OR jsonb_typeof(p_valeurs) <> 'object' OR p_valeurs = '{}'::jsonb THEN RAISE EXCEPTION 'données : aucune valeur' USING ERRCODE = '22023'; END IF;
  FOR v_cle IN SELECT jsonb_object_keys(p_valeurs) LOOP
    IF v_cle IN ('id', 'created_at', 'owner_id', 'auteur', 'organisation_id', 'etat') OR NOT EXISTS (SELECT 1 FROM information_schema.columns c
      WHERE c.table_schema = p_schema AND c.table_name = p_table AND c.column_name = v_cle) THEN
      RAISE EXCEPTION 'données : la colonne « % » ne s''écrit pas ici', v_cle USING ERRCODE = '22023';
    END IF;
  END LOOP;
  SELECT string_agg(format('%I', k), ', ' ORDER BY k), string_agg(format('r.%I', k), ', ' ORDER BY k) INTO v_colonnes, v_lues FROM jsonb_object_keys(p_valeurs) k;
  IF p_id IS NULL THEN
    EXECUTE format('INSERT INTO %I.%I AS x (owner_id, %s) SELECT $2, %s FROM jsonb_populate_record(NULL::%I.%I, $1) r RETURNING to_jsonb(x)',
      p_schema, p_table, v_colonnes, v_lues, p_schema, p_table) INTO v_ligne USING p_valeurs, p_proprietaire;
  ELSE
    IF p_ouverts IS NOT NULL THEN v_garde := ' AND x.etat = ANY($3)'; END IF;
    EXECUTE format('UPDATE %I.%I AS x SET (%s) = (SELECT %s FROM jsonb_populate_record(NULL::%I.%I, $1) r) WHERE x.id = $2',
      p_schema, p_table, v_colonnes, v_lues, p_schema, p_table) || v_garde || ' RETURNING to_jsonb(x)' INTO v_ligne USING p_valeurs, p_id, p_ouverts;
  END IF;
  RETURN v_ligne;
END $$;

CREATE OR REPLACE FUNCTION public.vavi_console_supprimer(p_schema TEXT, p_table TEXT, p_id UUID, p_ouverts TEXT[])
RETURNS BOOLEAN LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
DECLARE v_n INT;
BEGIN
  PERFORM public.vavi_console_la_table(p_schema, p_table);
  EXECUTE format('DELETE FROM %I.%I x WHERE x.id = $1', p_schema, p_table) || CASE WHEN p_ouverts IS NULL THEN '' ELSE ' AND x.etat = ANY($2)' END
    USING p_id, p_ouverts;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n > 0;
END $$;

REVOKE ALL ON FUNCTION public.vavi_console_la_table(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.vavi_console_lire(TEXT, TEXT, TEXT, INT, INT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.vavi_console_ecrire(TEXT, TEXT, UUID, JSONB, UUID, TEXT[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.vavi_console_supprimer(TEXT, TEXT, UUID, TEXT[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vavi_console_la_table(TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.vavi_console_lire(TEXT, TEXT, TEXT, INT, INT) TO service_role;
GRANT EXECUTE ON FUNCTION public.vavi_console_ecrire(TEXT, TEXT, UUID, JSONB, UUID, TEXT[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.vavi_console_supprimer(TEXT, TEXT, UUID, TEXT[]) TO service_role;
NOTIFY pgrst, 'reload schema';
`;

/** PURE — le texte de la migration. */
export function laMigrationDesDonnees(): string {
  return ['-- LES DONNÉES DE LA CONSOLE — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/donnees/le-sql-des-donnees.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script.', SQL_DES_DONNEES.trim(), ''].join('\n');
}

export const CHEMIN_DE_LA_MIGRATION_DU_PLANNING = 'supabase/migrations/20261127090000_le_planning_de_la_console.sql';

/**
 * Le planning de la console (27/11) : les lignes d'une table à période qui touchent une fenêtre, triées par leur début,
 * 2 000 au plus. Les deux colonnes de la période sont validées (elles existent, ce sont des dates) puis citées ; la
 * fenêtre passe en paramètres. Une date seule couvre sa journée : la fin est prise un jour plus loin, la page trie.
 */
export const SQL_DU_PLANNING = String.raw`
CREATE OR REPLACE FUNCTION public.vavi_console_periode(p_schema TEXT, p_table TEXT, p_debut TEXT, p_fin TEXT, p_du TIMESTAMPTZ, p_au TIMESTAMPTZ)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_lignes JSONB;
  v_dates INT;
BEGIN
  PERFORM public.vavi_console_la_table(p_schema, p_table);
  SELECT count(*) INTO v_dates FROM information_schema.columns c WHERE c.table_schema = p_schema AND c.table_name = p_table
    AND c.column_name IN (p_debut, p_fin) AND c.data_type IN ('date', 'timestamp with time zone');
  IF v_dates <> (CASE WHEN p_debut = p_fin THEN 1 ELSE 2 END) THEN
    RAISE EXCEPTION 'données : la période se lit sur deux colonnes de date' USING ERRCODE = '22023';
  END IF;
  IF p_du IS NULL OR p_au IS NULL OR p_au <= p_du OR p_au - p_du > interval '62 days' THEN
    RAISE EXCEPTION 'données : une fenêtre de 62 jours au plus' USING ERRCODE = '22023';
  END IF;
  EXECUTE format('SELECT coalesce(jsonb_agg(to_jsonb(y) ORDER BY y.%I, y.id), ''[]''::jsonb) FROM (SELECT x.* FROM %I.%I x '
      || 'WHERE x.%I::timestamptz < $2 AND (coalesce(x.%I, x.%I)::timestamptz + interval ''1 day'') > $1 ORDER BY x.%I, x.id LIMIT 2000) y',
    p_debut, p_schema, p_table, p_debut, p_fin, p_debut, p_debut) INTO v_lignes USING p_du, p_au;
  RETURN v_lignes;
END $$;
REVOKE ALL ON FUNCTION public.vavi_console_periode(TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vavi_console_periode(TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ) TO service_role;
NOTIFY pgrst, 'reload schema';
`;

/** PURE — la migration du planning. */
export function laMigrationDuPlanning(): string {
  return ['-- LE PLANNING DE LA CONSOLE — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/donnees/le-sql-des-donnees.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script.', SQL_DU_PLANNING.trim(), ''].join('\n');
}

export const CHEMIN_DE_LA_MIGRATION_DE_LA_CORBEILLE_DES_LIGNES = 'supabase/migrations/20261203150000_la_corbeille_des_lignes.sql';
export const JOURS_DE_LA_CORBEILLE_DES_LIGNES = 30;
/** Au plus, en un geste (« toutes les lignes » d'une table comprises). */
export const LIGNES_SUPPRIMEES_AU_PLUS = 20_000;

/**
 * LA CORBEILLE DES LIGNES (Antoine, 03/12 : « supprimer les lignes une par une, ou toutes les lignes »). Remplace
 * `vavi_console_supprimer`, qui effaçait une seule ligne pour de bon.
 *   · supprimer : les lignes choisies (ou toutes, ou toutes celles que la recherche trouve) partent d'un coup ; avant,
 *     chacune est gardée telle quelle, avec ce que sa suppression entraîne dans l'app (ses lignes rattachées, effacées en
 *     cascade, et les références qui la désignaient, remises à vide) ; une ligne à cycle ne part que dans ses états ouverts ;
 *   · restaurer, pendant 30 jours : tout revient d'un coup, sous les mêmes identifiants (les liens tiennent), sans réveiller
 *     un agent ; si la base refuse (une valeur unique reprise depuis), rien ne revient et le lot reste à la corbeille ;
 *   · au-delà de 30 jours, le lot s'efface, à la suppression suivante (pas de tâche de nuit à tenir).
 * Réservé à `service_role`, comme les autres fonctions de la console ; la table de la corbeille n'est ouverte à personne.
 */
export const SQL_DE_LA_CORBEILLE_DES_LIGNES = String.raw`
CREATE TABLE IF NOT EXISTS public.vavi_lignes_a_la_corbeille (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  lot UUID NOT NULL,
  schema_app TEXT NOT NULL,
  table_app TEXT NOT NULL,
  -- 0 : la table où la personne a supprimé ; 1, 2… : les lignes rattachées parties en cascade (restaurées après leur mère).
  rang INT NOT NULL,
  ligne JSONB NOT NULL,
  -- Une référence remise à vide par la suppression : la colonne à remplir de nouveau ({ id, <colonne> } dans ligne).
  remettre TEXT,
  supprime_le TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vavi_lignes_a_la_corbeille_lot ON public.vavi_lignes_a_la_corbeille (schema_app, lot);
CREATE INDEX IF NOT EXISTS vavi_lignes_a_la_corbeille_le ON public.vavi_lignes_a_la_corbeille (supprime_le);
ALTER TABLE public.vavi_lignes_a_la_corbeille ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_lignes_a_la_corbeille FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.vavi_lignes_a_la_corbeille TO service_role;

-- Garder des lignes (désignées par leurs id) et, en suivant les clés étrangères de la base, ce que leur suppression
-- entraîne. Cinq rangs au plus (une table qui se désigne elle-même ne boucle pas).
CREATE OR REPLACE FUNCTION public.vavi_console_garder(p_lot UUID, p_schema TEXT, p_table TEXT, p_ids UUID[], p_rang INT)
RETURNS VOID LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  f RECORD;
  v_filles UUID[];
BEGIN
  EXECUTE format('INSERT INTO public.vavi_lignes_a_la_corbeille (lot, schema_app, table_app, rang, ligne) SELECT $1, $2, $3, $4, to_jsonb(x) FROM %I.%I x WHERE x.id = ANY($5)', p_schema, p_table)
    USING p_lot, p_schema, p_table, p_rang, p_ids;
  IF p_rang >= 5 THEN RETURN; END IF;
  FOR f IN
    SELECT cn.nspname AS schema_fille, cl.relname AS table_fille, a.attname AS colonne, c.confdeltype AS geste,
      EXISTS (SELECT 1 FROM pg_catalog.pg_attribute i WHERE i.attrelid = c.conrelid AND i.attname = 'id' AND i.atttypid = 'uuid'::regtype AND NOT i.attisdropped) AS id_uuid
    FROM pg_catalog.pg_constraint c
    JOIN pg_catalog.pg_class cl ON cl.oid = c.conrelid
    JOIN pg_catalog.pg_namespace cn ON cn.oid = cl.relnamespace
    JOIN pg_catalog.pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.contype = 'f' AND cardinality(c.conkey) = 1 AND c.confdeltype IN ('c', 'n')
      AND c.confrelid = (SELECT t.oid FROM pg_catalog.pg_class t JOIN pg_catalog.pg_namespace n ON n.oid = t.relnamespace WHERE n.nspname = p_schema AND t.relname = p_table)
      AND cn.nspname = p_schema
  LOOP
    IF f.geste = 'n' THEN
      IF f.id_uuid THEN
        EXECUTE format('INSERT INTO public.vavi_lignes_a_la_corbeille (lot, schema_app, table_app, rang, ligne, remettre) SELECT $1, $2, $3, $4, jsonb_build_object(''id'', y.id, %L, y.%I), %L FROM %I.%I y WHERE y.%I = ANY($5)',
          f.colonne, f.colonne, f.colonne, f.schema_fille, f.table_fille, f.colonne) USING p_lot, p_schema, f.table_fille, p_rang + 1, p_ids;
      END IF;
    ELSIF f.id_uuid THEN
      EXECUTE format('SELECT coalesce(array_agg(y.id), ''{}'') FROM %I.%I y WHERE y.%I = ANY($1)', f.schema_fille, f.table_fille, f.colonne) INTO v_filles USING p_ids;
      IF cardinality(v_filles) > 0 THEN PERFORM public.vavi_console_garder(p_lot, p_schema, f.table_fille, v_filles, p_rang + 1); END IF;
    ELSE
      -- Une table sans id UUID (le journal d'un cycle) : ses lignes sont gardées, rien ne la désigne.
      EXECUTE format('INSERT INTO public.vavi_lignes_a_la_corbeille (lot, schema_app, table_app, rang, ligne) SELECT $1, $2, $3, $4, to_jsonb(y) FROM %I.%I y WHERE y.%I = ANY($5)',
        f.schema_fille, f.table_fille, f.colonne) USING p_lot, p_schema, f.table_fille, p_rang + 1, p_ids;
    END IF;
  END LOOP;
END $$;

-- Supprimer des lignes : celles de p_ids, ou (p_toutes) toutes celles que la recherche p_cherche trouve (toute la table
-- sans recherche). Rend { supprimees, gardees (figées par leur cycle), lot }.
CREATE OR REPLACE FUNCTION public.vavi_console_supprimer_lignes(p_schema TEXT, p_table TEXT, p_ids UUID[], p_toutes BOOLEAN, p_cherche TEXT, p_ouverts TEXT[])
RETURNS JSONB LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_lot UUID := gen_random_uuid();
  v_filtre TEXT;
  v_motif TEXT := NULL;
  v_visees BIGINT;
  v_ids UUID[];
  v_n INT;
BEGIN
  PERFORM public.vavi_console_la_table(p_schema, p_table);
  DELETE FROM public.vavi_lignes_a_la_corbeille WHERE supprime_le < now() - interval '${JOURS_DE_LA_CORBEILLE_DES_LIGNES} days';
  IF coalesce(p_toutes, false) THEN
    v_filtre := 'true';
    IF coalesce(btrim(p_cherche), '') <> '' THEN
      v_motif := '%' || replace(replace(replace(btrim(p_cherche), '\', '\\'), '%', '\%'), '_', '\_') || '%';
      v_filtre := 'to_jsonb(x)::text ILIKE $2';
    END IF;
  ELSE
    IF p_ids IS NULL OR cardinality(p_ids) = 0 THEN RAISE EXCEPTION 'données : aucune ligne choisie' USING ERRCODE = '22023'; END IF;
    v_filtre := 'x.id = ANY($1)';
  END IF;
  EXECUTE format('SELECT count(*) FROM %I.%I x WHERE ', p_schema, p_table) || v_filtre INTO v_visees USING p_ids, v_motif;
  IF v_visees > ${LIGNES_SUPPRIMEES_AU_PLUS} THEN
    RAISE EXCEPTION 'données : ${LIGNES_SUPPRIMEES_AU_PLUS} lignes au plus en une fois (% visées) ; cherchez pour en choisir moins', v_visees USING ERRCODE = '22023';
  END IF;
  EXECUTE format('SELECT coalesce(array_agg(x.id), ''{}'') FROM %I.%I x WHERE ', p_schema, p_table) || v_filtre
    || CASE WHEN p_ouverts IS NULL THEN '' ELSE ' AND x.etat = ANY($3)' END INTO v_ids USING p_ids, v_motif, p_ouverts;
  IF cardinality(v_ids) > 0 THEN
    PERFORM public.vavi_console_garder(v_lot, p_schema, p_table, v_ids, 0);
    EXECUTE format('DELETE FROM %I.%I x WHERE x.id = ANY($1)', p_schema, p_table) USING v_ids;
  END IF;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF cardinality(v_ids) = 0 THEN v_n := 0; END IF;
  RETURN jsonb_build_object('supprimees', v_n, 'gardees', v_visees - v_n, 'lot', CASE WHEN v_n > 0 THEN v_lot END);
END $$;

-- Restaurer un lot : les lignes reviennent sous leurs identifiants, mères d'abord, puis les références remises ; aucun
-- agent ne se réveille. Rend le nombre de lignes revenues dans la table d'origine (0 : lot inconnu ou expiré).
CREATE OR REPLACE FUNCTION public.vavi_console_restaurer_lignes(p_schema TEXT, p_lot UUID)
RETURNS INT LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  g RECORD;
  r RECORD;
  v_colonnes TEXT;
  v_lues TEXT;
  v_n INT := 0;
BEGIN
  IF p_schema IS NULL OR p_schema !~ '^app_[a-z0-9_]{1,59}$' THEN RAISE EXCEPTION 'données : schéma refusé' USING ERRCODE = '22023'; END IF;
  PERFORM set_config('vavi.par_un_agent', 'oui', true);
  FOR g IN SELECT k.table_app, k.rang, count(*) AS n FROM public.vavi_lignes_a_la_corbeille k
    WHERE k.schema_app = p_schema AND k.lot = p_lot AND k.remettre IS NULL AND k.supprime_le > now() - interval '${JOURS_DE_LA_CORBEILLE_DES_LIGNES} days'
    GROUP BY k.table_app, k.rang ORDER BY k.rang, k.table_app
  LOOP
    PERFORM public.vavi_console_la_table(p_schema, g.table_app);
    SELECT string_agg(format('%I', c.column_name), ', ' ORDER BY c.ordinal_position), string_agg(format('r.%I', c.column_name), ', ' ORDER BY c.ordinal_position)
      INTO v_colonnes, v_lues FROM information_schema.columns c
      WHERE c.table_schema = p_schema AND c.table_name = g.table_app AND c.is_generated = 'NEVER';
    -- Une ligne gardée deux fois (atteinte par deux liens) ne revient qu'une fois.
    EXECUTE format('INSERT INTO %I.%I (%s) OVERRIDING SYSTEM VALUE SELECT %s FROM public.vavi_lignes_a_la_corbeille k, jsonb_populate_record(NULL::%I.%I, k.ligne) r'
        || ' WHERE k.schema_app = $1 AND k.lot = $2 AND k.table_app = $3 AND k.rang = $4 AND k.remettre IS NULL ON CONFLICT (id) DO NOTHING',
      p_schema, g.table_app, v_colonnes, v_lues, p_schema, g.table_app)
      USING p_schema, p_lot, g.table_app, g.rang;
    IF g.rang = 0 THEN v_n := v_n + g.n; END IF;
  END LOOP;
  FOR r IN SELECT k.table_app, k.remettre, k.ligne FROM public.vavi_lignes_a_la_corbeille k
    WHERE k.schema_app = p_schema AND k.lot = p_lot AND k.remettre IS NOT NULL AND k.supprime_le > now() - interval '${JOURS_DE_LA_CORBEILLE_DES_LIGNES} days'
  LOOP
    PERFORM public.vavi_console_la_table(p_schema, r.table_app);
    EXECUTE format('UPDATE %I.%I y SET %I = (jsonb_populate_record(NULL::%I.%I, $1)).%I WHERE y.id = ($1 ->> ''id'')::uuid AND y.%I IS NULL',
      p_schema, r.table_app, r.remettre, p_schema, r.table_app, r.remettre, r.remettre) USING r.ligne;
  END LOOP;
  DELETE FROM public.vavi_lignes_a_la_corbeille k WHERE k.schema_app = p_schema AND k.lot = p_lot;
  RETURN v_n;
END $$;

-- Les derniers lots d'une table (dix au plus, encore restaurables) : { lot, nombre, le }.
CREATE OR REPLACE FUNCTION public.vavi_console_corbeille(p_schema TEXT, p_table TEXT)
RETURNS JSONB LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('lot', l.lot, 'nombre', l.nombre, 'le', l.le) ORDER BY l.le DESC), '[]'::jsonb) FROM (
    SELECT k.lot, count(*) AS nombre, max(k.supprime_le) AS le FROM public.vavi_lignes_a_la_corbeille k
    WHERE k.schema_app = p_schema AND k.table_app = p_table AND k.rang = 0 AND k.remettre IS NULL AND k.supprime_le > now() - interval '${JOURS_DE_LA_CORBEILLE_DES_LIGNES} days'
    GROUP BY k.lot ORDER BY max(k.supprime_le) DESC LIMIT 10) l;
$$;

REVOKE ALL ON FUNCTION public.vavi_console_garder(UUID, TEXT, TEXT, UUID[], INT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.vavi_console_supprimer_lignes(TEXT, TEXT, UUID[], BOOLEAN, TEXT, TEXT[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.vavi_console_restaurer_lignes(TEXT, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.vavi_console_corbeille(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vavi_console_garder(UUID, TEXT, TEXT, UUID[], INT) TO service_role;
GRANT EXECUTE ON FUNCTION public.vavi_console_supprimer_lignes(TEXT, TEXT, UUID[], BOOLEAN, TEXT, TEXT[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.vavi_console_restaurer_lignes(TEXT, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.vavi_console_corbeille(TEXT, TEXT) TO service_role;
NOTIFY pgrst, 'reload schema';
`;

/** PURE — la migration de la corbeille des lignes. */
export function laMigrationDeLaCorbeilleDesLignes(): string {
  return ['-- LA CORBEILLE DES LIGNES DE LA CONSOLE — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/donnees/le-sql-des-donnees.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script.', SQL_DE_LA_CORBEILLE_DES_LIGNES.trim(), ''].join('\n');
}
