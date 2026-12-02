/**
 * LA BASE DE L'AGENT SEO — dans la base de la plateforme, sous la clé de service seule :
 *   · `vavi_seo_reglages` : l'agent voulu ou non, par projet (voulu par défaut) ;
 *   · `vavi_seo_releves` : un relevé par semaine et par site, l'historique de l'écran « Référencement » ;
 *   · `vavi_seo_propositions` : ce que l'agent propose, à valider par le propriétaire (appliquée, écartée, ou remplacée
 *     par une plus récente pour la même page) ;
 *   · chaque lundi de 5 h à 9 h UTC, pg_cron appelle vavi (`/api/seo/veille`) chaque heure : une tournée reprend les sites que la précédente n'a pas eu le temps de voir.
 * La migration est écrite par `scripts/ecrire-la-migration-du-socle.ts`.
 */
export const CHEMIN_DE_LA_MIGRATION_DE_LA_VEILLE = 'supabase/migrations/20261202190000_l_agent_seo.sql';
export const ADRESSE_DE_LA_VEILLE = 'https://www.vavi.dev/api/seo/veille';

export const SQL_DE_LA_VEILLE = String.raw`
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
    PERFORM cron.schedule('vavi-agent-seo', '0 5-9 * * 1', $$SELECT net.http_post(url := '${ADRESSE_DE_LA_VEILLE}', body := '{}'::jsonb, timeout_milliseconds := 290000)$$);
  ELSE
    RAISE WARNING 'vavi : pg_cron ou pg_net absent, l''agent SEO ne se réveille pas seul';
  END IF;
END
$cron$;
NOTIFY pgrst, 'reload schema';
`;

/** PURE — le texte de la migration. */
export function laMigrationDeLaVeille(): string {
  return [
    '-- L’AGENT SEO — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/veille-seo/le-sql-de-la-veille.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script.',
    SQL_DE_LA_VEILLE.trim(), '',
  ].join('\n');
}
