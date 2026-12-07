-- CE QUE CHAQUE INVITÉ PEUT GÉRER (07/12) : messages, données, commandes, utilisateurs — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/projets/les-invites.ts.
-- Ne pas modifier à la main : modifier la source, puis relancer le script.
ALTER TABLE public.vavi_invites DROP CONSTRAINT IF EXISTS vavi_invites_droits_check;
ALTER TABLE public.vavi_invites ADD CONSTRAINT vavi_invites_droits_check
  CHECK (droits <@ ARRAY['contenu', 'visites', 'referencement', 'publier', 'messages', 'donnees', 'commandes', 'utilisateurs', 'agents', 'a_valider', 'cles']::TEXT[]);
