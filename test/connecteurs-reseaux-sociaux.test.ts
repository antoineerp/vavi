/**
 * Facebook, Instagram, LinkedIn (Antoine, 29/11 : des agents qui publient promotions et nouvelles), DÉCLARÉS comme Google :
 *  - Meta : PKCE, le jeton court échangé aussitôt contre celui de 60 jours (`fb_exchange_token`), le compte nommé par /me ;
 *  - LinkedIn : sans PKCE (activé seulement à la demande chez LinkedIn), portées séparées par des virgules, l'identité de
 *    l'`id_token`, les en-têtes de version sur chaque appel ;
 *  - sans jeton de renouvellement, l'accès expiré se dit « à reconnecter », jamais une panne muette.
 * Chaque échange sort par la porte, simulée au transport et au DNS seuls.
 */
import { describe, expect, it } from 'vitest';
import { adresseDAccord, echangerLeCode, lireLAutorisation, MODELES_OAUTH, renouvelerLAutorisation, type AutorisationOAuth } from '@/lib/connecteurs/l-autorisation';
import { fetchSortant, type OptionsSortie } from '@/lib/connecteurs/la-sortie';
import { appelerUnConnecteur, lireUnConnecteur, type Connecteur } from '@/lib/connecteurs/les-connecteurs';

const modele = (id: string) => MODELES_OAUTH.find((m) => m.id === id)!;
const CLIENT = { id: '1234567890123456', secret: 'secret-de-l-app' };
const PUBLIC = async () => ['157.240.0.1'];
const idToken = (email: string) => `x.${Buffer.from(JSON.stringify({ email })).toString('base64url')}.y`;

function sortie(repondre: (url: string, o: OptionsSortie) => Response) {
  const vus: { url: string; o: OptionsSortie }[] = [];
  const sortir = (url: string, o: OptionsSortie) => {
    vus.push({ url, o });
    return fetchSortant(url, { ...o, resolveur: PUBLIC, transport: (async () => repondre(url, o)) as unknown as typeof fetch });
  };
  return { vus, sortir };
}
const corps = (o: OptionsSortie) => Object.fromEntries(new URLSearchParams(o.corps as string));

describe('relier Facebook, Instagram, LinkedIn', () => {
  it('Meta : la page d’accord de Facebook, PKCE, les portées de la page', () => {
    const u = new URL(adresseDAccord(modele('facebook'), CLIENT, 'https://www.vavi.dev/api/connecteurs/retour', 'ETAT', 'verif'));
    expect(u.origin + u.pathname).toBe('https://www.facebook.com/dialog/oauth');
    expect(u.searchParams.get('scope')).toBe('pages_show_list pages_read_engagement pages_manage_posts');
    expect(u.searchParams.get('code_challenge_method')).toBe('S256');
    expect(u.searchParams.get('access_type')).toBeNull();
  });

  it('Meta : le code s’échange, puis le jeton court contre celui de 60 jours ; le compte est nommé', async () => {
    const s = sortie((url, o) => {
      if (url.startsWith('https://graph.facebook.com/me')) return Response.json({ name: 'Boulangerie Martin', id: '42' });
      return corps(o).grant_type === 'fb_exchange_token'
        ? Response.json({ access_token: 'long', token_type: 'bearer', expires_in: 5_184_000 })
        : Response.json({ access_token: 'court', token_type: 'bearer', expires_in: 3600 });
    });
    const r = await echangerLeCode({ modele: modele('instagram'), client: CLIENT, code: 'C', redirection: 'https://www.vavi.dev/api/connecteurs/retour', verificateur: 'verif', sortir: s.sortir, maintenant: 1000 });
    expect(r).toEqual({ ok: true, valeur: { fournisseur: 'meta', portees: modele('instagram').portees, renouvellement: null, jeton: 'long', expire: 1000 + 5_184_000_000, compte: 'Boulangerie Martin' } });
    expect(corps(s.vus[0]!.o)).toMatchObject({ grant_type: 'authorization_code', code_verifier: 'verif', client_secret: CLIENT.secret });
    expect(corps(s.vus[1]!.o)).toMatchObject({ grant_type: 'fb_exchange_token', fb_exchange_token: 'court', client_id: CLIENT.id });
    expect(s.vus.map((v) => v.o.hotesAutorises)).toEqual([['graph.facebook.com'], ['graph.facebook.com'], ['graph.facebook.com']]);
    expect(s.vus[2]!.o.entetes?.authorization).toBe('Bearer long');
  });

  it('LinkedIn : sans PKCE ; les portées séparées par des virgules ; le compte de l’id_token', async () => {
    const u = new URL(adresseDAccord(modele('linkedin'), CLIENT, 'https://www.vavi.dev/api/connecteurs/retour', 'ETAT', 'verif'));
    expect(u.origin + u.pathname).toBe('https://www.linkedin.com/oauth/v2/authorization');
    expect(u.searchParams.get('scope')).toBe('openid email w_member_social');
    expect(u.searchParams.has('code_challenge')).toBe(false);
    const s = sortie(() => Response.json({ access_token: 'li', expires_in: 5_183_999, scope: 'email,openid,w_member_social', id_token: idToken('martin@exemple.fr') }));
    const r = await echangerLeCode({ modele: modele('linkedin'), client: CLIENT, code: 'C', redirection: 'r', verificateur: 'verif', sortir: s.sortir, maintenant: 0 });
    expect(r).toMatchObject({ ok: true, valeur: { fournisseur: 'linkedin', renouvellement: null, jeton: 'li', compte: 'martin@exemple.fr' } });
    expect(corps(s.vus[0]!.o)).not.toHaveProperty('code_verifier');
    expect(s.vus[0]!.o.hotesAutorises).toEqual(['www.linkedin.com']);
  });

  it('sans jeton de renouvellement : l’accord se relit ; expiré, il se dit à reconnecter', async () => {
    const a: AutorisationOAuth = { fournisseur: 'meta', portees: ['pages_manage_posts'], renouvellement: null, jeton: 'long', expire: 0, compte: null };
    expect(lireLAutorisation(a)).toEqual({ ok: true, valeur: a });
    expect(lireLAutorisation({ ...a, fournisseur: 'google' })).toMatchObject({ ok: false });
    const s = sortie(() => { throw new Error('rien ne doit sortir'); });
    expect(await renouvelerLAutorisation(a, CLIENT, s.sortir)).toMatchObject({ ok: false, perdue: true });
    expect(s.vus).toEqual([]);
  });

  it('un appel à LinkedIn porte la version de l’API ; un accès Meta expiré ne sort pas', async () => {
    const li = lireUnConnecteur({ nom: 'linkedin', libelle: 'LinkedIn', baseUrl: 'https://api.linkedin.com', cle: '',
      oauth: { fournisseur: 'linkedin', portees: ['w_member_social'], renouvellement: null, jeton: 'li', expire: 9e15, compte: null } });
    if (!li.ok) throw new Error(li.raison);
    const s = sortie(() => Response.json({ sub: 'abc' }));
    const deps = (c: Connecteur) => ({ lire: async () => ({ ok: true as const, valeur: c }), noms: async () => ({ ok: true as const, valeur: [c.nom] }), sortir: s.sortir,
      renouveler: async (x: Connecteur) => renouvelerLAutorisation(x.oauth!, CLIENT, s.sortir).then((r) => (r.ok ? { ok: true as const, valeur: { ...x, oauth: r.valeur } } : r)) });
    const r = await appelerUnConnecteur('linkedin', { chemin: '/v2/userinfo' }, deps(li.valeur));
    expect(r).toMatchObject({ ok: true, repondu: true });
    expect(s.vus[0]!.o.entetes).toMatchObject({ 'LinkedIn-Version': '202609', 'X-Restli-Protocol-Version': '2.0.0', authorization: 'Bearer li' });
    const fb = lireUnConnecteur({ nom: 'facebook', libelle: 'Pages Facebook', baseUrl: 'https://graph.facebook.com', cle: '',
      oauth: { fournisseur: 'meta', portees: ['pages_manage_posts'], renouvellement: null, jeton: 'vieux', expire: 0, compte: null } });
    if (!fb.ok) throw new Error(fb.raison);
    const avant = s.vus.length;
    expect(await appelerUnConnecteur('facebook', { chemin: '/me/accounts' }, deps(fb.valeur))).toMatchObject({ ok: false, erreur: 'connecteur à reconnecter' });
    expect(s.vus.length).toBe(avant);
  });
});
