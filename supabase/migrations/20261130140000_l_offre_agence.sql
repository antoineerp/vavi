-- L'OFFRE AGENCE — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/abonnements/le-sql-des-abonnements.ts.
-- Ne pas modifier à la main : modifier la source, puis relancer le script.
ALTER TABLE public.vavi_abonnements DROP CONSTRAINT IF EXISTS vavi_abonnements_offre_check;
ALTER TABLE public.vavi_abonnements ADD CONSTRAINT vavi_abonnements_offre_check CHECK (offre IN ('site', 'boutique', 'pro', 'agence'));
ALTER TABLE public.vavi_offerts DROP CONSTRAINT IF EXISTS vavi_offerts_offre_check;
ALTER TABLE public.vavi_offerts ADD CONSTRAINT vavi_offerts_offre_check CHECK (offre IN ('site', 'boutique', 'pro', 'agence'));
ALTER TABLE public.vavi_tarifs DROP CONSTRAINT IF EXISTS vavi_tarifs_cle_check;
ALTER TABLE public.vavi_tarifs ADD CONSTRAINT vavi_tarifs_cle_check CHECK (cle IN ('site', 'boutique', 'pro', 'agence', 'enPlus'));
