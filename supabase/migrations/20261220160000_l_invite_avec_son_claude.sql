-- L'INVITÉ AVEC SON CLAUDE — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/mcp/la-portee.ts.
-- Ne pas modifier à la main : modifier la source, puis relancer le script.
-- L'INVITÉ AVEC SON CLAUDE (20/12) : le droit « claude », l'adresse de l'invité sur son branchement, l'auteur d'un chantier.
ALTER TABLE public.vavi_invites DROP CONSTRAINT IF EXISTS vavi_invites_droits_check;
ALTER TABLE public.vavi_invites ADD CONSTRAINT vavi_invites_droits_check
  CHECK (droits <@ ARRAY['contenu', 'visites', 'referencement', 'publier', 'messages', 'donnees', 'commandes', 'paiements', 'utilisateurs', 'agents', 'a_valider', 'cles', 'claude']::TEXT[]);
ALTER TABLE public.vavi_branchements ADD COLUMN IF NOT EXISTS invite TEXT
  CHECK (invite IS NULL OR (invite = lower(invite) AND length(invite) <= 254));
ALTER TABLE public.vavi_chantiers ADD COLUMN IF NOT EXISTS auteur TEXT CHECK (auteur IS NULL OR length(auteur) <= 254);
NOTIFY pgrst, 'reload schema';
