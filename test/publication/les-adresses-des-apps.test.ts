/**
 * Vague 0, faille critique 2 de l'audit du 24/11 : les apps étaient servies à l'origine de la console (leur code lisait
 * la session de la console). Avec un domaine des apps, chaque app a son hôte ; la console n'y passe jamais.
 */
import { describe, expect, it } from 'vitest';
import { CORS_DES_APPS, estUneRouteDesApps, laDecision, lAdresseDeLApp, lAppDeLHote, leDomaineDesApps, lesHotesDuSite } from '@/lib/publication/les-adresses-des-apps';
import { leRetour } from '@/lib/vente/la-vente';
import { poserLEnvironnement } from '@/lib/publication/servir';

const P = '0f1e2d3c-4b5a-4968-8778-695a4b3c2d1e';
const o = { console: 'https://console.vavi.test', domaine: 'apps.vavi.test' };

describe('les adresses des apps', () => {
  it('chaque app a son hôte : le site, et l’aperçu à part', () => {
    expect(lAdresseDeLApp(P, 'en_ligne', o)).toBe(`https://${P}.apps.vavi.test/`);
    expect(lAdresseDeLApp(P, 'apercu', o)).toBe(`https://apercu-${P}.apps.vavi.test/`);
    expect(lAppDeLHote(`apercu-${P}.apps.vavi.test`, o.domaine)).toEqual({ projet: P, lequel: 'apercu' });
    expect(lAppDeLHote(`${P}.apps.vavi.test:443`, o.domaine)).toEqual({ projet: P, lequel: 'en_ligne' });
    expect(lAppDeLHote('console.vavi.test', o.domaine)).toBeNull();
    expect(lAppDeLHote(`${P}.apps.vavi.test.pirate.test`, o.domaine)).toBeNull();
  });
  it('sans domaine des apps : sous /p/ et /s/ de la console, comme avant', () => {
    expect(lAdresseDeLApp(P, 'apercu', { console: o.console, domaine: null })).toBe(`https://console.vavi.test/p/${P}/`);
    expect(laDecision('console.vavi.test', `/p/${P}/`, '', { console: o.console, domaine: null })).toEqual({ faire: 'passer' });
    expect(leDomaineDesApps({ VAVI_DOMAINE_DES_APPS: ' Apps.Vavi.Test. ' })).toBe('apps.vavi.test');
    expect(leDomaineDesApps({ VAVI_DOMAINE_DES_APPS: 'pas un domaine' })).toBeNull();
  });
  it('sur l’hôte d’une app : ses pages, et seulement les routes /api/ des apps ; jamais la console', () => {
    const h = `apercu-${P}.apps.vavi.test`;
    expect(laDecision(h, '/', '', o)).toEqual({ faire: 'reecrire', chemin: `/p/${P}/` });
    expect(laDecision(h, '/contact', '', o)).toEqual({ faire: 'reecrire', chemin: `/p/${P}/contact` });
    expect(laDecision(h, `/api/forms/submit`, '', o)).toEqual({ faire: 'passer' });
    expect(laDecision(h, `/api/pay/${P}/checkout`, '', o)).toEqual({ faire: 'passer' });
    for (const console of ['/api/mcp', '/api/oauth/jeton', '/api/export/x', '/admin', '/projets', '/connexion']) {
      expect(laDecision(h, console, '', o)).toMatchObject({ faire: 'reecrire' });
    }
    expect(laDecision(`${P}.apps.vavi.test`, '/admin', '', o)).toEqual({ faire: 'reecrire', chemin: `/s/${P}/admin` });
    expect(laDecision('inconnu.apps.vavi.test', '/', '', o)).toEqual({ faire: 'refuser' });
  });
  it('la console renvoie /p/ et /s/ vers l’hôte de l’app, chemin et requête gardés', () => {
    expect(laDecision('console.vavi.test', `/p/${P}/contact`, '?brouillon=abc', o)).toEqual({ faire: 'rediriger', adresse: `https://apercu-${P}.apps.vavi.test/contact?brouillon=abc` });
    expect(laDecision('console.vavi.test', `/s/${P}`, '', o)).toEqual({ faire: 'rediriger', adresse: `https://${P}.apps.vavi.test/` });
    expect(laDecision('console.vavi.test', '/projets', '', o)).toEqual({ faire: 'passer' });
  });
  it('le retour d’un paiement : une page de l’app à son hôte, sinon l’accueil du site', () => {
    expect(leRetour(`https://${P}.apps.vavi.test/panier`, o.console, P, true, o.domaine)).toBe(`https://${P}.apps.vavi.test/panier?payment=success`);
    expect(leRetour(`https://apercu-${P}.apps.vavi.test/`, o.console, P, false, o.domaine)).toBe(`https://apercu-${P}.apps.vavi.test/`);
    expect(leRetour(`https://autre.apps.vavi.test/`, o.console, P, false, o.domaine)).toBe(`https://${P}.apps.vavi.test/`);
    expect(leRetour('https://pirate.test/', o.console, P, false, o.domaine)).toBe(`https://${P}.apps.vavi.test/`);
  });
  it('l’app reçoit l’origine de la console, seule à pouvoir demander l’édition', () => {
    const html = poserLEnvironnement('<html><head></head></html>', { supabaseUrl: 'https://x', cleAnonyme: 'k', schema: 's', base: '/', projet: P, console: o.console });
    expect(html).toContain('window.__VAVI_CONSOLE__="https://console.vavi.test"');
  });
});

describe('INCIDENT 25/11 — les routes que l’app appelle', () => {
  it('comptent l’IA, la lecture de fichiers et les connecteurs (servis aussi à l’hôte de l’app), jamais la console', () => {
    for (const c of ['/api/ai/x/complete', '/api/file/x/parse', '/api/external/x/call', '/api/comptes/x/entrer']) expect(estUneRouteDesApps(c)).toBe(true);
    for (const c of ['/api/mcp', '/api/oauth/jeton', '/api/abonnements/x', '/projets/x']) expect(estUneRouteDesApps(c)).toBe(false);
  });
  it('répondent à toute origine, sans cookie', () => {
    expect(CORS_DES_APPS['access-control-allow-origin']).toBe('*');
    expect(Object.keys(CORS_DES_APPS)).not.toContain('access-control-allow-credentials');
  });
});

// Antoine, 30/11 : l'administration d'un site est à SON adresse suivie de /manage ; son client n'y voit ni vavi ni la console.
describe('l’espace du client, à l’hôte du site', () => {
  const site = `${P}.apps.vavi.test`;
  const domaines = { parHote: new Map([['www.boulangerie.test', P]]), parProjet: new Map([[P, 'www.boulangerie.test']]), parNom: new Map(), nomParProjet: new Map() };
  it('/manage et ses pages vont à l’espace ; ses écrans, à ceux de la console pour CE projet', () => {
    expect(laDecision(site, '/manage', '', o)).toEqual({ faire: 'reecrire', chemin: `/espace/${P}` });
    expect(laDecision(`apercu-${site}`, '/manage/', '', o)).toEqual({ faire: 'reecrire', chemin: `/espace/${P}` });
    expect(laDecision(site, '/manage/entrer', '?j=x', o)).toEqual({ faire: 'reecrire', chemin: `/espace/${P}/entrer` });
    expect(laDecision(site, '/manage/contenu', '', o)).toEqual({ faire: 'reecrire', chemin: `/projets/${P}/gerer` });
    expect(laDecision(site, '/manage/visites', '', o)).toEqual({ faire: 'reecrire', chemin: `/projets/${P}/visites` });
    expect(laDecision('www.boulangerie.test', '/manage/referencement', '', { ...o, domaines })).toEqual({ faire: 'reecrire', chemin: `/projets/${P}/referencement` });
  });
  // Antoine, 07/12 : le client gère lui-même les agents, valide leur travail, remplace ses clés — les MÊMES écrans.
  it('agents, travail à valider, clés et connecteurs : les écrans de la console, un seul par fonction', () => {
    expect(laDecision(site, '/manage/agents', '', o)).toEqual({ faire: 'reecrire', chemin: `/projets/${P}/agents` });
    expect(laDecision(site, '/manage/valider', '', o)).toEqual({ faire: 'reecrire', chemin: `/projets/${P}/a-valider` });
    expect(laDecision(site, '/manage/cles', '', o)).toEqual({ faire: 'reecrire', chemin: `/projets/${P}/secrets` });
    expect(laDecision(site, '/manage/connecteurs', '', o)).toEqual({ faire: 'reecrire', chemin: `/projets/${P}/connecteurs` });
    expect(laDecision(site, `/projets/${P}/a-valider`, '?fait=envoye', o)).toEqual({ faire: 'rediriger', adresse: '/manage/valider?fait=envoye' });
    expect(laDecision(site, `/projets/${P}/secrets`, '?fait=secret_remplace', o)).toEqual({ faire: 'rediriger', adresse: '/manage/cles?fait=secret_remplace' });
  });
  // Antoine, 07/12 : messages, données, commandes, comptes de l'app — et leur export CSV, à l'adresse de l'espace.
  it('messages, données, planning, commandes, utilisateurs ; l’export garde son adresse dans l’espace', () => {
    for (const [ici, ecran] of [['messages', 'messages'], ['donnees', 'donnees'], ['planning', 'planning'], ['commandes', 'commandes'], ['utilisateurs', 'utilisateurs']]) {
      expect(laDecision(site, `/manage/${ici}`, '', o)).toEqual({ faire: 'reecrire', chemin: `/projets/${P}/${ecran}` });
    }
    expect(laDecision(site, '/manage/donnees/csv', '?table=produits', o)).toEqual({ faire: 'reecrire', chemin: `/projets/${P}/donnees/csv` });
    expect(laDecision(site, `/projets/${P}/messages/csv`, '?vue=spam', o)).toEqual({ faire: 'rediriger', adresse: '/manage/messages/csv?vue=spam' });
    for (const c of ['/manage/csv', '/manage/entrer/csv', '/manage/secrets/csv']) expect(laDecision(site, c, '', o)).toEqual({ faire: 'reecrire', chemin: `/s/${P}${c}` });
  });
  // Antoine, 09/12 : le client relie SON compte Stripe depuis son espace ; Stripe le ramène à l'adresse de son site.
  it('paiements : l’écran et l’ouverture de l’inscription Stripe gardent leur adresse dans l’espace', () => {
    expect(laDecision(site, '/manage/paiements', '?stripe=retour', o)).toEqual({ faire: 'reecrire', chemin: `/projets/${P}/paiements` });
    expect(laDecision(site, '/manage/paiements/stripe', '', o)).toEqual({ faire: 'reecrire', chemin: `/projets/${P}/paiements/stripe` });
    expect(laDecision(site, `/projets/${P}/paiements/stripe`, '', o)).toEqual({ faire: 'rediriger', adresse: '/manage/paiements/stripe' });
    expect(laDecision(site, `/projets/${P}/paiements`, '?erreur=panne', o)).toEqual({ faire: 'rediriger', adresse: '/manage/paiements?erreur=panne' });
    expect(laDecision(site, '/manage/commandes/stripe', '', o)).toEqual({ faire: 'reecrire', chemin: `/projets/${P}/commandes/stripe` });
  });
  it('rien d’autre de la console : un écran non ouvert, un autre projet, restent à l’app', () => {
    for (const c of ['/manage/versions', '/manage/secrets', '/manage/a-valider', '/managex', '/projets/autre/gerer', `/projets/${P}`, `/projets/${P}/versions`]) {
      expect(laDecision(site, c, '', o)).toEqual({ faire: 'reecrire', chemin: `/s/${P}${c}` });
    }
  });
  it('l’écran où revient un geste renvoie à son adresse dans l’espace, requête gardée', () => {
    expect(laDecision(site, `/projets/${P}/gerer`, '?fait=photo', o)).toEqual({ faire: 'rediriger', adresse: '/manage/contenu?fait=photo' });
    expect(laDecision(site, `/espace/${P}`, '?fait=lien', o)).toEqual({ faire: 'rediriger', adresse: '/manage?fait=lien' });
    expect(laDecision(site, `/espace/autre`, '', o)).toEqual({ faire: 'reecrire', chemin: `/s/${P}/espace/autre` });
  });
  it('à la console, /manage n’est rien de l’espace', () => {
    expect(laDecision('console.vavi.test', '/manage', '', o)).toEqual({ faire: 'passer' });
  });
  it('les hôtes d’un site : ceux d’où son espace édite l’aperçu', () => {
    expect(lesHotesDuSite(P, o.domaine, domaines)).toEqual([`apercu-${site}`, site, 'www.boulangerie.test']);
  });
});

