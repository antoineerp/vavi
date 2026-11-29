-- LES GESTES DE L'ACCUEIL — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/administration/l-activite.ts.
-- Ne pas modifier à la main : modifier la source, puis relancer le script.
ALTER TABLE public.vavi_visites_de_l_accueil ADD COLUMN IF NOT EXISTS geste TEXT NOT NULL DEFAULT 'visite' CHECK (geste IN ('visite', 'clic_claude'));
ALTER TABLE public.vavi_visites_de_l_accueil ADD COLUMN IF NOT EXISTS appareil TEXT CHECK (appareil IN ('telephone', 'ordinateur'));
ALTER TABLE public.vavi_visites_de_l_accueil ADD COLUMN IF NOT EXISTS integre BOOLEAN NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.vavi_admin_l_accueil(p_depuis DATE)
RETURNS JSONB
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'visites', (SELECT coalesce(jsonb_agg(jsonb_build_object('jour', s.jour, 'visites', s.n)), '[]'::jsonb)
      FROM (SELECT v.jour, count(*) AS n FROM public.vavi_visites_de_l_accueil v WHERE v.jour >= p_depuis AND v.geste = 'visite' GROUP BY v.jour) s),
    'clics', (SELECT coalesce(jsonb_agg(jsonb_build_object('jour', s.jour, 'visites', s.n)), '[]'::jsonb)
      FROM (SELECT v.jour, count(*) AS n FROM public.vavi_visites_de_l_accueil v WHERE v.jour >= p_depuis AND v.geste = 'clic_claude' GROUP BY v.jour) s),
    'appareils', (SELECT jsonb_build_object(
        'telephone', count(*) FILTER (WHERE v.appareil = 'telephone'), 'ordinateur', count(*) FILTER (WHERE v.appareil = 'ordinateur'),
        'integre', count(*) FILTER (WHERE v.integre))
      FROM public.vavi_visites_de_l_accueil v WHERE v.jour >= p_depuis AND v.geste = 'visite'),
    'provenances', (SELECT coalesce(jsonb_agg(jsonb_build_object('referent', s.referent, 'visites', s.n) ORDER BY s.n DESC), '[]'::jsonb)
      FROM (SELECT coalesce(v.campagne, v.referent, 'direct') AS referent, count(*) AS n FROM public.vavi_visites_de_l_accueil v
        WHERE v.jour >= p_depuis AND v.geste = 'visite' GROUP BY 1 ORDER BY 2 DESC LIMIT 8) s)
  );
$$;
REVOKE ALL ON FUNCTION public.vavi_admin_l_accueil(DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vavi_admin_l_accueil(DATE) TO service_role;
NOTIFY pgrst, 'reload schema';
