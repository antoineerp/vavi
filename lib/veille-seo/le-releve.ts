/**
 * LE RELEVÉ DE LA SEMAINE — ce que l'agent SEO d'un site en ligne regarde chaque lundi, en chiffres EXÉCUTÉS : la note de
 * ses pages, les lectures de Google et des IA (`lib/seo/les-passages-des-robots`), les visites venues d'un moteur ou d'un
 * assistant, et, si le propriétaire a relié Search Console, ce que les gens tapent dans Google pour le trouver. Gardé
 * semaine après semaine, il fait l'historique de l'écran « Référencement ». PUR.
 *
 * Neuf dans vavi (Antoine, 02/12 : « un agent complet qui suit de temps en temps les stats, propose des corrections et
 * les fasse »). Remplace la note figée de l'écran, que rien ne suivait dans le temps.
 */
import type { ResumeDesPassages } from '@/lib/seo/les-passages-des-robots';
import type { Constat } from './les-constats';

export interface RechercheGoogle { readonly requete: string; readonly page: string | null; readonly clics: number; readonly impressions: number; readonly position: number }
export interface Google { readonly clics: number; readonly impressions: number; readonly position: number | null; readonly recherches: readonly RechercheGoogle[] }

export interface Releve {
  /** Le lundi de la semaine relevée (`AAAA-MM-JJ`). */
  readonly semaine: string;
  readonly note: number | null;
  readonly pages: number;
  readonly lectures: Readonly<Record<'assistant' | 'moteur' | 'entrainement', number>>;
  readonly visites: { readonly total: number; readonly moteurs: number; readonly assistants: number };
  /** `null` : Search Console n'est pas reliée (ou n'a pas répondu, `googlePourquoi` le dit). */
  readonly google: Google | null;
  readonly googlePourquoi?: string;
  readonly pagesLuesParLesAssistants: readonly { readonly chemin: string; readonly nombre: number }[];
  /** Ce que l'agent a trouvé à corriger, sans modèle (`les-constats.ts`). */
  readonly constats?: readonly Constat[];
  /** Ce que l'IA a fait : des propositions, ou pourquoi aucune (pas de clé, trop en attente, refus d'Anthropic). */
  readonly ia?: { readonly etat: 'propositions' | 'sans_cle' | 'en_attente' | 'echec'; readonly propositions: number; readonly pourquoi?: string };
}

/** Le lundi (UTC) de la semaine d'une date. PUR. */
export const leLundi = (d: Date): string => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7))).toISOString().slice(0, 10);

export function leReleve(o: {
  readonly semaine: string; readonly note: number | null; readonly pages: number; readonly passages: ResumeDesPassages;
  readonly visites: { readonly total: number; readonly moteurs: number; readonly assistants: number };
  readonly google: Google | { readonly pourquoi: string } | null;
}): Releve {
  const g = o.google && 'pourquoi' in o.google ? null : o.google;
  return {
    semaine: o.semaine, note: o.note, pages: o.pages,
    lectures: { ...o.passages.parFamille }, visites: o.visites, google: g,
    ...(o.google && 'pourquoi' in o.google ? { googlePourquoi: o.google.pourquoi } : {}),
    pagesLuesParLesAssistants: o.passages.pagesLuesParLesAssistants,
  };
}

/** Un relevé gardé, relu ; ce qui ne se lit pas est `null`. PUR. */
export function lireUnReleve(x: unknown): Releve | null {
  if (!x || typeof x !== 'object') return null;
  const r = x as Partial<Releve>;
  if (typeof r.semaine !== 'string' || !r.lectures || !r.visites) return null;
  return { semaine: r.semaine, note: typeof r.note === 'number' ? r.note : null, pages: Number(r.pages) || 0,
    lectures: { assistant: Number(r.lectures.assistant) || 0, moteur: Number(r.lectures.moteur) || 0, entrainement: Number(r.lectures.entrainement) || 0 },
    visites: { total: Number(r.visites.total) || 0, moteurs: Number(r.visites.moteurs) || 0, assistants: Number(r.visites.assistants) || 0 },
    google: r.google ?? null, ...(r.googlePourquoi ? { googlePourquoi: String(r.googlePourquoi) } : {}),
    pagesLuesParLesAssistants: Array.isArray(r.pagesLuesParLesAssistants) ? r.pagesLuesParLesAssistants : [],
    ...(Array.isArray(r.constats) ? { constats: r.constats } : {}), ...(r.ia && typeof r.ia === 'object' ? { ia: r.ia } : {}) };
}

/**
 * La propriété Search Console qui couvre le site : son adresse exacte (`https://hote/`), ou le domaine (`sc-domain:`)
 * dont l'hôte fait partie. `null` : le compte relié ne l'a pas (le propriétaire l'ajoute dans Search Console). PUR.
 */
export function laProprieteDuSite(sites: unknown, racine: string): string | null {
  const liste = (sites as { siteEntry?: { siteUrl?: unknown; permissionLevel?: unknown }[] } | null)?.siteEntry;
  if (!Array.isArray(liste) || !racine) return null;
  let hote: string;
  try { hote = new URL(racine).hostname.toLowerCase(); } catch { return null; }
  const urls = liste.filter((s) => s.permissionLevel !== 'siteUnverifiedUser').map((s) => String(s.siteUrl ?? ''));
  const exacte = urls.find((u) => u.replace(/\/+$/, '').toLowerCase() === racine.replace(/\/+$/, '').toLowerCase());
  if (exacte) return exacte;
  return urls.find((u) => u.startsWith('sc-domain:') && (hote === u.slice(10).toLowerCase() || hote.endsWith(`.${u.slice(10).toLowerCase()}`))) ?? null;
}

/** La requête Search Console des 28 jours finis (Google a 2 à 3 jours de retard). PUR. */
export function laRequeteGoogle(aujourdhui: Date): Record<string, unknown> {
  const jour = (n: number) => new Date(aujourdhui.getTime() - n * 86_400_000).toISOString().slice(0, 10);
  return { startDate: jour(30), endDate: jour(3), dimensions: ['page', 'query'], rowLimit: 250 };
}

/** Les lignes de Search Console, relues : les totaux et les recherches les plus vues, la page ramenée à son chemin. PUR. */
export function lireLaReponseGoogle(x: unknown): Google | null {
  const lignes = (x as { rows?: { keys?: unknown[]; clicks?: unknown; impressions?: unknown; position?: unknown }[] } | null)?.rows;
  if (x === null || typeof x !== 'object') return null;
  const rs: RechercheGoogle[] = (Array.isArray(lignes) ? lignes : []).flatMap((l) => {
    const [page, requete] = Array.isArray(l.keys) ? l.keys.map(String) : [];
    if (!requete) return [];
    let chemin: string | null = null;
    try { chemin = page ? new URL(page).pathname.replace(/\/+$/, '') || '/' : null; } catch { chemin = null; }
    return [{ requete: requete.slice(0, 200), page: chemin, clics: Number(l.clicks) || 0, impressions: Number(l.impressions) || 0, position: Math.round((Number(l.position) || 0) * 10) / 10 }];
  });
  const impressions = rs.reduce((s, r) => s + r.impressions, 0);
  return {
    clics: rs.reduce((s, r) => s + r.clics, 0), impressions,
    position: impressions ? Math.round((rs.reduce((s, r) => s + r.position * r.impressions, 0) / impressions) * 10) / 10 : null,
    recherches: [...rs].sort((a, b) => b.impressions - a.impressions || a.requete.localeCompare(b.requete)).slice(0, 40),
  };
}

export interface Ecart { readonly avant: number | null; readonly apres: number; readonly ecart: number | null }
/** Ce qui a bougé d'une semaine à l'autre ; `ecart` en %, `null` sans semaine d'avant ou partie de zéro. PUR. */
export function lesEcarts(actuel: Releve, precedent: Releve | null): Readonly<Record<'lecturesIa' | 'visitesIa' | 'visitesMoteurs' | 'clicsGoogle', Ecart>> {
  const e = (apres: number, avant: number | null | undefined): Ecart => ({ avant: avant ?? null, apres, ecart: avant ? Math.round(((apres - avant) / avant) * 100) : null });
  return {
    lecturesIa: e(actuel.lectures.assistant, precedent?.lectures.assistant),
    visitesIa: e(actuel.visites.assistants, precedent?.visites.assistants),
    visitesMoteurs: e(actuel.visites.moteurs, precedent?.visites.moteurs),
    clicsGoogle: e(actuel.google?.clics ?? 0, precedent ? precedent.google?.clics ?? null : null),
  };
}
