/** 04/12 (Antoine : « je me suis trompé dans une clé pour un projet… je ne peux rien faire ») : l'écran Clés secrètes ne
 * montrait que les noms, sans geste pour remplacer ni supprimer une clé. Chaque clé a maintenant « Remplacer » (son nom
 * reposé, la valeur d'avant jamais relue) et « Supprimer » (gardé comme la pose). Rougit sur le code d'avant. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const page = readFileSync('app/projets/[id]/secrets/page.tsx', 'utf8');
const gestes = readFileSync('app/projets/[id]/gestes.ts', 'utf8');

describe('une clé secrète se remplace et se supprime', () => {
  it('chaque clé listée a un formulaire Remplacer qui repose SON nom, sans montrer la valeur', () => {
    expect(page).toMatch(/<input type="hidden" name="nom" value=\{n\} \/>/);
    expect(page).not.toMatch(/defaultValue|ouvrirUnSecret/);
  });
  it('chaque clé listée a un bouton Supprimer', () => {
    expect(page).toMatch(/retirerUnSecret\.bind\(null, id, n\)/);
    expect(gestes).toMatch(/export async function retirerUnSecret\(/);
  });
  it('supprimer garde les mêmes noms interdits que poser (connecteurs, clients, calendriers, appels entrants)', () => {
    const corps = gestes.slice(gestes.indexOf('export async function retirerUnSecret('), gestes.indexOf('export async function retirerUnSecret(') + 600);
    expect(corps).toMatch(/refusDuNomDeSecret\(nom\)/);
    const poser = gestes.slice(gestes.indexOf('export async function poserUnSecret('), gestes.indexOf('export async function retirerUnSecret('));
    expect(poser).toMatch(/refusDuNomDeSecret\(nom\)/);
  });
});
