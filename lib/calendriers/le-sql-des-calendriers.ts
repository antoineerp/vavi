/**
 * LE RELEVÉ DES CALENDRIERS, EN BASE : ce que vavi a lu de chaque calendrier extérieur (son heure, son issue), que la
 * console montre au propriétaire ; et toutes les 15 minutes, `pg_cron` appelle vavi (`/api/calendriers/releve`)
 * seulement si un projet a branché un calendrier. Les périodes lues, elles, vivent dans le schéma de l'app
 * (`occupations_externes`, `lib/backend/pipeline/l-integrite-en-base.ts`), où sa base les tient.
 */
export const CHEMIN_DE_LA_MIGRATION_DES_CALENDRIERS = 'supabase/migrations/20261128160000_les_calendriers.sql';
export const ADRESSE_DU_RELEVE = 'https://www.vavi.dev/api/calendriers/releve';

export const SQL_DES_CALENDRIERS = String.raw`
CREATE TABLE IF NOT EXISTS public.vavi_calendriers_releves (
  projet UUID NOT NULL REFERENCES public.vavi_projets(id) ON DELETE CASCADE,
  nom TEXT NOT NULL CHECK (nom ~ '^CALENDRIER_[0-9A-F]{8}$'),
  releve_le TIMESTAMPTZ NOT NULL DEFAULT now(),
  ok BOOLEAN NOT NULL,
  periodes INTEGER,
  message TEXT,
  PRIMARY KEY (projet, nom)
);
ALTER TABLE public.vavi_calendriers_releves ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_calendriers_releves FROM anon, authenticated;

DO $releve$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_available_extensions WHERE name = 'pg_cron')
     AND EXISTS (SELECT 1 FROM pg_catalog.pg_available_extensions WHERE name = 'pg_net') THEN
    CREATE EXTENSION IF NOT EXISTS pg_net;
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    PERFORM cron.schedule('vavi-releve-des-calendriers', '*/15 * * * *',
      $$SELECT net.http_post(url := 'https://www.vavi.dev/api/calendriers/releve', body := '{}'::jsonb, timeout_milliseconds := 290000)
        WHERE EXISTS (SELECT 1 FROM public.vavi_secrets WHERE nom LIKE 'CALENDRIER\_%')$$);
  ELSE
    RAISE WARNING 'vavi : pg_cron ou pg_net absent, les calendriers extérieurs ne sont relus qu’avant un paiement';
  END IF;
END $releve$;
NOTIFY pgrst, 'reload schema';
`;

export function laMigrationDesCalendriers(): string {
  return [
    '-- LES CALENDRIERS — écrit par scripts/ecrire-la-migration-du-socle.ts depuis lib/calendriers/le-sql-des-calendriers.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script.',
    SQL_DES_CALENDRIERS.trim(),
    '',
  ].join('\n');
}
