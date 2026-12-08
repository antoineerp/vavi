-- L'HISTORIQUE DES NOTES D'UN PROJET — écrit par scripts/ecrire-la-migration-du-socle.ts depuis lib/projets/le-sql-des-projets.ts.
-- Ne pas modifier à la main : modifier la source, puis relancer le script.
CREATE TABLE IF NOT EXISTS public.vavi_notes_anciennes (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  projet UUID NOT NULL REFERENCES public.vavi_projets(id) ON DELETE CASCADE,
  notes TEXT,
  remplacees_le TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vavi_notes_anciennes_projet ON public.vavi_notes_anciennes (projet, remplacees_le DESC);
ALTER TABLE public.vavi_notes_anciennes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_notes_anciennes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.vavi_notes_anciennes TO service_role;

-- Le texte remplacé, gardé par la base à chaque changement des notes.
CREATE OR REPLACE FUNCTION public.vavi_garder_les_notes() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.vavi_notes_anciennes (projet, notes) VALUES (OLD.id, OLD.notes);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.vavi_garder_les_notes() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS vavi_garder_les_notes ON public.vavi_projets;
CREATE TRIGGER vavi_garder_les_notes AFTER UPDATE OF notes ON public.vavi_projets
  FOR EACH ROW WHEN (OLD.notes IS DISTINCT FROM NEW.notes) EXECUTE FUNCTION public.vavi_garder_les_notes();
NOTIFY pgrst, 'reload schema';
