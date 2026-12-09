/**
 * L'espace du client (Antoine, 30/11 : « le client du freelance ne doit pas avoir accès à toute la console […] il ne
 * devrait même pas savoir que le site a été développé avec Claude ») : le lien et la session ne valent que signés, pour
 * leur projet, avant leur fin, et ne s'échangent pas ; l'hôte d'un site dit son projet ; les mots d'un écran y perdent
 * vavi et Claude ; les droits d'un invité se lisent sans rien d'inconnu.
 */
import { describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import { desEcransDerriereUnCompte, ECRANS_DE_L_ESPACE, lEcranDeLEspace, laCleDeLEspace, leJeton, leJetonLu, leProjetDeLHote, sansLaPlateforme } from '@/lib/projets/l-espace-du-client';
import { DROITS_D_UN_INVITE, lesDroitsLus } from '@/lib/projets/les-invites';
import { lExpediteurNomme } from '@/lib/formulaires/sur-supabase';

const P = '11111111-2222-4333-8444-555555555555';
const cle = randomBytes(32);

describe('les jetons de l’espace', () => {
  const j = leJeton(cle, 'lien', { projet: P, courriel: 'claire@b.fr', expire: 1000 });
  it('se lisent signés, avant leur fin', () => {
    expect(leJetonLu(cle, 'lien', j, 999)).toEqual({ projet: P, courriel: 'claire@b.fr' });
  });
  it('expirés, d’une autre sorte, d’une autre clé, altérés : rien', () => {
    expect(leJetonLu(cle, 'lien', j, 1001)).toBeNull();
    expect(leJetonLu(cle, 'session', j, 999)).toBeNull(); // un lien n'est pas une session
    expect(leJetonLu(randomBytes(32), 'lien', j, 999)).toBeNull();
    const [corps, sig] = j.split('.');
    const autre = Buffer.from(JSON.stringify({ p: P, c: 'pirate@x.fr', e: 1000 })).toString('base64url');
    expect(leJetonLu(cle, 'lien', `${autre}.${sig}`, 999)).toBeNull();
    expect(leJetonLu(cle, 'lien', `${corps}.${sig}x`, 999)).toBeNull();
    for (const x of [undefined, '', 'a.b.c', 42]) expect(leJetonLu(cle, 'lien', x, 999)).toBeNull();
  });
  it('la clé dérive de celle des jetons, ou manque', () => {
    expect(laCleDeLEspace({})).toBeNull();
    expect(laCleDeLEspace({ VAVI_CLE_DES_JETONS: cle.toString('base64') })?.length).toBe(32);
  });
});

describe('l’hôte d’un site', () => {
  const domaines = { parHote: new Map([['www.boulangerie.fr', P]]), parProjet: new Map([[P, 'www.boulangerie.fr']]), parNom: new Map([['boulangerie', P]]), nomParProjet: new Map([[P, 'boulangerie']]) };
  it('dit son projet : son domaine à soi, son nom, son identifiant, son aperçu', () => {
    for (const h of ['www.boulangerie.fr', 'boulangerie.sites.vavi.dev', `${P}.sites.vavi.dev`, `apercu-${P}.sites.vavi.dev:443`]) expect(leProjetDeLHote(h, 'sites.vavi.dev', domaines)).toBe(P);
  });
  it('la console et un inconnu : rien', () => {
    for (const h of ['www.vavi.dev', 'inconnu.sites.vavi.dev', null]) expect(leProjetDeLHote(h, 'sites.vavi.dev', domaines)).toBeNull();
  });
});

describe('les mots dans l’espace', () => {
  it('ni vavi ni Claude, sauf Claude parmi les assistants qui lisent le site', () => {
    const m = sansLaPlateforme({ a: 'Demandez à Claude d’en ajouter.', b: ['vavi n’a pas répondu', 'Ce que Vavi fait'], c: 'que lisent ChatGPT, Claude ou Perplexity', n: 3 }, 'Atelier Lune', 'fr');
    expect(m).toEqual({ a: 'Demandez à Atelier Lune d’en ajouter.', b: ['le service n’a pas répondu', 'Ce que Le service fait'], c: 'que lisent ChatGPT, Claude ou Perplexity', n: 3 });
    expect(JSON.stringify(m)).not.toMatch(/vavi/i);
  });
});

describe('les droits d’un invité', () => {
  it('se lisent dans l’ordre, sans doublon ni inconnu', () => {
    expect(lesDroitsLus(['publier', 'contenu', 'contenu', 'tout'])).toEqual(['contenu', 'publier']);
    expect(lesDroitsLus('visites')).toEqual(['visites']);
    expect(lesDroitsLus(null)).toEqual([]);
  });
  // Antoine, 07/12 : gérer les agents, valider leur travail, changer ses clés — chacun un droit coché par invité.
  it('agents, travail à valider et clés sont des droits ; chaque écran de l’espace en demande un', () => {
    expect(lesDroitsLus(['cles', 'agents', 'a_valider'])).toEqual(['agents', 'a_valider', 'cles']);
    for (const e of Object.values(ECRANS_DE_L_ESPACE)) expect(DROITS_D_UN_INVITE).toContain(e.droit);
    expect(lEcranDeLEspace('a-valider')).toBe('valider');
    expect(lEcranDeLEspace('secrets')).toBe('cles');
    expect(lEcranDeLEspace('versions')).toBeNull();
    expect(lesDroitsLus(['utilisateurs', 'messages', 'commandes', 'donnees'])).toEqual(['messages', 'donnees', 'commandes', 'utilisateurs']);
  });
  // Antoine, 09/12 : le client relie lui-même SON compte Stripe, à son adresse.
  it('« paiements » est un droit ; il ouvre l’écran des paiements de l’espace', () => {
    expect(lesDroitsLus(['paiements', 'commandes'])).toEqual(['commandes', 'paiements']);
    expect(lEcranDeLEspace('paiements')).toBe('paiements');
    expect(ECRANS_DE_L_ESPACE.paiements.droit).toBe('paiements');
  });
});

describe('le courriel au nom du site', () => {
  it('garde l’adresse de la plateforme, change le nom, sans casser l’en-tête', () => {
    expect(lExpediteurNomme('vavi <support@vavi.dev>', 'Atelier "Lune"\r\nBcc: x')).toBe('"Atelier LuneBcc: x" <support@vavi.dev>');
    expect(lExpediteurNomme('support@vavi.dev', 'La boulangerie')).toBe('"La boulangerie" <support@vavi.dev>');
  });
});

describe('les écrans de l’app derrière un compte', () => {
  it('une page dont l’accès n’est pas PUBLIC', () => {
    const pub = "import { PUBLIC } from '@/lib/acces';\nexport const acces = PUBLIC;";
    expect(desEcransDerriereUnCompte(new Map([['src/pages/index.tsx', pub], ['src/pages/contact.tsx', pub], ['src/Chrome.tsx', '']]))).toBe(false);
    expect(desEcransDerriereUnCompte(new Map([['src/pages/index.tsx', pub], ['src/pages/gestion.tsx', "export const acces = reserveA('proprietaire');"]]))).toBe(true);
    expect(desEcransDerriereUnCompte(new Map([['src/pages/compte.tsx', 'export const acces = COMPTE;']]))).toBe(true);
  });
});
