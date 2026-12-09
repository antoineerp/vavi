-- LES PANIERS ABANDONNÉS — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/vente/les-paniers-abandonnes.ts.
-- Ne pas modifier à la main : modifier la source, puis relancer le script. Rejouable.
DO $$
DECLARE s TEXT;
BEGIN
  FOR s IN SELECT table_schema FROM information_schema.tables WHERE table_name = 'commande' AND table_schema ~ '^app_[a-z0-9_]{1,59}$' LOOP
    EXECUTE format('ALTER TABLE %I.commande ADD COLUMN IF NOT EXISTS vente_rappel JSONB', s);
  END LOOP;
END $$;

-- L'acheteur a coché la case : la commande à payer garde son consentement, sa date, la page du panier et un jeton.
CREATE OR REPLACE FUNCTION public.app_noter_le_rappel(p_schema TEXT, p_id TEXT, p_projet TEXT, p_retour TEXT)
RETURNS VOID
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF p_schema IS NULL OR p_schema !~ '^app_[a-z0-9_]{1,59}$' THEN RAISE EXCEPTION 'vente : identifiant refusé' USING ERRCODE = '22023'; END IF;
  EXECUTE format('UPDATE %I.commande SET vente_rappel = jsonb_build_object(''consenti_le'', now(), ''projet'', $2, ''retour'', $3, '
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
  FOR s IN SELECT c.table_schema FROM information_schema.columns c WHERE c.table_name = 'commande' AND c.column_name = 'vente_rappel'
    AND c.table_schema ~ '^app_[a-z0-9_]{1,59}$' LOOP
    RETURN QUERY EXECUTE format('UPDATE %I.commande AS c SET vente_rappel = c.vente_rappel || jsonb_build_object(''envoye_le'', now()) '
      || 'WHERE c.etat = ''a_payer'' AND c.vente_rappel ? ''consenti_le'' AND NOT c.vente_rappel ? ''envoye_le'' AND c.vente_courriel IS NOT NULL '
      || 'AND c.created_at < now() - make_interval(mins => $1) AND c.created_at > now() - make_interval(hours => $2) '
      || 'AND NOT EXISTS (SELECT 1 FROM %I.commande p WHERE lower(p.vente_courriel) = lower(c.vente_courriel) AND p.created_at > c.created_at) '
      || 'RETURNING %L::text, c.id::text, c.vente_courriel, c.vente_nom, c.vente_lignes, c.vente_montant_centimes, c.vente_devise, c.vente_rappel', s, s, s)
      USING p_apres, p_fenetre;
  END LOOP;
END $$;

-- Un rappel dont le courriel n'est pas parti se rend à la tournée suivante.
CREATE OR REPLACE FUNCTION public.app_rendre_le_rappel(p_schema TEXT, p_id TEXT)
RETURNS VOID
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF p_schema IS NULL OR p_schema !~ '^app_[a-z0-9_]{1,59}$' THEN RAISE EXCEPTION 'vente : identifiant refusé' USING ERRCODE = '22023'; END IF;
  EXECUTE format('UPDATE %I.commande SET vente_rappel = vente_rappel - ''envoye_le'' WHERE id::text = $1', p_schema) USING p_id;
END $$;

-- Les articles d'un panier rappelé, à qui porte son jeton, tant que la commande est à payer.
CREATE OR REPLACE FUNCTION public.app_reprendre_un_panier(p_schema TEXT, p_id TEXT, p_jeton TEXT)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE v JSONB;
BEGIN
  IF p_schema IS NULL OR p_schema !~ '^app_[a-z0-9_]{1,59}$' OR length(coalesce(p_jeton, '')) < 32 THEN RETURN NULL; END IF;
  EXECUTE format('SELECT vente_lignes FROM %I.commande WHERE id::text = $1 AND etat = ''a_payer'' AND vente_rappel ->> ''jeton'' = $2', p_schema)
    INTO v USING p_id, p_jeton;
  RETURN v;
END $$;

REVOKE ALL ON FUNCTION public.app_noter_le_rappel(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.app_noter_le_rappel(TEXT, TEXT, TEXT, TEXT) TO service_role;
REVOKE ALL ON FUNCTION public.app_paniers_a_relancer(INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.app_paniers_a_relancer(INTEGER, INTEGER) TO service_role;
REVOKE ALL ON FUNCTION public.app_rendre_le_rappel(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.app_rendre_le_rappel(TEXT, TEXT) TO service_role;
REVOKE ALL ON FUNCTION public.app_reprendre_un_panier(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.app_reprendre_un_panier(TEXT, TEXT, TEXT) TO service_role;

DO $rappel$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_available_extensions WHERE name = 'pg_cron')
     AND EXISTS (SELECT 1 FROM pg_catalog.pg_available_extensions WHERE name = 'pg_net') THEN
    CREATE EXTENSION IF NOT EXISTS pg_net;
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    PERFORM cron.schedule('vavi-rappel-des-paniers', '37 * * * *', $$SELECT net.http_post(url := 'https://www.vavi.dev/api/pay/rappels', body := '{}'::jsonb, timeout_milliseconds := 120000)$$);
  ELSE
    RAISE WARNING 'vavi : pg_cron ou pg_net absent, le rappel des paniers ne part pas seul';
  END IF;
END $rappel$;
NOTIFY pgrst, 'reload schema';
