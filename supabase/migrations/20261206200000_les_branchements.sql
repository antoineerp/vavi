-- LES BRANCHEMENTS LIÉS À UN PROJET — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/mcp/la-portee.ts.
-- Ne pas modifier à la main : modifier la source, puis relancer le script.
-- UN BRANCHEMENT DE CLAUDE LIÉ À UN SEUL PROJET : le projet NULL tant que Claude ne l'a pas créé.
CREATE TABLE IF NOT EXISTS public.vavi_branchements (
  attache UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  compte UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  projet UUID REFERENCES public.vavi_projets(id) ON DELETE CASCADE,
  cree_le TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vavi_branchements_par_compte ON public.vavi_branchements (compte);
ALTER TABLE public.vavi_branchements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_branchements FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vavi_branchements TO service_role;

-- LA MÉMOIRE DU PROJET PLUS LONGUE (06/12) : client, charte, décisions, demandes.
ALTER TABLE public.vavi_projets DROP CONSTRAINT IF EXISTS vavi_projets_notes_check;
ALTER TABLE public.vavi_projets ADD CONSTRAINT vavi_projets_notes_check CHECK (notes IS NULL OR length(notes) <= 12000);
NOTIFY pgrst, 'reload schema';
