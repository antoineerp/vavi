-- LES MARQUES DES AGENCES — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/projets/la-marque.ts.
-- Ne pas modifier à la main : modifier la source, puis relancer le script.
CREATE TABLE IF NOT EXISTS public.vavi_marques (
  compte UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nom TEXT NOT NULL CHECK (char_length(nom) BETWEEN 1 AND 60 AND nom !~ '[<>]'),
  modifie_le TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.vavi_marques ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_marques FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vavi_marques TO service_role;
