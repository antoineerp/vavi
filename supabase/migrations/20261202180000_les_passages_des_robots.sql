-- LES PASSAGES DES ROBOTS — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/seo/les-passages-des-robots.ts.
-- Ne pas modifier à la main : modifier la source, puis relancer le script.
CREATE TABLE IF NOT EXISTS public.vavi_passages_des_robots (
  projet UUID NOT NULL REFERENCES public.vavi_projets(id) ON DELETE CASCADE,
  jour DATE NOT NULL DEFAULT current_date,
  robot TEXT NOT NULL CHECK (robot ~ '^[A-Za-z][A-Za-z0-9-]{1,40}$'),
  famille TEXT NOT NULL CHECK (famille IN ('assistant', 'entrainement', 'moteur')),
  chemin TEXT NOT NULL CHECK (char_length(chemin) BETWEEN 1 AND 300),
  nombre INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (projet, jour, robot, chemin)
);
ALTER TABLE public.vavi_passages_des_robots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_passages_des_robots FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vavi_passages_des_robots TO service_role;

CREATE OR REPLACE FUNCTION public.vavi_noter_un_passage(p_projet UUID, p_robot TEXT, p_famille TEXT, p_chemin TEXT)
RETURNS VOID
LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  INSERT INTO public.vavi_passages_des_robots (projet, robot, famille, chemin) VALUES (p_projet, p_robot, p_famille, p_chemin)
  ON CONFLICT (projet, jour, robot, chemin) DO UPDATE SET nombre = public.vavi_passages_des_robots.nombre + 1;
$$;
REVOKE ALL ON FUNCTION public.vavi_noter_un_passage(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vavi_noter_un_passage(UUID, TEXT, TEXT, TEXT) TO service_role;
NOTIFY pgrst, 'reload schema';
