/**
 * INCIDENT 09/12 (OneBotBike, « Manuels ») : le formulaire d'une ligne n'offrait aucun moyen de déposer le fichier de sa
 * colonne `fichier` ; Antoine : « vavi ne doit pas empêcher de déposer des fichiers ». Le formulaire porte maintenant le
 * fichier choisi, ou « retirer » ; la cellule nomme le fichier déposé.
 */
import { describe, expect, it } from 'vitest';
import { enTexte, estUnFichier, leNomDuFichier, lesFichiersDeLaSaisie, type TableDeLaConsole } from '@/lib/donnees/les-donnees';

const T: Pick<TableDeLaConsole, 'colonnes'> = { colonnes: [
  { nom: 'titre', libelle: 'Titre', type: 'texte', obligatoire: true, ecrivable: true },
  { nom: 'fichier', libelle: 'Fichier PDF', type: 'fichier', obligatoire: false, ecrivable: false },
  { nom: 'photo', libelle: 'Photo', type: 'image', obligatoire: false, ecrivable: false },
] };
const unFichier = (name: string, size: number) => ({ name, size, estUnFichier: true as const });
const estRecu = (v: unknown): v is ReturnType<typeof unFichier> => Boolean(v && typeof v === 'object' && (v as { estUnFichier?: unknown }).estUnFichier);

describe('le fichier d’une ligne, dans la console', () => {
  it('le fichier choisi part dans sa colonne ; un champ laissé vide ne change rien ; une colonne qui n’est pas un fichier n’en reçoit pas', () => {
    const pdf = unFichier('manuel.pdf', 1200);
    const r = lesFichiersDeLaSaisie(T, [['titre', 'Manuel'], ['fichier', pdf], ['photo', unFichier('', 0)], ['titre', unFichier('x.pdf', 3)]], estRecu);
    expect(r.deposes).toEqual([{ colonne: 'fichier', fichier: pdf }]);
    expect(r.retires).toEqual([]);
  });
  it('« Retirer ce fichier » vide sa colonne, sauf si un autre fichier y est choisi', () => {
    expect(lesFichiersDeLaSaisie(T, [['retirer.photo', 'on'], ['retirer.titre', 'on']], estRecu).retires).toEqual(['photo']);
    expect(lesFichiersDeLaSaisie(T, [['retirer.fichier', 'on'], ['fichier', unFichier('b.pdf', 9)]], estRecu).retires).toEqual([]);
  });
  it('la cellule nomme le fichier déposé et sa taille ; rien déposé : « — »', () => {
    expect(estUnFichier({ type: 'fichier' }) && estUnFichier({ type: 'image' }) && !estUnFichier({ type: 'texte' })).toBe(true);
    expect(leNomDuFichier({ chemin: 'p/manuels/1/a', nom: 'Manuel FR.pdf', taille: 3 * 1024 * 1024 })).toBe('Manuel FR.pdf (3.0 Mo)');
    expect(leNomDuFichier({ nom: 'sans chemin' })).toBeNull();
    expect(enTexte({ type: 'fichier' }, { chemin: 'p/x', nom: 'a.pdf', taille: 2048 }, 'fr')).toBe('a.pdf (2 Ko)');
    expect(enTexte({ type: 'fichier' }, null, 'fr')).toBe('—');
  });
});
