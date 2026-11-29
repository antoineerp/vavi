/**
 * LES TENTATIVES DE BRANCHER VAVI DANS CLAUDE — le maillon que rien ne mesurait (Antoine, 29/11 : « je ne vois aucun
 * nouveau compte créé, donc personne n'a au moins testé le MCP ? »). Avant, /admin comptait les visites de l'accueil,
 * puis les comptes : la personne qui ajoutait le connecteur dans Claude, arrivait sur « Autoriser Claude » et repartait
 * sans compte ne laissait aucune trace.
 *
 *   · la page « Autoriser Claude » note la tentative à son ouverture (une par demande de Claude : l'empreinte du client et
 *     de son défi PKCE, jamais d'adresse, de cookie ni d'IP) ;
 *   · l'accord la complète du compte qui a autorisé ;
 *   · `lesTentatives` (PUR) en tire : tentatives, menées jusqu'à l'accord, dont par un compte créé pour l'occasion, et
 *     décrochées. Une tentative autorisée par un compte administrateur ne compte pas ; une tentative sans accord ne
 *     se rattache à personne, elle compte (on ne sait pas qui c'est, c'est ce qu'on veut savoir).
 * La migration est écrite par `scripts/ecrire-la-migration-du-socle.ts`.
 */
import { createHash } from 'node:crypto';
import type { UnCompte } from './le-tableau';

export const CHEMIN_DE_LA_MIGRATION_DES_TENTATIVES = 'supabase/migrations/20261129070000_les_tentatives_du_connecteur.sql';

export const SQL_DES_TENTATIVES = String.raw`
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
`;

/** PURE — le texte de la migration. */
export function laMigrationDesTentatives(): string {
  return [
    '-- LES TENTATIVES DE BRANCHER VAVI DANS CLAUDE — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/administration/les-tentatives-du-connecteur.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script.',
    SQL_DES_TENTATIVES.trim(), '',
  ].join('\n');
}

/** PURE — l'empreinte d'une demande de Claude : son client et son défi PKCE (neuf à chaque demande). `null` : illisible. */
export function lEmpreinteDeLaTentative(client: unknown, defi: unknown): string | null {
  if (typeof client !== 'string' || typeof defi !== 'string' || !client || !/^[A-Za-z0-9_-]{43,128}$/.test(defi)) return null;
  return createHash('sha256').update(`${client}\n${defi}`).digest('hex');
}

/** Ce que `vavi_admin_les_tentatives` rend. */
export type LesTentativesBrutes = readonly { readonly jour: string; readonly autorisee_le: string | null; readonly compte: string | null }[];

export interface LesTentatives {
  /** Pages « Autoriser Claude » ouvertes sur la période, et ce qui en est sorti. */
  readonly ouvertes: number; readonly autorisees: number;
  /** Autorisées par un compte créé dans l'heure d'avant : venu essayer depuis Claude. */
  readonly parUnNouveauCompte: number;
  readonly decrochees: number;
}

const HEURE_MS = 3_600_000;

/** PURE — les tentatives de la période (`depuis`, un jour AAAA-MM-JJ), sans celles des comptes de `exclus`. */
export function lesTentatives(b: LesTentativesBrutes, comptes: readonly UnCompte[], exclus: ReadonlySet<string>, depuis: string): LesTentatives {
  const creeLe = new Map(comptes.map((c) => [c.id, Date.parse(c.creeLe)]));
  const t = b.filter((x) => String(x.jour).slice(0, 10) >= depuis && !(x.compte && exclus.has(x.compte)));
  const autorisees = t.filter((x) => x.autorisee_le && x.compte);
  const nouveaux = autorisees.filter((x) => {
    const c = creeLe.get(x.compte!); const a = Date.parse(x.autorisee_le!);
    return c !== undefined && Number.isFinite(c) && Number.isFinite(a) && a - c >= 0 && a - c <= HEURE_MS;
  });
  return { ouvertes: t.length, autorisees: autorisees.length, parUnNouveauCompte: nouveaux.length, decrochees: t.length - autorisees.length };
}
