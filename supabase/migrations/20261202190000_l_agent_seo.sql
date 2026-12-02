-- L’AGENT SEO — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/veille-seo/le-sql-de-la-veille.ts.
-- Ne pas modifier à la main : modifier la source, puis relancer le script.
CREATE TABLE IF NOT EXISTS public.vavi_seo_reglages (
  projet UUID PRIMARY KEY REFERENCES public.vavi_projets(id) ON DELETE CASCADE,
  actif BOOLEAN NOT NULL DEFAULT true,
  change_le TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.vavi_seo_reglages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_seo_reglages FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.vavi_seo_reglages TO service_role;

CREATE TABLE IF NOT EXISTS public.vavi_seo_releves (
  projet UUID NOT NULL REFERENCES public.vavi_projets(id) ON DELETE CASCADE,
  semaine DATE NOT NULL,
  releve JSONB NOT NULL,
  resume TEXT,
  jetons INTEGER NOT NULL DEFAULT 0,
  fait_le TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (projet, semaine)
);
ALTER TABLE public.vavi_seo_releves ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_seo_releves FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.vavi_seo_releves TO service_role;

CREATE TABLE IF NOT EXISTS public.vavi_seo_propositions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  projet UUID NOT NULL REFERENCES public.vavi_projets(id) ON DELETE CASCADE,
  semaine DATE NOT NULL,
  genre TEXT NOT NULL CHECK (genre IN ('referencement', 'claude')),
  page TEXT NOT NULL CHECK (char_length(page) BETWEEN 1 AND 300),
  proposition JSONB NOT NULL,
  etat TEXT NOT NULL DEFAULT 'a_valider' CHECK (etat IN ('a_valider', 'appliquee', 'ecartee', 'remplacee')),
  cree_le TIMESTAMPTZ NOT NULL DEFAULT now(),
  decide_le TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS vavi_seo_propositions_du_projet ON public.vavi_seo_propositions (projet, etat, cree_le DESC);
ALTER TABLE public.vavi_seo_propositions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_seo_propositions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.vavi_seo_propositions TO service_role;

DO $cron$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_available_extensions WHERE name = 'pg_cron')
     AND EXISTS (SELECT 1 FROM pg_catalog.pg_available_extensions WHERE name = 'pg_net') THEN
    CREATE EXTENSION IF NOT EXISTS pg_net;
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    PERFORM cron.schedule('vavi-agent-seo', '0 5-9 * * 1', $$SELECT net.http_post(url := 'https://www.vavi.dev/api/seo/veille', body := '{}'::jsonb, timeout_milliseconds := 290000)$$);
  ELSE
    RAISE WARNING 'vavi : pg_cron ou pg_net absent, l''agent SEO ne se réveille pas seul';
  END IF;
END
$cron$;
NOTIFY pgrst, 'reload schema';
