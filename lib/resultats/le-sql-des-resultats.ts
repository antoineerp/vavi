/**
 * LA BASE DES RÉSULTATS — ce que l'écran « Résultats » et le bilan du lundi lisent ou gardent, sous la clé de service seule :
 *
 *   · `vavi_console_les_indicateurs(schema)` : les indicateurs d'app.json, calculés par la fonction `analyser()` que la
 *     base de l'app porte déjà (`lib/backend/pipeline/le-moteur.ts`) ; `null` si l'app n'en déclare pas ;
 *   · `vavi_resultats_reglages` : le bilan du lundi, voulu ou non, par projet (voulu par défaut) ;
 *   · `vavi_bilans_envoyes` : une semaine, un bilan au plus par projet (deux appels ne l'envoient pas deux fois) ;
 *   · chaque lundi à 6 h UTC (7 h ou 8 h à Paris), pg_cron appelle vavi (`/api/resultats/bilan`).
 * La migration est écrite par `scripts/ecrire-la-migration-du-socle.ts`.
 */
export const CHEMIN_DE_LA_MIGRATION_DES_RESULTATS = 'supabase/migrations/20261129180000_les_resultats.sql';
export const ADRESSE_DU_BILAN = 'https://www.vavi.dev/api/resultats/bilan';

export const SQL_DES_RESULTATS = String.raw`
CREATE OR REPLACE FUNCTION public.vavi_console_les_indicateurs(p_schema TEXT)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE r JSONB;
BEGIN
  IF p_schema !~ '^app_[0-9a-f_]{20}$' THEN RAISE EXCEPTION 'schéma invalide'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_proc f JOIN pg_catalog.pg_namespace n ON n.oid = f.pronamespace
                 WHERE n.nspname = p_schema AND f.proname = 'analyser') THEN RETURN NULL; END IF;
  EXECUTE format('SELECT %I.analyser()', p_schema) INTO r;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.vavi_console_les_indicateurs(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vavi_console_les_indicateurs(TEXT) TO service_role;

CREATE TABLE IF NOT EXISTS public.vavi_resultats_reglages (
  projet UUID PRIMARY KEY REFERENCES public.vavi_projets(id) ON DELETE CASCADE,
  bilan BOOLEAN NOT NULL DEFAULT true,
  change_le TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.vavi_resultats_reglages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_resultats_reglages FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.vavi_resultats_reglages TO service_role;

CREATE TABLE IF NOT EXISTS public.vavi_bilans_envoyes (
  projet UUID NOT NULL REFERENCES public.vavi_projets(id) ON DELETE CASCADE,
  semaine DATE NOT NULL,
  envoye_le TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (projet, semaine)
);
ALTER TABLE public.vavi_bilans_envoyes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_bilans_envoyes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.vavi_bilans_envoyes TO service_role;

DO $bilan$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_available_extensions WHERE name = 'pg_cron')
     AND EXISTS (SELECT 1 FROM pg_catalog.pg_available_extensions WHERE name = 'pg_net') THEN
    CREATE EXTENSION IF NOT EXISTS pg_net;
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    PERFORM cron.schedule('vavi-bilan-du-lundi', '0 6 * * 1', $$SELECT net.http_post(url := '${ADRESSE_DU_BILAN}', body := '{}'::jsonb, timeout_milliseconds := 290000)$$);
  ELSE
    RAISE WARNING 'vavi : pg_cron ou pg_net absent, le bilan du lundi ne part pas seul';
  END IF;
END $bilan$;
NOTIFY pgrst, 'reload schema';
`;

/** PURE — le texte de la migration. */
export function laMigrationDesResultats(): string {
  return [
    '-- LES RÉSULTATS (indicateurs lus par la console, bilan du lundi) — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/resultats/le-sql-des-resultats.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script.',
    SQL_DES_RESULTATS.trim(), '',
  ].join('\n');
}
