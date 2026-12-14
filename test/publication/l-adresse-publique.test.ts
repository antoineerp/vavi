/**
 * INCIDENT 14/12 (La Beauté du Geste) : l'écran Référencement envoyait le plan du site de <id>.sites.vavi.dev à Search
 * Console, alors que le site est servi à lbg.sites.vavi.dev. L'adresse publique a une seule source : domaine à soi actif,
 * sinon nom lisible, sinon identifiant.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { adressePubliqueAvec } from '@/app/_partage/l-adresse-des-apps';

const ID = 'a0504007-6699-407a-a3a7-019b67eccad2';
const carte = (o: { soi?: string; nom?: string } = {}) => ({
  parHote: new Map(o.soi ? [[o.soi, ID]] : []), parProjet: new Map(o.soi ? [[ID, o.soi]] : []),
  parNom: new Map(o.nom ? [[o.nom, ID]] : []), nomParProjet: new Map(o.nom ? [[ID, o.nom]] : []),
});

describe('l’adresse publique du site en ligne', () => {
  let avant: string | undefined;
  beforeEach(() => { avant = process.env.VAVI_DOMAINE_DES_APPS; process.env.VAVI_DOMAINE_DES_APPS = 'sites.vavi.dev'; });
  afterEach(() => { if (avant === undefined) delete process.env.VAVI_DOMAINE_DES_APPS; else process.env.VAVI_DOMAINE_DES_APPS = avant; });

  it('le nom lisible plutôt que l’identifiant', () => {
    expect(adressePubliqueAvec(carte({ nom: 'lbg' }), ID)).toBe('https://lbg.sites.vavi.dev/');
  });
  it('le domaine à soi actif avant tout', () => {
    expect(adressePubliqueAvec(carte({ nom: 'lbg', soi: 'www.labeautedugeste.fr' }), ID)).toBe('https://www.labeautedugeste.fr/');
  });
  it('l’identifiant seulement sans nom ni domaine', () => {
    expect(adressePubliqueAvec(carte(), ID)).toBe(`https://${ID}.sites.vavi.dev/`);
  });
});
