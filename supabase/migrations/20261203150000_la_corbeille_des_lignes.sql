-- LA CORBEILLE DES LIGNES DE LA CONSOLE — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/donnees/le-sql-des-donnees.ts.
-- Ne pas modifier à la main : modifier la source, puis relancer le script.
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
  DELETE FROM public.vavi_lignes_a_la_corbeille WHERE supprime_le < now() - interval '30 days';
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
  IF v_visees > 20000 THEN
    RAISE EXCEPTION 'données : 20000 lignes au plus en une fois (% visées) ; cherchez pour en choisir moins', v_visees USING ERRCODE = '22023';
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
    WHERE k.schema_app = p_schema AND k.lot = p_lot AND k.remettre IS NULL AND k.supprime_le > now() - interval '30 days'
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
    WHERE k.schema_app = p_schema AND k.lot = p_lot AND k.remettre IS NOT NULL AND k.supprime_le > now() - interval '30 days'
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
    WHERE k.schema_app = p_schema AND k.table_app = p_table AND k.rang = 0 AND k.remettre IS NULL AND k.supprime_le > now() - interval '30 days'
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
