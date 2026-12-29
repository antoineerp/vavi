-- LA RELANCE DU PREMIER PROJET — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/administration/le-premier-pas.ts.
-- Ne pas modifier à la main : modifier la source, puis relancer le script.
-- UNE RELANCE « ÉCRIVEZ À CLAUDE » PAR COMPTE BRANCHÉ SANS PROJET : prise avant l'envoi, deux tournées n'écrivent pas deux fois.
CREATE TABLE IF NOT EXISTS public.vavi_relances_du_premier_projet (
  compte UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  envoyee_le TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.vavi_relances_du_premier_projet ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_relances_du_premier_projet FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.vavi_relances_du_premier_projet TO service_role;
NOTIFY pgrst, 'reload schema';
