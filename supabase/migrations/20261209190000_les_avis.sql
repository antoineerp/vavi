-- LES AVIS D’ACHETEURS VÉRIFIÉS — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/vente/les-avis.ts.
-- Ne pas modifier à la main : modifier la source, puis relancer le script. Rejouable.
DO $$
DECLARE s TEXT;
BEGIN
  FOR s IN SELECT table_schema FROM information_schema.tables WHERE table_name = 'commande' AND table_schema ~ '^app_[a-z0-9_]{1,59}$' LOOP
    EXECUTE format('ALTER TABLE %I.commande ADD COLUMN IF NOT EXISTS vente_avis JSONB', s);
  END LOOP;
END $$;

-- Un avis déposé : la commande payée, son jeton, une ligne qu'elle a achetée. Un avis par article ; le dernier remplace le
-- précédent, sauf un avis que la boutique a masqué.
CREATE OR REPLACE FUNCTION public.app_deposer_un_avis(p_schema TEXT, p_id TEXT, p_jeton TEXT, p_ligne_table TEXT, p_ligne_id TEXT, p_avis JSONB)
RETURNS BOOLEAN
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
DECLARE n INTEGER;
BEGIN
  IF p_schema IS NULL OR p_schema !~ '^app_[a-z0-9_]{1,59}$' OR length(coalesce(p_jeton, '')) < 32 OR jsonb_typeof(p_avis) <> 'object'
     OR jsonb_typeof(p_avis -> 'note') <> 'number' OR (p_avis ->> 'note')::numeric NOT IN (1, 2, 3, 4, 5)
     OR jsonb_typeof(p_avis -> 'table') <> 'string' OR jsonb_typeof(p_avis -> 'id') <> 'string'
     OR length(coalesce(p_avis ->> 'texte', '')) > 2000 THEN RETURN false; END IF;
  EXECUTE format('UPDATE %I.commande SET vente_avis = coalesce(vente_avis, ''{}''::jsonb) || jsonb_build_object(''avis'', '
    || 'coalesce((SELECT jsonb_agg(a) FROM jsonb_array_elements(coalesce(vente_avis -> ''avis'', ''[]''::jsonb)) a '
    || 'WHERE NOT (a ->> ''table'' = $4 ->> ''table'' AND a ->> ''id'' = $4 ->> ''id'')), ''[]''::jsonb) || jsonb_build_array($4 || jsonb_build_object(''le'', now()))) '
    || 'WHERE id::text = $1 AND vente_jeton = $2 AND etat IN (''payee'', ''expediee'', ''livree'') '
    || 'AND vente_lignes @> jsonb_build_array(jsonb_build_object(''table'', $3, ''id'', $5)) '
    || 'AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(vente_avis -> ''avis'', ''[]''::jsonb)) a '
    || 'WHERE a ->> ''table'' = $4 ->> ''table'' AND a ->> ''id'' = $4 ->> ''id'' AND a ? ''masque'')', p_schema)
    USING p_id, p_jeton, p_ligne_table, p_avis - 'le' - 'masque', p_ligne_id;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n = 1;
END $$;

-- Les avis d'un article, des commandes payées, les plus récents d'abord ; masqués compris (la plateforme les compte).
CREATE OR REPLACE FUNCTION public.app_les_avis(p_schema TEXT, p_table TEXT, p_id TEXT)
RETURNS TABLE (note INTEGER, texte TEXT, ligne TEXT, nom TEXT, le TIMESTAMPTZ, masque BOOLEAN)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF p_schema IS NULL OR p_schema !~ '^app_[a-z0-9_]{1,59}$' THEN RAISE EXCEPTION 'vente : identifiant refusé' USING ERRCODE = '22023'; END IF;
  RETURN QUERY EXECUTE format('SELECT (a ->> ''note'')::integer, a ->> ''texte'', a ->> ''ligne'', c.vente_nom, (a ->> ''le'')::timestamptz, a ? ''masque'' '
    || 'FROM %I.commande c, jsonb_array_elements(CASE WHEN jsonb_typeof(c.vente_avis -> ''avis'') = ''array'' THEN c.vente_avis -> ''avis'' ELSE ''[]''::jsonb END) a '
    || 'WHERE c.etat IN (''payee'', ''expediee'', ''livree'') AND a ->> ''table'' = $1 AND a ->> ''id'' = $2 ORDER BY 5 DESC LIMIT 500', p_schema) USING p_table, p_id;
END $$;

-- Les commandes à inviter, PRISES avant l'envoi (invite_le) : payées depuis p_apres jours et moins de p_fenetre, avec une
-- adresse et un jeton, pas remboursées en entier, jamais invitées. Une tournée ne les rend qu'une fois.
CREATE OR REPLACE FUNCTION public.app_avis_a_demander(p_apres INTEGER, p_fenetre INTEGER)
RETURNS TABLE (schema_de_l_app TEXT, projet TEXT, id TEXT, courriel TEXT, nom TEXT, lignes JSONB, jeton TEXT)
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
DECLARE s TEXT; pr TEXT;
BEGIN
  FOR s, pr IN SELECT c.table_schema, p.id::text FROM information_schema.columns c
    JOIN public.vavi_projets p ON 'app_' || replace(left(p.id::text, 20), '-', '_') = c.table_schema
    WHERE c.table_name = 'commande' AND c.column_name = 'vente_avis' AND c.table_schema ~ '^app_[a-z0-9_]{1,59}$' LOOP
    RETURN QUERY EXECUTE format('UPDATE %I.commande AS c SET vente_avis = coalesce(c.vente_avis, ''{}''::jsonb) || jsonb_build_object(''invite_le'', now()) '
      || 'WHERE c.etat IN (''payee'', ''expediee'', ''livree'') AND c.vente_courriel IS NOT NULL AND length(coalesce(c.vente_jeton, '''')) >= 32 '
      || 'AND NOT coalesce(c.vente_avis ? ''invite_le'' OR c.vente_avis ? ''sans_invitation'', false) '
      || 'AND c.created_at < now() - make_interval(days => $1) AND c.created_at > now() - make_interval(days => $2) '
      || 'AND coalesce((SELECT sum((r ->> ''centimes'')::integer) FROM jsonb_array_elements(CASE WHEN jsonb_typeof(c.vente_remboursements) = ''array'' THEN c.vente_remboursements ELSE ''[]''::jsonb END) r), 0) < coalesce(c.vente_montant_centimes, 1) '
      || 'RETURNING %L::text, %L::text, c.id::text, c.vente_courriel, c.vente_nom, c.vente_lignes, c.vente_jeton', s, s, pr)
      USING p_apres, p_fenetre;
  END LOOP;
END $$;

-- Une invitation qui n'est pas partie se rend à la tournée suivante ; celle d'une boutique sans avis est close sans envoi.
CREATE OR REPLACE FUNCTION public.app_rendre_l_invitation(p_schema TEXT, p_id TEXT, p_close BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF p_schema IS NULL OR p_schema !~ '^app_[a-z0-9_]{1,59}$' THEN RAISE EXCEPTION 'vente : identifiant refusé' USING ERRCODE = '22023'; END IF;
  EXECUTE format('UPDATE %I.commande SET vente_avis = (vente_avis - ''invite_le'') || CASE WHEN $2 THEN jsonb_build_object(''sans_invitation'', now()) ELSE ''{}''::jsonb END '
    || 'WHERE id::text = $1 AND vente_avis IS NOT NULL', p_schema) USING p_id, p_close;
END $$;

-- La boutique masque un avis (avec son motif) ou le remontre (motif NULL) ; jamais elle ne le réécrit.
CREATE OR REPLACE FUNCTION public.app_masquer_un_avis(p_schema TEXT, p_id TEXT, p_table TEXT, p_article TEXT, p_motif TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
DECLARE n INTEGER;
BEGIN
  IF p_schema IS NULL OR p_schema !~ '^app_[a-z0-9_]{1,59}$' THEN RAISE EXCEPTION 'vente : identifiant refusé' USING ERRCODE = '22023'; END IF;
  EXECUTE format('UPDATE %I.commande SET vente_avis = jsonb_set(vente_avis, ''{avis}'', (SELECT jsonb_agg(CASE WHEN a ->> ''table'' = $2 AND a ->> ''id'' = $3 '
    || 'THEN CASE WHEN $4 IS NULL THEN a - ''masque'' ELSE a || jsonb_build_object(''masque'', jsonb_build_object(''motif'', $4, ''le'', now())) END ELSE a END) '
    || 'FROM jsonb_array_elements(vente_avis -> ''avis'') a)) '
    || 'WHERE id::text = $1 AND jsonb_typeof(vente_avis -> ''avis'') = ''array'' '
    || 'AND EXISTS (SELECT 1 FROM jsonb_array_elements(vente_avis -> ''avis'') a WHERE a ->> ''table'' = $2 AND a ->> ''id'' = $3)', p_schema)
    USING p_id, p_table, p_article, nullif(btrim(p_motif), '');
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n = 1;
END $$;

REVOKE ALL ON FUNCTION public.app_deposer_un_avis(TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.app_deposer_un_avis(TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) TO service_role;
REVOKE ALL ON FUNCTION public.app_les_avis(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.app_les_avis(TEXT, TEXT, TEXT) TO service_role;
REVOKE ALL ON FUNCTION public.app_avis_a_demander(INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.app_avis_a_demander(INTEGER, INTEGER) TO service_role;
REVOKE ALL ON FUNCTION public.app_rendre_l_invitation(TEXT, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.app_rendre_l_invitation(TEXT, TEXT, BOOLEAN) TO service_role;
REVOKE ALL ON FUNCTION public.app_masquer_un_avis(TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.app_masquer_un_avis(TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;

DO $avis$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_available_extensions WHERE name = 'pg_cron')
     AND EXISTS (SELECT 1 FROM pg_catalog.pg_available_extensions WHERE name = 'pg_net') THEN
    CREATE EXTENSION IF NOT EXISTS pg_net;
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    PERFORM cron.schedule('vavi-invitation-aux-avis', '17 * * * *', $$SELECT net.http_post(url := 'https://www.vavi.dev/api/pay/invitations-aux-avis', body := '{}'::jsonb, timeout_milliseconds := 120000)$$);
  ELSE
    RAISE WARNING 'vavi : pg_cron ou pg_net absent, l''invitation aux avis ne part pas seule';
  END IF;
END $avis$;
NOTIFY pgrst, 'reload schema';
