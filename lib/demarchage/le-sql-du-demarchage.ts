/**
 * LA BASE DU DÉMARCHAGE — deux tables de la plateforme, jamais exposées (le serveur seul, `service_role`) :
 *
 *   · `vavi_opposition` : les adresses (courriel ou numéro) qui ne veulent plus recevoir les messages d'une app, avec d'où
 *     vient l'opposition (le lien du courriel, la console, une réponse « stop » notée par un agent). Lue avant CHAQUE
 *     envoi qui n'est pas un service rendu ;
 *   · `vavi_a_valider` : les messages qu'un agent PRÉPARE (`ctx.courriel.preparer`, `ctx.sms.preparer`) et que le
 *     propriétaire relit, corrige, envoie ou écarte dans la console (« À valider »). Rien ne part sans son clic.
 *
 * Neuf dans vavi (Antoine, 29/11 : un directeur marketing et commercial dont les agents prospectent). La migration est
 * écrite par `scripts/ecrire-la-migration-du-socle.ts`.
 */
export const CHEMIN_DE_LA_MIGRATION_DU_DEMARCHAGE = 'supabase/migrations/20261129170000_le_demarchage.sql';

export const SQL_DU_DEMARCHAGE = String.raw`
CREATE TABLE IF NOT EXISTS public.vavi_opposition (
  projet UUID NOT NULL REFERENCES public.vavi_projets(id) ON DELETE CASCADE,
  adresse TEXT NOT NULL CHECK (length(adresse) BETWEEN 3 AND 254),
  canal TEXT NOT NULL CHECK (canal IN ('courriel', 'telephone')),
  source TEXT NOT NULL CHECK (source IN ('lien', 'console', 'agent')),
  depuis TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (projet, adresse)
);
ALTER TABLE public.vavi_opposition ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_opposition FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vavi_opposition TO service_role;

CREATE TABLE IF NOT EXISTS public.vavi_a_valider (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  projet UUID NOT NULL REFERENCES public.vavi_projets(id) ON DELETE CASCADE,
  agent TEXT NOT NULL CHECK (agent ~ '^[a-z][a-z0-9_]{0,62}$'),
  canal TEXT NOT NULL CHECK (canal IN ('courriel', 'sms')),
  a TEXT NOT NULL CHECK (length(a) BETWEEN 3 AND 254),
  sujet TEXT CHECK (sujet IS NULL OR length(sujet) <= 200),
  texte TEXT NOT NULL CHECK (length(texte) BETWEEN 1 AND 50000),
  apres JSONB,
  etat TEXT NOT NULL DEFAULT 'a_valider' CHECK (etat IN ('a_valider', 'envoye', 'ecarte', 'refuse')),
  detail TEXT,
  cree_le TIMESTAMPTZ NOT NULL DEFAULT now(),
  traite_le TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS vavi_a_valider_par_projet ON public.vavi_a_valider (projet, etat, cree_le DESC);
ALTER TABLE public.vavi_a_valider ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_a_valider FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vavi_a_valider TO service_role;

NOTIFY pgrst, 'reload schema';
`;

/** PURE — le texte de la migration. */
export function laMigrationDuDemarchage(): string {
  return [
    '-- LE DÉMARCHAGE (opposition, messages à valider) — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/demarchage/le-sql-du-demarchage.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script.',
    SQL_DU_DEMARCHAGE.trim(), '',
  ].join('\n');
}
