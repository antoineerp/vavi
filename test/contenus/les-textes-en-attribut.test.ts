/**
 * « GÉRER LE CONTENU » CHANGE AUSSI LES PRIX ET LES TITRES PASSÉS À UN COMPOSANT (Antoine, 02/12 : « on ne peut que changer
 * les photos alors qu'on devrait pouvoir changer aussi les prix, le texte »). Rouge avant : `<Prix prix="50 €" />` n'était
 * situé nulle part, et « 50 € » n'était pas un texte (pas deux lettres).
 */
import { describe, expect, it } from 'vitest';
import { estUnTexte, poserLesTextesSitues, textesDesAttributs, textesDuCode } from '@/squelette/gabarit/src/lib/textes-situes';
import { laSituationDUnAttribut, lesPassagesDesignes, reecrireLesPassages } from '@/lib/contenus/les-textes';

const SOINS = `import { Prix } from './communs';
export function Soins() {
  return (
    <section>
      <h3 className="titre">Massage californien</h3>
      <p>Un massage de relaxation intense.</p>
      <Prix duree="1 h" prix="70 €" />
      <h3 className="titre">Massage abhyanga</h3>
      <p>Un massage indien issu de l&apos;ayurvéda.</p>
      <Prix duree="1 h" prix="70 €" />
      <Ligne valeur="drainage" titre="Drainage lymphatique" resume="1 h · 70 €" className="border-b" />
      <Photo nom="orig_madero" tailles="(min-width: 768px) 40vw, 100vw" />
    </section>
  );
}
`;
const F = 'src/accueil/soins.tsx';
const fichiers = new Map([[F, SOINS]]);
const situationDe = (texte: string) => {
  const pose = poserLesTextesSitues(SOINS, F)!;
  const t = textesDuCode(SOINS).find((x) => x.texte === texte)!;
  return [...pose.matchAll(/data-texte="([^"]+)"/g)].map((x) => x[1]!).find((v) => v.includes(`:${t.debut}-${t.fin}`))!;
};

describe('les textes passés en attribut', () => {
  it('un prix, une durée sont des textes ; un nombre seul, un nom de fichier, non', () => {
    expect(estUnTexte('50 €')).toBe(true);
    expect(estUnTexte('1 h 30')).toBe(true);
    expect(estUnTexte('12')).toBe(false);
    expect(estUnTexte('orig_madero')).toBe(false);
  });
  it('les attributs de texte sont lus ; la forme, la clé, la taille et les noms de photo, jamais', () => {
    expect(textesDesAttributs(SOINS).map((t) => t.texte)).toEqual(['1 h', '70 €', '1 h', '70 €', 'Drainage lymphatique', '1 h · 70 €']);
  });
  it('le prix cliqué est celui écrit entre ses voisins situés, même quand le même prix est écrit deux fois', () => {
    const s = laSituationDUnAttribut(fichiers, '70 €', { avant: situationDe('Un massage indien issu de l’ayurvéda.'.replace('’', "'")), apres: null });
    const d = s ? lesPassagesDesignes(fichiers, s) : null;
    expect(d?.lu && d.valeur.passages.map((p) => p.texte)).toEqual(['70 €']);
    const r = reecrireLesPassages(SOINS, d && d.lu ? d.valeur.passages.map((p) => ({ ...p, apres: '75 €' })) : []);
    expect(r.lu && r.valeur).toBe(SOINS.replace(/(abhyanga[\s\S]*?)prix="70 €"/, '$1prix="75 €"'));
  });
  it('sans voisin qui tranche, deux attributs du même texte : rien n’est deviné ; un seul : c’est lui', () => {
    expect(laSituationDUnAttribut(fichiers, '70 €', {})).toBeNull();
    expect(laSituationDUnAttribut(fichiers, 'Drainage lymphatique', {})).toMatch(/^src\/accueil\/soins\.tsx:\d+-\d+$/);
    expect(laSituationDUnAttribut(fichiers, 'Massage inconnu', {})).toBeNull();
  });
  it('un texte avec guillemet ou esperluette s’écrit en chaîne, relue à l’identique', () => {
    const s = laSituationDUnAttribut(fichiers, 'Drainage lymphatique', {})!;
    const d = lesPassagesDesignes(fichiers, s);
    const r = reecrireLesPassages(SOINS, d.lu ? d.valeur.passages.map((p) => ({ ...p, apres: 'Le « drainage » & co "doux"' })) : []);
    expect(r.lu && textesDesAttributs(r.valeur).map((t) => t.texte)).toContain('Le « drainage » & co "doux"');
  });
});
