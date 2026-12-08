/**
 * 08/12 (Antoine) : un client ouvrait le lien de l'aperçu de son app et restait sur la porte, sans identifiants : son
 * compte d'app n'a pas de mot de passe, il entre par sa console. La porte de l'aperçu lui donne ce chemin ; l'app en
 * ligne ne nomme jamais la plateforme à ses visiteurs.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { entreeDuProprietaire } from '@/squelette/gabarit/src/lib/l-entree-du-proprietaire';

const ID = '82d5e717-e0a1-46fc-a94f-09433ea2bd64';

describe("l'entrée du propriétaire sur la porte", () => {
  it("dans l'aperçu, mène à /projets/<id>/entrer de la console", () => {
    expect(entreeDuProprietaire({ apercu: true, console: 'https://www.vavi.dev', projet: ID }))
      .toBe(`https://www.vavi.dev/projets/${ID}/entrer`);
  });
  it("en ligne, rien : la plateforme n'est pas nommée aux visiteurs", () => {
    expect(entreeDuProprietaire({ apercu: false, console: 'https://www.vavi.dev', projet: ID })).toBeNull();
  });
  it('sans console ou sans projet lisible, rien', () => {
    expect(entreeDuProprietaire({ apercu: true, console: undefined, projet: ID })).toBeNull();
    expect(entreeDuProprietaire({ apercu: true, console: 'https://www.vavi.dev', projet: '../x' })).toBeNull();
    expect(entreeDuProprietaire({ apercu: true, console: 'pas une adresse', projet: ID })).toBeNull();
  });
  it('la porte la montre', () => {
    const porte = readFileSync(join(__dirname, '../../squelette/gabarit/src/briques/Porte.tsx'), 'utf8');
    expect(porte).toContain('entreeDuProprietaire(');
    expect(porte).toContain('data-cadre="entree-du-proprietaire"');
  });
});
