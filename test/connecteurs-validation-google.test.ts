/**
 * Ouvrir l'app à tous : faire valider le client Google par Google (Antoine, 28/11 : vavi guide pas à pas, Claude prépare
 * les textes ; aucun client fourni par vavi). Google ne valide que des domaines qui sont au propriétaire : l'URI de
 * redirection peut être déclarée sur le domaine de l'app, et son retour y arrive, renvoyé à la console.
 * Rouge sur le code d'avant : ni `domaine` dans le client, ni `laRedirection`, ni `renvoyes`, ni le pas à pas.
 */
import { describe, expect, it } from 'vitest';
import { adresseDAccord, duTexteDuClient, enTexteDuClient, laRedirection, lireLeClient, MODELES_OAUTH, RETOUR_DE_LA_LIAISON } from '@/lib/connecteurs/l-autorisation';
import { laDecision } from '@/lib/publication/les-adresses-des-apps';
import { LA_VALIDATION_GOOGLE, laValidationGoogle, uneEtape, unReglage } from '@/lib/consignes/la-console';

const P = '0f1e2d3c-4b5a-4968-8778-695a4b3c2d1e';
const CLIENT = { id: '123-abc.apps.googleusercontent.com', secret: 'GOCSPX-abc123' };

describe('l’URI de redirection sur le domaine de l’app', () => {
  it('sans domaine : celle de la plateforme ; avec : celle du domaine, aussi dans la page d’accord', () => {
    expect(laRedirection(CLIENT, 'https://www.vavi.dev/')).toBe(`https://www.vavi.dev${RETOUR_DE_LA_LIAISON}`);
    const c = lireLeClient({ ...CLIENT, domaine: ' Mon-Hotel.FR ' });
    expect(c.ok && c.valeur.domaine).toBe('mon-hotel.fr');
    if (!c.ok) return;
    expect(laRedirection(c.valeur, 'https://www.vavi.dev')).toBe(`https://mon-hotel.fr${RETOUR_DE_LA_LIAISON}`);
    const u = new URL(adresseDAccord(MODELES_OAUTH[0]!, c.valeur, laRedirection(c.valeur, 'https://www.vavi.dev'), 'etat', 'v'.repeat(43)));
    expect(u.searchParams.get('redirect_uri')).toBe(`https://mon-hotel.fr${RETOUR_DE_LA_LIAISON}`);
    expect(duTexteDuClient(enTexteDuClient(c.valeur))).toEqual(c.valeur);
  });
  it('un domaine mal formé est refusé, nommé ; un client d’avant (sans domaine) se relit tel quel', () => {
    for (const d of ['https://mon-hotel.fr', 'mon-hotel.fr/chemin', 'localhost', 'a b.fr']) expect(lireLeClient({ ...CLIENT, domaine: d }).ok).toBe(false);
    expect(duTexteDuClient(JSON.stringify(CLIENT))).toEqual(CLIENT);
  });
  it('le retour arrivé sur le domaine de l’app est renvoyé à la console, sa requête gardée ; rien d’autre de la console n’y passe', () => {
    const o = { console: 'https://www.vavi.dev', domaine: 'sites.vavi.dev', renvoyes: [RETOUR_DE_LA_LIAISON],
      domaines: { parHote: new Map([['mon-hotel.fr', P]]), parProjet: new Map([[P, 'mon-hotel.fr']]), parNom: new Map(), nomParProjet: new Map() } };
    expect(laDecision('mon-hotel.fr', RETOUR_DE_LA_LIAISON, '?code=c&state=s', o)).toEqual({ faire: 'rediriger', adresse: `https://www.vavi.dev${RETOUR_DE_LA_LIAISON}?code=c&state=s` });
    expect(laDecision(`${P}.sites.vavi.dev`, RETOUR_DE_LA_LIAISON, '?code=c', o)).toEqual({ faire: 'rediriger', adresse: `https://www.vavi.dev${RETOUR_DE_LA_LIAISON}?code=c` });
    expect(laDecision('mon-hotel.fr', '/api/connecteurs/confirmer', '', o)).toEqual({ faire: 'reecrire', chemin: `/s/${P}/api/connecteurs/confirmer` });
    expect(laDecision('www.vavi.dev', RETOUR_DE_LA_LIAISON, '?code=c', o)).toEqual({ faire: 'passer' });
  });
});

describe('le pas à pas de la validation par Google', () => {
  it('chaque étape en français et en anglais ; les liens mènent chez Google (ou à l’évaluation CASA), en https', () => {
    expect(LA_VALIDATION_GOOGLE.length).toBeGreaterThanOrEqual(7);
    for (const e of LA_VALIDATION_GOOGLE) {
      expect(e.fr.length).toBeGreaterThan(20); expect(e.en.length).toBeGreaterThan(20);
      if (e.lien) expect(new URL(e.lien).protocol).toBe('https:');
    }
    const liens = LA_VALIDATION_GOOGLE.map((e) => e.lien).filter(Boolean).join(' ');
    for (const l of ['auth/branding', 'auth/scopes', 'auth/audience', 'auth/verification', 'search-console']) expect(liens).toContain(l);
  });
  it('dit la limite, le domaine, et ce que Claude prépare ; vavi ne fournit aucun client', () => {
    const t = laValidationGoogle(null, RETOUR_DE_LA_LIAISON).join('\n');
    expect(t).toMatch(/100 people/);
    expect(t).toMatch(/security assessment/);
    expect(t).toContain(`https://your-domain${RETOUR_DE_LA_LIAISON}`);
    expect(t).toMatch(/Limited Use requirements/);
    expect(t).toMatch(/demo video script/);
    expect(t).toMatch(/vavi provides no Google client/);
    expect(uneEtape('https://{domaine}{retour}', 'mon-hotel.fr', '/r')).toBe('https://mon-hotel.fr/r');
    expect(unReglage('client_google', 'x').join(' ')).toContain('google_verification');
  });
});
