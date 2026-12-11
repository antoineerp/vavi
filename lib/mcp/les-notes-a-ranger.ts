/**
 * CE QUI RESTE À RANGER DANS LES NOTES DU PROJET (Antoine, 11/12 : « on devait identifier des failles dans ce que Claude
 * retient et je pense qu'elles sont toujours là »). Ce qu'elle remplace : la seule prose de `write_notes` (PR 265, 08/12),
 * que Claude lisait en écrivant mais qui ne disait rien des notes DÉJÀ écrites ; des notes d'avant les rubriques sont
 * restées hors rubrique, en anglais, une décision remplacée recopiée (« replaces: … »), une limite de vavi levée depuis,
 * une demande sans date jamais close.
 *
 * vavi n'appelle aucun modèle (règle 3) : il ne juge pas le sens. Il rend des FAITS ligne par ligne, mesurés au caractère
 * (rubrique, date, décision remplacée recopiée, outil de vavi nommé, fichier disparu, demande ancienne, longueur, langue
 * des mots courants — celle-ci nommée comme un indice). Claude les lit à chaque `get_project_state`, `ouvrir_chantier` et
 * `write_notes`, range les notes et dit à la personne ce qu'il a retiré. Jamais un refus (Antoine, 25/11). PURE.
 */
import { OUTILS } from '@/lib/consignes/instructions';

export const RUBRIQUES_DES_NOTES = ['Client', 'Brand', 'Decisions', 'Requests'] as const;
/** Au-delà, les notes se relisent mal à chaque conversation : le détail du code est dans les fichiers. */
export const NOTES_TROP_LONGUES = 6000;
/** Une demande « à faire » plus vieille que cela se vérifie : faite, abandonnée, ou encore voulue. */
export const JOURS_D_UNE_DEMANDE = 14;
const AU_PLUS = 25;

export type Defaut = 'outside_headings' | 'undated' | 'replaced_choice_kept' | 'vavi_mechanics' | 'missing_file' | 'old_request';
export interface LigneARanger { readonly line: string; readonly why: Defaut }
export interface NotesARanger {
  readonly to_tidy: readonly LigneARanger[];
  readonly too_long: boolean;
  readonly language_hint: 'en' | 'fr' | 'mixed' | 'unknown';
}

const DATE = /^(?:[-*]\s*)?(\d{4}-\d{2}-\d{2})\b/;
const REMPLACEE = /\b(?:replaces|replaced|remplace|remplacée?s?)\s*:\s*\S/i;
/** Les outils de vavi, sauf ceux qui essaient l'app elle-même (« essayer l'agent avec telle entrée » est un savoir de l'app). */
const OUTIL_DE_VAVI = new RegExp(`\\b(?:${OUTILS.filter((o) => o !== 'try_agent' && o !== 'try_journey').join('|')})\\b`);
const CHEMIN = /\bsrc\/[\w\-./$]*[\w$]/g;
const MOTS = {
  en: new Set(['the', 'and', 'is', 'are', 'of', 'to', 'only', 'never', 'with', 'not', 'by', 'on', 'for', 'be', 'it', 'or', 'once', 'until']),
  fr: new Set(['le', 'la', 'les', 'et', 'est', 'sont', 'des', 'du', 'pour', 'pas', 'jamais', 'avec', 'sur', 'dans', 'au', 'aux', 'ou', 'une']),
};

/** La langue des mots courants : un INDICE (les citations dans l'autre langue comptent aussi), jamais un verdict. */
export function laLangueDesMots(texte: string): NotesARanger['language_hint'] {
  let en = 0; let fr = 0;
  for (const m of texte.toLowerCase().split(/[^a-zà-ÿ]+/)) { if (MOTS.en.has(m)) en++; if (MOTS.fr.has(m)) fr++; }
  if (en + fr < 12) return 'unknown';
  if (en >= 2 * fr) return 'en';
  if (fr >= 2 * en) return 'fr';
  return 'mixed';
}

/**
 * Les lignes à ranger. `fichiers` : les chemins du projet (absent : le contrôle des fichiers n'est pas fait) ;
 * `aujourdhui` : AAAA-MM-JJ.
 */
export function lesNotesARanger(texte: string | null, aujourdhui: string, fichiers?: ReadonlySet<string>): NotesARanger | null {
  if (!texte || !texte.trim()) return null;
  const aRanger: LigneARanger[] = [];
  const dire = (line: string, why: Defaut) => { if (aRanger.length < AU_PLUS) aRanger.push({ line: line.length > 160 ? `${line.slice(0, 157)}…` : line, why }); };
  const limite = Date.parse(aujourdhui) - JOURS_D_UNE_DEMANDE * 86_400_000;
  let rubrique: string | null = null;
  for (const brute of texte.split('\n')) {
    const l = brute.trim();
    if (!l) continue;
    const titre = /^#{1,6}\s*(.+)$/.exec(l);
    if (titre) { rubrique = (RUBRIQUES_DES_NOTES as readonly string[]).find((r) => r.toLowerCase() === titre[1]!.trim().toLowerCase()) ?? null; continue; }
    if (rubrique === null) dire(l, 'outside_headings');
    const date = DATE.exec(l)?.[1] ?? null;
    if ((rubrique === 'Decisions' || rubrique === 'Requests') && !date) dire(l, 'undated');
    if (REMPLACEE.test(l)) dire(l, 'replaced_choice_kept');
    if (OUTIL_DE_VAVI.test(l)) dire(l, 'vavi_mechanics');
    if (fichiers) {
      const absent = (l.match(CHEMIN) ?? []).find((c) => !fichiers.has(c) && ![...fichiers].some((f) => f.startsWith(`${c.replace(/\/$/, '')}/`)));
      if (absent) dire(l, 'missing_file');
    }
    if (rubrique === 'Requests' && date && Date.parse(date) < limite) dire(l, 'old_request');
  }
  return { to_tidy: aRanger, too_long: texte.length > NOTES_TROP_LONGUES, language_hint: laLangueDesMots(texte) };
}

/** Ce que chaque fait demande à Claude, dit une fois avec la liste. */
export const CE_QUE_DIT_CHAQUE_DEFAUT: Readonly<Record<Defaut | 'too_long' | 'language', string>> = {
  outside_headings: 'not under ## Client, ## Brand, ## Decisions or ## Requests: move it under the right one',
  undated: 'a decision or a request without its date (YYYY-MM-DD first): date it, or remove it if no longer true',
  replaced_choice_kept: 'the replaced choice is still written: keep only the new choice; the console keeps every previous version',
  vavi_mechanics: 'names a vavi tool: if it states a fact about vavi itself (a limit, a workaround), it is not a note and may be outdated (vavi changes every day): remove it',
  missing_file: 'names a file that no longer exists in the project: update or remove the line',
  old_request: `a request older than ${JOURS_D_UNE_DEMANDE} days: if done, remove it; if still wanted, keep it; if unsure, ask the person`,
  too_long: `over ${NOTES_TROP_LONGUES} characters: keep what a later conversation needs (choices and their why); code details live in the files`,
  language: 'measured on common words, a hint only: if it is not the language the person writes in, rewrite the notes in theirs',
};

/** La consigne rendue avec les faits : ranger dans la prochaine écriture, dire à la personne ce qui est retiré. */
export function laConsigneDeRangement(n: NotesARanger | null): string | null {
  if (!n || (!n.to_tidy.length && !n.too_long)) return null;
  return 'Tidy the project notes in your next `write_notes` (before or with your change, never instead of it): fix each line of `to_tidy` as its `why` says (see `why_means`), in the language the person writes in. Then tell the person, in one or two sentences, what you removed or rewrote.';
}
