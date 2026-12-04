/**
 * 04/12 (Antoine : « il faut que vavi prenne en charge le multilangue ») : les textes d'une app à plusieurs langues vivent
 * dans `contenus({ fr, en, … })`, hors des balises : l'aperçu ne pouvait en désigner aucun, la personne ne pouvait pas les
 * corriger. Ici, ils sont relevés par clé et par langue, et un texte se réécrit seul, relu à sa place.
 */
import { describe, expect, it } from 'vitest';
import { lesTraductions, reecrireLesTraductions } from '@/lib/contenus/les-traductions';

const PAGE = `import { contenus, textes } from '@/lib/textes';
const C = contenus({
  fr: { titre: 'Le vélo qui se plie', points: ['Léger', "Solide"], appel: { bouton: \`Essayer\` } },
  en: { titre: 'The bike that folds', points: ['Light', 'Sturdy'], appel: { bouton: 'Try it' } },
  es: { titre: 'La bici que se pliega', points: ['Ligera', 'Sólida'], appel: { bouton: 'Probar' } },
} as const);
export default function Accueil() { const T = textes(C); return <h1>{T.titre}</h1>; }
`;
const F = new Map([['src/pages/Accueil.tsx', PAGE], ['src/lib/textes.ts', 'export function contenus(c: unknown) { return c; }']]);

describe('les textes dans chaque langue', () => {
  it('sont relevés par clé, chacun avec sa traduction, hors des fichiers du cadre', () => {
    const t = lesTraductions(F, ['fr', 'en', 'es']);
    expect(t.map((x) => x.cle)).toEqual(['titre', 'points.1', 'points.2', 'appel.bouton']);
    expect(t[0]!.langues.en!.texte).toBe('The bike that folds');
    expect(t[3]!.langues.fr!.texte).toBe('Essayer');
    expect(lesTraductions(F, ['fr'])).toEqual([]);
  });
  it('un texte se réécrit seul, à sa place, dans le style du code ; un texte qui a bougé ne s’écrit pas', () => {
    const t = lesTraductions(F, ['fr', 'en', 'es']);
    const en = t[0]!.langues.en!, es = t[1]!.langues.es!;
    const r = reecrireLesTraductions(PAGE, 'src/pages/Accueil.tsx', ['fr', 'en', 'es'], [{ ...en, apres: 'The bike that folds in 10 s' }, { ...es, apres: 'Muy ligera, l\'aluminio' }]);
    expect(r.lu).toBe(true);
    const code = (r as { code: string }).code;
    expect(code).toContain("titre: 'The bike that folds in 10 s'");
    expect(code).toContain("points: ['Muy ligera, l\\'aluminio', 'Sólida']");
    expect(code.replace("'The bike that folds in 10 s'", "'The bike that folds'").replace("'Muy ligera, l\\'aluminio'", "'Ligera'")).toBe(PAGE);
    expect(reecrireLesTraductions(code, 'src/pages/Accueil.tsx', ['fr', 'en', 'es'], [{ ...en, apres: 'x' }])).toEqual({ lu: false, pourquoi: 'texte_change' });
    expect(reecrireLesTraductions(PAGE, 'src/pages/Accueil.tsx', ['fr', 'en', 'es'], [{ ...en, apres: '  ' }])).toEqual({ lu: false, pourquoi: 'texte_vide' });
  });
});
