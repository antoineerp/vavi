-- CE QUE CHAQUE INVITÉ VOIT — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/projets/les-invites.ts.
-- Ne pas modifier à la main : modifier la source, puis relancer le script.
ALTER TABLE public.vavi_invites ADD COLUMN IF NOT EXISTS droits TEXT[] NOT NULL DEFAULT '{contenu}'
  CHECK (droits <@ ARRAY['contenu', 'visites', 'referencement', 'publier']::TEXT[]);
-- Réinviter une adresse change ses droits.
GRANT UPDATE (droits) ON public.vavi_invites TO service_role;
