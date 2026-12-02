/** 02/12 (Antoine : « je vois des noms en dur, aaaa@aaa.com, en ouvrant Connecteurs et Clés secrètes ») : le gestionnaire de
 * mots de passe du navigateur remplissait le champ avant chaque champ « password » avec l'identifiant enregistré. Les
 * écrans qui saisissent une clé d'app refusent le remplissage. Rougit sur le code d'avant (aucun autoComplete). */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

describe('les écrans de clés ne se remplissent pas seuls', () => {
  for (const f of ['app/projets/[id]/secrets/page.tsx', 'app/projets/[id]/connecteurs/page.tsx']) {
    it(f, () => {
      const champs = readFileSync(f, 'utf8').match(/<input [^>]*\/>/g) ?? [];
      expect(champs.length).toBeGreaterThan(0);
      for (const c of champs) {
        if (/type="(hidden|submit|checkbox|radio)"/.test(c)) continue;
        expect(c).toMatch(/type="password"/.test(c) ? /autoComplete="new-password"/ : /autoComplete="off"/);
      }
    });
  }
});
