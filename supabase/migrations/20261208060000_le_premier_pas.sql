-- LE PREMIER PAS (rappel du branchement) — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/administration/le-premier-pas.ts.
-- Ne pas modifier à la main : modifier la source, puis relancer le script.
-- UN RAPPEL « BRANCHEZ VAVI DANS CLAUDE », UNE FOIS PAR COMPTE : pris avant l'envoi, deux tournées n'écrivent pas deux fois.
CREATE TABLE IF NOT EXISTS public.vavi_relances_du_branchement (
  compte UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  envoyee_le TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.vavi_relances_du_branchement ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_relances_du_branchement FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.vavi_relances_du_branchement TO service_role;
CREATE INDEX IF NOT EXISTS vavi_tentatives_du_connecteur_par_compte ON public.vavi_tentatives_du_connecteur (compte) WHERE autorisee_le IS NOT NULL;

DO $relance$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_available_extensions WHERE name = 'pg_cron')
     AND EXISTS (SELECT 1 FROM pg_catalog.pg_available_extensions WHERE name = 'pg_net') THEN
    CREATE EXTENSION IF NOT EXISTS pg_net;
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    PERFORM cron.schedule('vavi-relance-du-branchement', '17 * * * *', $$SELECT net.http_post(url := 'https://www.vavi.dev/api/compte/relance', body := '{}'::jsonb, timeout_milliseconds := 120000)$$);
  ELSE
    RAISE WARNING 'vavi : pg_cron ou pg_net absent, le rappel du branchement ne part pas seul';
  END IF;
END $relance$;
NOTIFY pgrst, 'reload schema';
