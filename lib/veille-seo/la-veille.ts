/**
 * LA VEILLE D'UN SITE — une course de l'agent SEO, pour UN site en ligne : le relevé de la semaine (gardé), puis, si le
 * propriétaire a posé sa clé Anthropic, les propositions du modèle relues contre le site réel (gardées « à valider »).
 * Rien n'est appliqué ici : le propriétaire applique ou écarte dans « Référencement » (la règle zéro écrivain ; le choix
 * d'Antoine sur l'application automatique est attendu). Les dépendances sont injectées : la tournée de pg_cron et le
 * bouton « Lancer maintenant » les branchent sur le réel (`app/_partage/la-veille-seo-reelle.ts`).
 */
import type { Decouverte } from '@/lib/seo/la-decouverte';
import { laNoteDuSite, lesNotes } from '@/lib/seo/la-note';
import { resumerLesPassages, type PassageCompte } from '@/lib/seo/les-passages-des-robots';
import { depuisLaRecherche, type Visite } from '@/lib/formulaires/l-audience';
import { laRequete, lireLaReponse, type ReponseDuModele } from '@/lib/capacites/l-ia';
import { leReleve, type Google, type Releve } from './le-releve';
import { lesConstats } from './les-constats';
import { laDemande, lireLesPropositions, SCHEMA_DES_PROPOSITIONS, type Proposition } from './les-propositions';

type Issue<T> = { readonly lu: true; readonly valeur: T } | { readonly lu: false; readonly pourquoi: string };

export interface DependancesDeLaVeille {
  readonly semaine: string;
  readonly decouverte: () => Promise<Decouverte | null>;
  readonly imageDePartage: () => Promise<boolean>;
  readonly passages: () => Promise<readonly PassageCompte[] | null>;
  readonly visites: () => Promise<readonly Visite[] | null>;
  /** `null` : Search Console n'est pas reliée ; `{ pourquoi }` : reliée mais pas lue. */
  readonly google: () => Promise<Google | { readonly pourquoi: string } | null>;
  readonly precedent: () => Promise<Releve | null>;
  readonly enAttente: () => Promise<readonly Proposition[] | null>;
  /** La clé Anthropic du propriétaire, ouverte ; `null` : il n'en a pas posé. */
  readonly cleIA: () => Promise<string | null>;
  readonly modele: string;
  readonly appeler: (cle: string, requete: Record<string, unknown>) => Promise<Issue<ReponseDuModele>>;
  readonly garderLeReleve: (r: Releve, resume: string | null, jetons: number) => Promise<boolean>;
  readonly garderLesPropositions: (ps: readonly Proposition[]) => Promise<boolean>;
}

export type IssueDeLaVeille =
  | { readonly fait: true; readonly releve: Releve; readonly propositions: number; readonly ecartees: number; readonly sansIA?: 'sans_cle' | string; readonly jetons: number }
  | { readonly fait: false; readonly pourquoi: string };

/** En attente au plus : au-delà, l'agent mesure sans rien proposer de plus, le propriétaire a déjà de quoi faire. */
export const EN_ATTENTE_AU_PLUS = 12;

export async function veiller(d: DependancesDeLaVeille): Promise<IssueDeLaVeille> {
  const decouverte = await d.decouverte();
  if (!decouverte) return { fait: false, pourquoi: 'the online build has no discovery file (decouverte.json): publish the site again' };
  const [image, passages, visites, google, precedent, enAttente] = await Promise.all([d.imageDePartage(), d.passages(), d.visites(), d.google(), d.precedent(), d.enAttente()]);
  if (passages === null || visites === null || enAttente === null) return { fait: false, pourquoi: 'the database did not answer' };
  const notes = lesNotes(decouverte, { image });
  const recherche = depuisLaRecherche(visites);
  const releve = leReleve({ semaine: d.semaine, note: laNoteDuSite(notes), pages: decouverte.pages.filter((p) => !p.cachee).length,
    passages: resumerLesPassages(passages), visites: { total: visites.length, moteurs: recherche.moteurs, assistants: recherche.assistants }, google });

  let resume: string | null = null, jetons = 0, propositions: readonly Proposition[] = [], ecartees = 0;
  let sansIA: string | undefined;
  const cle = enAttente.length >= EN_ATTENTE_AU_PLUS ? null : await d.cleIA();
  if (enAttente.length >= EN_ATTENTE_AU_PLUS) sansIA = 'en_attente';
  else if (!cle) sansIA = 'sans_cle';
  else {
    const q = laDemande({ decouverte, notes, releve, precedent, enAttente });
    const requete = laRequete({ prompt: q.prompt, system: q.system, maxTokens: 4000, images: [], proposer: null,
      outil: { name: 'reponse', description: 'The proposals for this week.', input_schema: SCHEMA_DES_PROPOSITIONS as unknown as Record<string, unknown> } }, d.modele);
    const r = await d.appeler(cle, requete);
    if (!r.lu) sansIA = r.pourquoi;
    else {
      jetons = (r.valeur.usage?.input_tokens ?? 0) + (r.valeur.usage?.output_tokens ?? 0);
      const v = lireLaReponse(r.valeur, true);
      if (v.etat !== 'decide') sansIA = v.etat === 'tronque' ? 'the answer was cut' : 'the model gave no proposal';
      else {
        const l = lireLesPropositions(v.donnee, decouverte, enAttente);
        resume = l.resume || null; propositions = l.propositions; ecartees = l.ecartees;
      }
    }
  }
  const ia: NonNullable<Releve['ia']> = !sansIA ? { etat: 'propositions', propositions: propositions.length }
    : sansIA === 'sans_cle' || sansIA === 'en_attente' ? { etat: sansIA, propositions: 0 } : { etat: 'echec', propositions: 0, pourquoi: sansIA };
  const complet: Releve = { ...releve, constats: lesConstats(notes, releve), ia };
  if (!(await d.garderLeReleve(complet, resume, jetons))) return { fait: false, pourquoi: 'the weekly report could not be saved' };
  if (propositions.length && !(await d.garderLesPropositions(propositions))) return { fait: false, pourquoi: 'the proposals could not be saved' };
  return { fait: true, releve: complet, propositions: propositions.length, ecartees, jetons, ...(sansIA ? { sansIA } : {}) };
}
