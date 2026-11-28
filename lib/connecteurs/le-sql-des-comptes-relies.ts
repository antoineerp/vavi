/**
 * LES COMPTES RELIÉS PAR CHAQUE UTILISATEUR D'UNE APP (Antoine, 28/11 : « cela concerne l'app et les mails du compte des
 * utilisateurs ») — une ligne par (projet, compte de l'app, connecteur) : l'autorisation OAuth de CETTE personne, scellée
 * comme un secret (`lib/mcp/les-jetons`, liée au projet, au compte et au nom). Seul le serveur la lit (service_role) :
 * aucun navigateur, aucune app, aucune RLS à écrire. Le compte effacé (un compte d'app ou de Supabase), ses accès partent.
 */
export const CHEMIN_DE_LA_MIGRATION_DES_COMPTES_RELIES = 'supabase/migrations/20261128160000_les_comptes_relies.sql';

export const SQL_DES_COMPTES_RELIES = String.raw`
CREATE TABLE IF NOT EXISTS public.vavi_comptes_relies (
  projet UUID NOT NULL REFERENCES public.vavi_projets(id) ON DELETE CASCADE,
  compte UUID NOT NULL,
  nom TEXT NOT NULL CHECK (nom ~ '^[a-z][a-z0-9_]{1,40}$'),
  valeur TEXT NOT NULL CHECK (length(valeur) <= 16000),
  modifie_le TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (projet, compte, nom)
);
CREATE INDEX IF NOT EXISTS vavi_comptes_relies_par_nom ON public.vavi_comptes_relies (projet, nom);
CREATE INDEX IF NOT EXISTS vavi_comptes_relies_par_compte ON public.vavi_comptes_relies (compte);
ALTER TABLE public.vavi_comptes_relies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_comptes_relies FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vavi_comptes_relies TO service_role;

-- Un compte effacé emporte ses accès reliés, d'où que vienne l'effacement.
CREATE OR REPLACE FUNCTION public.vavi_oublier_les_comptes_relies()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM public.vavi_comptes_relies WHERE compte = OLD.id;
  RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION public.vavi_oublier_les_comptes_relies() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS vavi_comptes_relies_du_compte_d_app ON public.vavi_comptes_d_app;
CREATE TRIGGER vavi_comptes_relies_du_compte_d_app AFTER DELETE ON public.vavi_comptes_d_app
  FOR EACH ROW EXECUTE FUNCTION public.vavi_oublier_les_comptes_relies();
DROP TRIGGER IF EXISTS vavi_comptes_relies_du_compte ON auth.users;
CREATE TRIGGER vavi_comptes_relies_du_compte AFTER DELETE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.vavi_oublier_les_comptes_relies();
`;

export function laMigrationDesComptesRelies(): string {
  return [
    '-- LES COMPTES RELIÉS PAR CHAQUE UTILISATEUR — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/connecteurs/le-sql-des-comptes-relies.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script.',
    SQL_DES_COMPTES_RELIES.trim(), '',
  ].join('\n');
}
