/**
 * CE QUE LA RECETTE COUVRE (Antoine, 08/12 : « comment faire pour que la recette comprenne le parcours complet » ; choix
 * « Mesurer la couverture des gestes »). Les gestes que l'app DÉCLARE (créer une ligne d'une table, s'inscrire, payer le
 * panier, envoyer un formulaire) comparés à ceux qu'un parcours a VRAIMENT faits : une requête réussie de la page, vue
 * par le navigateur pendant le passage. Jamais ce que Claude affirme, jamais un nom de parcours : le geste se lit à la
 * requête. Un geste fait dans un parcours vert est « testé », seulement dans un rouge « cassé », nulle part « jamais joué ».
 *
 * CE QU'ELLE REMPLACE : la recette ne disait que « 3 parcours sur 3 passent », sans dire ce qu'elle laissait de côté.
 * Les transitions d'un cycle et les modifications ne sont pas comptées (une ligne doit d'abord exister). PUR.
 */
import type { Manifeste } from '@/lib/backend/app/manifeste';
import { leDepotDuCorps } from './la-plateforme-de-la-copie';

export interface GesteDeclare {
  /** `creer:<table>`, `inscrire`, `payer`, `envoyer:<formulaire>`. */
  readonly cle: string;
  readonly fr: string;
  readonly en: string;
  /** Qui le fait : les rôles, `visiteur` ; vide : tout le monde. */
  readonly qui: readonly string[];
}

const FORMULAIRE = /\bformKey\s*[:=]\s*\{?\s*['"]([A-Za-z0-9_-]{1,60})['"]/g;

/** Les gestes que l'app déclare : ses tables à créer, l'inscription, le panier, les formulaires écrits dans ses pages. */
export function lesGestesDeclares(m: Pick<Manifeste, 'tables' | 'roles' | 'fonctions'>, siens: ReadonlyMap<string, string>): GesteDeclare[] {
  const gestes: GesteDeclare[] = [];
  for (const t of m.tables) {
    const qui = t.creation ?? t.ecriture;
    if (qui.length) gestes.push({ cle: `creer:${t.nom}`, fr: `Ajouter dans « ${t.libelle} »`, en: `Add to “${t.libelle}”`, qui });
  }
  const inscrits = m.roles.filter((r) => r.obtenu === 'inscription').map((r) => r.nom);
  if (inscrits.length) gestes.push({ cle: 'inscrire', fr: 'Créer son compte', en: 'Sign up', qui: inscrits });
  if (m.fonctions.panier) gestes.push({ cle: 'payer', fr: 'Payer le panier', en: 'Pay the cart', qui: [] });
  const formulaires = new Set<string>();
  for (const [chemin, source] of siens) if (/^src\/.+\.tsx?$/.test(chemin)) for (const x of source.matchAll(FORMULAIRE)) formulaires.add(x[1]!);
  for (const f of [...formulaires].sort()) gestes.push({ cle: `envoyer:${f}`, fr: `Envoyer le formulaire « ${f} »`, en: `Send the form “${f}”`, qui: [] });
  return gestes;
}

/**
 * Le geste qu'une requête RÉUSSIE de la page a fait ; `null` : aucun (une lecture, une page, une image). `site` et `base` :
 * les origines de l'app servie et de sa base.
 */
export function leGesteDeLaRequete(url: string, methode: string, corps: string | null, o: { readonly site: string; readonly base: string }): string | null {
  if (methode !== 'POST') return null;
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  const json = (): Record<string, unknown> => { try { return JSON.parse(corps ?? '{}') as Record<string, unknown>; } catch { return {}; } };
  if (u.origin === new URL(o.base).origin) {
    if (!/\/rest\/v1\/rpc\/voie_neuve_creer$/.test(u.pathname)) return null;
    const t = json().p_table;
    return typeof t === 'string' ? `creer:${t}` : null;
  }
  if (u.origin !== new URL(o.site).origin) return null;
  const api = /\/api\/(.+)$/.exec(u.pathname)?.[1];
  if (!api) return null;
  if (api === 'forms/submit') { const k = json().formKey; return typeof k === 'string' ? `envoyer:${k}` : null; }
  if (/^depot\/[^/]+$/.test(api)) { const t = (leDepotDuCorps(corps) as { table?: unknown } | null)?.table; return typeof t === 'string' ? `creer:${t}` : null; }
  if (/^pay\/[^/]+\/checkout$/.test(api)) return 'payer';
  if (/^comptes\/[^/]+\/inscrire$/.test(api)) return 'inscrire';
  return null;
}

export interface GesteCouvert extends GesteDeclare {
  readonly etat: 'teste' | 'casse' | 'jamais';
  /** Les parcours qui l'ont fait. */
  readonly par: readonly string[];
}

/** Chaque geste déclaré et ce qu'en dit le dernier passage. */
export function laCouverture(declares: readonly GesteDeclare[], parcours: readonly { readonly nom: string; readonly ok: boolean; readonly gestes?: readonly string[] }[]): GesteCouvert[] {
  return declares.map((g) => {
    const par = parcours.filter((p) => p.gestes?.includes(g.cle));
    return { ...g, etat: par.some((p) => p.ok) ? 'teste' : par.length ? 'casse' : 'jamais', par: par.map((p) => p.nom) };
  });
}
