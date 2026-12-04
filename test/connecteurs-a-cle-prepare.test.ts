/**
 * Incident 03/12 : Claude disait d'ajouter « un connecteur n'importe quelle API » ; Antoine ne le trouvait pas dans
 * l'écran (replié tout en bas). Claude donne désormais un lien qui ouvre le formulaire rempli, sauf la clé.
 */
import { describe, expect, it } from 'vitest';
import { leConnecteurPrepare, lienDUnConnecteurACle } from '@/lib/connecteurs/l-acces';
import { MODES_D_EMPLOI } from '@/lib/mcp/les-gestes';

describe('le connecteur à clé préparé par Claude', () => {
  it('le lien rouvre le formulaire avec les mêmes valeurs, jamais une clé', () => {
    const lien = lienDUnConnecteurACle('https://www.vavi.dev', 'b81689d8-7464-4876-957a-00a635ced5b9', { nom: 'apify', libelle: 'Apify', adresse: 'https://web-search.apify.actor/', forme: 'bearer' });
    const u = new URL(lien);
    expect(u.pathname).toBe('/projets/b81689d8-7464-4876-957a-00a635ced5b9/connecteurs');
    expect(u.hash).toBe('#autre');
    expect(lien).not.toMatch(/cle=|token|secret/i);
    expect(leConnecteurPrepare(Object.fromEntries(u.searchParams))).toEqual({ nom: 'apify', libelle: 'Apify', adresse: 'https://web-search.apify.actor/', forme: 'bearer', entete: '' });
  });
  it('ce qui est mal formé reste vide, sans refus', () => {
    expect(leConnecteurPrepare({ cle_nom: 'Mon API!', cle_adresse: 'http://x', cle_forme: 'magie', cle_entete: 'a b' }))
      .toEqual({ nom: '', libelle: '', adresse: '', forme: 'bearer', entete: '' });
  });
  it('Claude a un mode d’emploi pour le brancher', () => {
    expect(MODES_D_EMPLOI.key_connector).toMatch(/except the key/);
  });
});
