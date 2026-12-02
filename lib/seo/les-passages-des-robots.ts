/**
 * LES PASSAGES DES ROBOTS — qui, de Google ou d'une IA, est venu LIRE le site en ligne, page par page, jour par jour.
 * Un assistant (ChatGPT-User, Claude-User, Perplexity-User…) qui lit une page le fait pour répondre à quelqu'un, tout de
 * suite : c'est le signe le plus direct que le site sert de source à une IA. Les visites que mesure la page
 * (`lib/formulaires/l-audience.ts`) n'en voient rien : un robot n'exécute pas le JavaScript de la mesure.
 *
 * Compté par le serveur qui sert le site en ligne (`servir-un-projet.ts`), sans adresse IP ni rien du visiteur : le nom
 * que le robot DONNE (son User-Agent), la page, le jour. Un robot peut mentir sur son nom : vavi ne vérifie pas son
 * adresse, et l'écran le dit. Neuf dans vavi (Antoine, 02/12 : « un agent SEO… surtout les IA »). Aucun écrivain remplacé :
 * rien ne comptait ces passages.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { ROBOTS_D_ENTRAINEMENT, ROBOTS_DES_ASSISTANTS } from './la-decouverte';

export type FamilleDeRobot = 'assistant' | 'entrainement' | 'moteur';
export interface Robot { readonly nom: string; readonly famille: FamilleDeRobot }

/** Les robots des moteurs de recherche, au nom qu'ils donnent. `Google-Extended` et `Applebot-Extended` ne lisent jamais : ce sont des noms pour robots.txt. */
export const ROBOTS_DES_MOTEURS = ['Googlebot', 'Google-InspectionTool', 'bingbot', 'Applebot', 'DuckDuckBot', 'Qwantbot', 'YandexBot', 'Baiduspider', 'Ecosia'] as const;

const FAMILLES: readonly (readonly [readonly string[], FamilleDeRobot])[] = [
  [ROBOTS_DES_ASSISTANTS, 'assistant'],
  [ROBOTS_D_ENTRAINEMENT.filter((r) => !r.endsWith('-Extended')), 'entrainement'],
  [ROBOTS_DES_MOTEURS, 'moteur'],
];

/**
 * Le robot qu'un User-Agent nomme, ou `null` (un navigateur, un robot inconnu). Le nom se lit comme un mot entier, sans la
 * casse : `Applebot` ne prend pas `Applebot-Extended`, ni `ClaudeBot` `Claude-User`. PURE.
 */
export function leRobot(userAgent: string | null | undefined): Robot | null {
  const ua = (userAgent ?? '').slice(0, 1000);
  if (!ua) return null;
  for (const [noms, famille] of FAMILLES) {
    for (const nom of noms) {
      const echappe = nom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`(^|[^A-Za-z0-9-])${echappe}(?![A-Za-z0-9-])`, 'i').test(ua)) return { nom, famille };
    }
  }
  return null;
}

/** Ce qui se compte : une page du site en ligne servie (200), ou un fichier de découverte (robots.txt, llms.txt…). PURE. */
export function aCompter(lequel: 'apercu' | 'en_ligne', statut: number, type: string, chemin: string): boolean {
  if (lequel !== 'en_ligne' || statut !== 200) return false;
  return type.startsWith('text/html') || /^\/(robots\.txt|sitemap\.xml|llms\.txt|llms-full\.txt)$/.test(chemin);
}

export interface PassageCompte { readonly jour: string; readonly robot: string; readonly famille: FamilleDeRobot; readonly chemin: string; readonly nombre: number }

export interface ResumeDesPassages {
  readonly total: number;
  readonly parFamille: Readonly<Record<FamilleDeRobot, number>>;
  readonly parRobot: readonly { readonly robot: string; readonly famille: FamilleDeRobot; readonly nombre: number }[];
  /** Les pages que les assistants lisent le plus : celles qui servent de source aux réponses. */
  readonly pagesLuesParLesAssistants: readonly { readonly chemin: string; readonly nombre: number }[];
  /** Le dernier jour où chaque famille est passée ; `null` : jamais sur la période. */
  readonly dernierPassage: Readonly<Record<FamilleDeRobot, string | null>>;
}

/** Le résumé d'une période. PUR. */
export function resumerLesPassages(lignes: readonly PassageCompte[]): ResumeDesPassages {
  const parFamille: Record<FamilleDeRobot, number> = { assistant: 0, entrainement: 0, moteur: 0 };
  const dernier: Record<FamilleDeRobot, string | null> = { assistant: null, entrainement: null, moteur: null };
  const robots = new Map<string, { famille: FamilleDeRobot; nombre: number }>();
  const pages = new Map<string, number>();
  for (const l of lignes) {
    parFamille[l.famille] += l.nombre;
    if (!dernier[l.famille] || l.jour > dernier[l.famille]!) dernier[l.famille] = l.jour;
    const r = robots.get(l.robot) ?? { famille: l.famille, nombre: 0 };
    robots.set(l.robot, { ...r, nombre: r.nombre + l.nombre });
    if (l.famille === 'assistant' && !l.chemin.endsWith('.txt') && !l.chemin.endsWith('.xml')) pages.set(l.chemin, (pages.get(l.chemin) ?? 0) + l.nombre);
  }
  const trie = <T extends { nombre: number }>(xs: T[], cle: (x: T) => string) => xs.sort((a, b) => b.nombre - a.nombre || cle(a).localeCompare(cle(b)));
  return {
    total: parFamille.assistant + parFamille.entrainement + parFamille.moteur,
    parFamille,
    parRobot: trie([...robots].map(([robot, r]) => ({ robot, ...r })), (x) => x.robot).slice(0, 12),
    pagesLuesParLesAssistants: trie([...pages].map(([chemin, nombre]) => ({ chemin, nombre })), (x) => x.chemin).slice(0, 8),
    dernierPassage: dernier,
  };
}

export const CHEMIN_DE_LA_MIGRATION_DES_PASSAGES = 'supabase/migrations/20261202180000_les_passages_des_robots.sql';

export const SQL_DES_PASSAGES = String.raw`
CREATE TABLE IF NOT EXISTS public.vavi_passages_des_robots (
  projet UUID NOT NULL REFERENCES public.vavi_projets(id) ON DELETE CASCADE,
  jour DATE NOT NULL DEFAULT current_date,
  robot TEXT NOT NULL CHECK (robot ~ '^[A-Za-z][A-Za-z0-9-]{1,40}$'),
  famille TEXT NOT NULL CHECK (famille IN ('assistant', 'entrainement', 'moteur')),
  chemin TEXT NOT NULL CHECK (char_length(chemin) BETWEEN 1 AND 300),
  nombre INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (projet, jour, robot, chemin)
);
ALTER TABLE public.vavi_passages_des_robots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_passages_des_robots FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vavi_passages_des_robots TO service_role;

CREATE OR REPLACE FUNCTION public.vavi_noter_un_passage(p_projet UUID, p_robot TEXT, p_famille TEXT, p_chemin TEXT)
RETURNS VOID
LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  INSERT INTO public.vavi_passages_des_robots (projet, robot, famille, chemin) VALUES (p_projet, p_robot, p_famille, p_chemin)
  ON CONFLICT (projet, jour, robot, chemin) DO UPDATE SET nombre = public.vavi_passages_des_robots.nombre + 1;
$$;
REVOKE ALL ON FUNCTION public.vavi_noter_un_passage(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vavi_noter_un_passage(UUID, TEXT, TEXT, TEXT) TO service_role;
NOTIFY pgrst, 'reload schema';
`;

/** PURE — le texte de la migration. */
export function laMigrationDesPassages(): string {
  return [
    '-- LES PASSAGES DES ROBOTS — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/seo/les-passages-des-robots.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script.',
    SQL_DES_PASSAGES.trim(), '',
  ].join('\n');
}

/** Note un passage ; une base qui ne répond pas (ou sans la migration) ne retient jamais la page servie. */
export async function noterUnPassage(base: SupabaseClient, projet: string, robot: Robot, chemin: string): Promise<void> {
  try { await base.rpc('vavi_noter_un_passage', { p_projet: projet, p_robot: robot.nom, p_famille: robot.famille, p_chemin: chemin.slice(0, 300) }); } catch { /* compté au mieux */ }
}

/** Les passages des `jours` derniers jours ; `null` : la base n'a pas répondu (« je n'ai pas pu lire », jamais `[]`). */
export async function lesPassages(base: SupabaseClient, projet: string, jours: number): Promise<readonly PassageCompte[] | null> {
  const depuis = new Date(Date.now() - (jours - 1) * 86_400_000).toISOString().slice(0, 10);
  const r = await base.from('vavi_passages_des_robots').select('jour, robot, famille, chemin, nombre').eq('projet', projet).gte('jour', depuis).limit(20_000);
  return r.error ? null : (r.data as PassageCompte[]);
}
