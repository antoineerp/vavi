-- LES INVITÉS D'UN PROJET — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/projets/les-invites.ts.
-- Ne pas modifier à la main : modifier la source, puis relancer le script.
CREATE TABLE IF NOT EXISTS public.vavi_invites (
  projet UUID NOT NULL REFERENCES public.vavi_projets(id) ON DELETE CASCADE,
  courriel TEXT NOT NULL CHECK (courriel = lower(courriel) AND courriel ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' AND length(courriel) <= 254),
  invite_le TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (projet, courriel)
);
CREATE INDEX IF NOT EXISTS vavi_invites_par_courriel ON public.vavi_invites (courriel);
ALTER TABLE public.vavi_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_invites FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.vavi_invites TO service_role;
