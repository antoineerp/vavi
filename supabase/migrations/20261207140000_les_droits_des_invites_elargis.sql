-- CE QUE CHAQUE INVITÉ PEUT AUSSI FAIRE (07/12) : agents, travail à valider, clés — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/projets/les-invites.ts.
-- Ne pas modifier à la main : modifier la source, puis relancer le script.
ALTER TABLE public.vavi_invites DROP CONSTRAINT IF EXISTS vavi_invites_droits_check;
ALTER TABLE public.vavi_invites ADD CONSTRAINT vavi_invites_droits_check
  CHECK (droits <@ ARRAY['contenu', 'visites', 'referencement', 'publier', 'agents', 'a_valider', 'cles']::TEXT[]);
