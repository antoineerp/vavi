/**
 * CE QUI CHANGE DANS LES NOTES (Antoine, 08/12 : « est-ce qu'il peut créer des conflits en ajoutant du texte qui dirait
 * l'inverse d'une règle précédente ? ») : vavi n'appelle aucun modèle (règle 3), il ne juge donc pas si deux lignes se
 * contredisent. Il rend le fait : les lignes retirées et les lignes ajoutées, au caractère près (titres et lignes vides
 * ignorés). Claude le lit après `write_notes`, la console le montre pour chaque version gardée. PURE.
 */
export interface LignesChangees { readonly retirees: readonly string[]; readonly ajoutees: readonly string[] }

const lesLignes = (texte: string | null): string[] =>
  (texte ?? '').split('\n').map((l) => l.trim()).filter((l) => l !== '' && !l.startsWith('#'));

/** Les lignes de `avant` absentes d'`apres`, et l'inverse ; une ligne présente deux fois compte deux fois. */
export function lesLignesChangees(avant: string | null, apres: string | null): LignesChangees {
  const reste = new Map<string, number>();
  for (const l of lesLignes(apres)) reste.set(l, (reste.get(l) ?? 0) + 1);
  const retirees: string[] = [];
  for (const l of lesLignes(avant)) {
    const n = reste.get(l) ?? 0;
    if (n > 0) reste.set(l, n - 1); else retirees.push(l);
  }
  const ajoutees: string[] = [];
  for (const l of lesLignes(apres)) {
    const n = reste.get(l) ?? 0;
    if (n > 0) { ajoutees.push(l); reste.set(l, n - 1); }
  }
  return { retirees, ajoutees };
}
