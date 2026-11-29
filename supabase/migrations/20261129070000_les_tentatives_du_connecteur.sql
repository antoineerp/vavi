-- LES TENTATIVES DE BRANCHER VAVI DANS CLAUDE — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/administration/les-tentatives-du-connecteur.ts.
-- Ne pas modifier à la main : modifier la source, puis relancer le script.
-- UNE TENTATIVE DE BRANCHER VAVI DANS CLAUDE : la page « Autoriser Claude » ouverte, puis l'accord ; aucun contenu.
CREATE TABLE IF NOT EXISTS public.vavi_tentatives_du_connecteur (
  empreinte TEXT PRIMARY KEY CHECK (empreinte ~ '^[0-9a-f]{64}$'),
  jour DATE NOT NULL DEFAULT current_date,
  ouverte_le TIMESTAMPTZ NOT NULL DEFAULT now(),
  autorisee_le TIMESTAMPTZ,
  compte UUID REFERENCES auth.users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS vavi_tentatives_du_connecteur_par_jour ON public.vavi_tentatives_du_connecteur (jour DESC);
ALTER TABLE public.vavi_tentatives_du_connecteur ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_tentatives_du_connecteur FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.vavi_tentatives_du_connecteur TO service_role;

-- Sans compte : la page ouverte. Avec : l'accord (la tentative est créée si la page ne l'a pas notée).
CREATE OR REPLACE FUNCTION public.vavi_noter_une_tentative(p_empreinte TEXT, p_compte UUID)
RETURNS VOID
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
  INSERT INTO public.vavi_tentatives_du_connecteur (empreinte, compte, autorisee_le)
  VALUES (p_empreinte, p_compte, CASE WHEN p_compte IS NULL THEN NULL ELSE now() END)
  ON CONFLICT (empreinte) DO UPDATE SET
    compte = coalesce(public.vavi_tentatives_du_connecteur.compte, EXCLUDED.compte),
    autorisee_le = coalesce(public.vavi_tentatives_du_connecteur.autorisee_le, EXCLUDED.autorisee_le);
$$;
REVOKE ALL ON FUNCTION public.vavi_noter_une_tentative(TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vavi_noter_une_tentative(TEXT, UUID) TO service_role;

-- CE QUE /admin LIT, depuis un jour.
CREATE OR REPLACE FUNCTION public.vavi_admin_les_tentatives(p_depuis DATE)
RETURNS JSONB
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('jour', t.jour, 'autorisee_le', t.autorisee_le, 'compte', t.compte)), '[]'::jsonb)
  FROM public.vavi_tentatives_du_connecteur t WHERE t.jour >= p_depuis;
$$;
REVOKE ALL ON FUNCTION public.vavi_admin_les_tentatives(DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vavi_admin_les_tentatives(DATE) TO service_role;
NOTIFY pgrst, 'reload schema';
