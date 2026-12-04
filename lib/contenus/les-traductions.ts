/**
 * LES TEXTES D'UNE APP À PLUSIEURS LANGUES, RÉÉCRITS PAR LA PERSONNE — sans modèle. PUR.
 *
 * Une app à plusieurs langues écrit ses textes dans `contenus({ fr: { … }, en: { … } })` (`src/lib/textes.ts` du gabarit) :
 * la page les affiche par `textes(…)`, aucun n'est donc entre balises, et l'aperçu ne pouvait en désigner aucun (Antoine,
 * 04/12 : vavi doit prendre en charge les sites multilingues). Ici, chaque texte est relevé dans le code, rangé par clé avec
 * sa traduction dans chaque langue d'app.json ; la personne en réécrit un, vavi remplace CE littéral seul, relu au
 * caractère près (même place, même texte), comme un texte de l'aperçu (exception à la règle 4, décidée le 24/11).
 *
 * Ce qu'il remplace : rien ; les textes d'une app multilingue n'étaient modifiables que par Claude.
 */
import ts from 'typescript';
import { estFige } from '@/squelette/registre';

/** Un texte écrit dans le code : sa place, ce qu'il dit. */
export interface Litteral { readonly debut: number; readonly fin: number; readonly texte: string }
/** Une clé de `contenus` (`accueil.titre`) et son texte dans chaque langue où il est écrit. */
export interface Traduction { readonly fichier: string; readonly cle: string; readonly langues: Readonly<Record<string, Litteral>> }

export const LONGUEUR_MAX_D_UNE_TRADUCTION = 2000;
export const TRADUCTIONS_MAX = 2000;

const nomDe = (n: ts.PropertyName, source: ts.SourceFile): string | null =>
  ts.isIdentifier(n) || ts.isStringLiteral(n) || ts.isNumericLiteral(n) || ts.isPrivateIdentifier(n) ? n.text : ts.isComputedPropertyName(n) ? null : n.getText(source);

/** Sans `as const`, `satisfies`, parenthèses : l'objet écrit. */
const nu = (e: ts.Expression): ts.Expression =>
  ts.isAsExpression(e) || ts.isSatisfiesExpression(e) || ts.isParenthesizedExpression(e) || ts.isTypeAssertionExpression(e) ? nu(e.expression) : e;

function releverLesTextes(e: ts.Expression, cle: string, source: ts.SourceFile, sortie: Map<string, Litteral>): void {
  const x = nu(e);
  if (ts.isStringLiteral(x) || ts.isNoSubstitutionTemplateLiteral(x)) {
    sortie.set(cle, { debut: x.getStart(source), fin: x.getEnd(), texte: x.text });
  } else if (ts.isObjectLiteralExpression(x)) {
    for (const p of x.properties) {
      if (!ts.isPropertyAssignment(p)) continue;
      const n = nomDe(p.name, source);
      if (n !== null) releverLesTextes(p.initializer, cle ? `${cle}.${n}` : n, source, sortie);
    }
  } else if (ts.isArrayLiteralExpression(x)) {
    x.elements.forEach((el, i) => { if (!ts.isSpreadElement(el) && !ts.isOmittedExpression(el)) releverLesTextes(el, `${cle}.${i + 1}`, source, sortie); });
  }
}

/** Les appels `contenus({ … })` d'un fichier, chacun rangé langue → clé → texte. */
function lesContenusDuFichier(code: string, fichier: string, langues: readonly string[]): Map<string, Map<string, Litteral>>[] {
  const source = ts.createSourceFile(fichier, code, ts.ScriptTarget.Latest, true, fichier.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const blocs: Map<string, Map<string, Litteral>>[] = [];
  const visiter = (n: ts.Node): void => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'contenus' && n.arguments[0]) {
      const o = nu(n.arguments[0]);
      if (ts.isObjectLiteralExpression(o)) {
        const parLangue = new Map<string, Map<string, Litteral>>();
        for (const p of o.properties) {
          if (!ts.isPropertyAssignment(p)) continue;
          const l = nomDe(p.name, source);
          if (l === null || !langues.includes(l)) continue;
          const textes = new Map<string, Litteral>();
          releverLesTextes(p.initializer, '', source, textes);
          parLangue.set(l, textes);
        }
        if (parLangue.size) blocs.push(parLangue);
      }
    }
    ts.forEachChild(n, visiter);
  };
  visiter(source);
  return blocs;
}

/**
 * Les textes de l'app dans chaque langue, rangés par fichier puis par clé, dans l'ordre de la principale. Seuls les fichiers
 * de Claude (jamais un fichier du cadre) ; une clé n'apparaît que si la principale l'écrit.
 */
export function lesTraductions(fichiers: ReadonlyMap<string, string>, langues: readonly string[]): readonly Traduction[] {
  const principale = langues[0];
  if (!principale || langues.length < 2) return [];
  const r: Traduction[] = [];
  for (const [fichier, code] of [...fichiers].sort(([a], [b]) => a.localeCompare(b))) {
    if (!/^src\/.+\.(tsx|ts)$/.test(fichier) || estFige(fichier) || !code.includes('contenus')) continue;
    for (const bloc of lesContenusDuFichier(code, fichier, langues)) {
      for (const [cle, texte] of bloc.get(principale) ?? []) {
        const parLangue: Record<string, Litteral> = { [principale]: texte };
        for (const l of langues.slice(1)) { const t = bloc.get(l)?.get(cle); if (t) parLangue[l] = t; }
        r.push({ fichier, cle, langues: parLangue });
        if (r.length >= TRADUCTIONS_MAX) return r;
      }
    }
  }
  return r;
}

/** Un texte réécrit : sa place et ce qu'il disait (relus), ce qui le remplace. */
export interface TraductionReecrite { readonly debut: number; readonly fin: number; readonly texte: string; readonly apres: string }

/** Le littéral écrit dans le style du code d'origine : entre apostrophes s'il l'était, sinon entre guillemets. */
function ecrire(origine: string, valeur: string): string {
  if (origine.startsWith('\'')) return `'${JSON.stringify(valeur).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, '\\\'')}'`;
  return JSON.stringify(valeur);
}

export type IssueDesTraductions = { readonly lu: true; readonly code: string } | { readonly lu: false; readonly pourquoi: 'texte_change' | 'texte_vide' | 'texte_trop_long' };

/**
 * Le fichier, ses textes réécrits : chacun relu (un texte de `contenus` à cette place, disant ce que la console montrait),
 * puis remplacé de la fin vers le début. Un texte qui a bougé, vide ou trop long : refusé, rien n'est écrit.
 */
export function reecrireLesTraductions(code: string, fichier: string, langues: readonly string[], reecrits: readonly TraductionReecrite[]): IssueDesTraductions {
  const places = new Map<string, Litteral>();
  for (const bloc of lesContenusDuFichier(code, fichier, langues)) for (const textes of bloc.values()) for (const t of textes.values()) places.set(`${t.debut}-${t.fin}`, t);
  const plan: TraductionReecrite[] = [];
  for (const x of reecrits) {
    const t = places.get(`${x.debut}-${x.fin}`);
    if (!t || t.texte !== x.texte) return { lu: false, pourquoi: 'texte_change' };
    if (!x.apres.trim()) return { lu: false, pourquoi: 'texte_vide' };
    if (x.apres.length > LONGUEUR_MAX_D_UNE_TRADUCTION) return { lu: false, pourquoi: 'texte_trop_long' };
    if (x.apres !== x.texte) plan.push(x);
  }
  let r = code;
  for (const x of [...plan].sort((a, b) => b.debut - a.debut)) r = `${r.slice(0, x.debut)}${ecrire(r.slice(x.debut, x.fin), x.apres)}${r.slice(x.fin)}`;
  return { lu: true, code: r };
}
