/** 09/12 (Antoine : « j'ai cliqué sur "Relier la page" [Facebook, Instagram] mais il ne se passe rien ») : sans client posé,
 * « Relier » menait à `?client=meta#client-meta` avec `scroll={false}`, qui empêche Next d'aller à l'ancre ; le client à
 * coller s'ouvrait en bas de la carte, hors de la vue. RÈGLE : un lien de la console qui fait apparaître un bloc ailleurs
 * y emmène, et le bloc d'un « Relier » s'ouvre sous la ligne cliquée. Rougit sur le code d'avant. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const page = readFileSync('app/projets/[id]/connecteurs/page.tsx', 'utf8');

describe('« Relier » un compte sans client posé n’est jamais muet', () => {
  it('le lien va à l’ancre du client (aucun scroll={false})', () => {
    const liens = page.match(/<Link [^>]*href=\{`[^`]*#client-[^`]*`\}[^>]*>/g) ?? [];
    expect(liens.length).toBeGreaterThan(0);
    for (const l of liens) expect(l).not.toMatch(/scroll=\{false\}/);
  });
  it('le lien nomme la ligne cliquée, et le client s’ouvre sous elle', () => {
    expect(page).toMatch(/&pour=\$\{x\.id\}#client-/);
    expect(page).toMatch(/demandeSousSaLigne === x\.id && .*leClient\(x\.fournisseur\)/);
  });
});
