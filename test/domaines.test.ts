/**
 * Le domaine à soi d'un site : le domaine saisi relu (jamais celui de vavi ni de Fly), la racine basculée vers www avec
 * sa redirection dite ; l'état du certificat lu chez Fly ; l'aiguillage (le domaine sert le site en ligne, le sous-domaine
 * y renvoie, l'aperçu jamais) ; la carte des domaines gardée quand la base tombe.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { laMigrationDesProjets } from '@/lib/projets/le-sql-des-projets';
import { demarrer, POSTGRES_PRESENT, type UnPostgres } from './aides/un-postgres';
import { laCibleDns, lePlanDns } from '@/lib/domaines/le-domaine';
import { lesCertificats } from '@/lib/domaines/les-certificats';
import { caddyDeLEnvironnement, laPreuve, lEtatParCaddy } from '@/lib/domaines/par-caddy';
import { laCarte, laCarteDesDomaines } from '@/lib/domaines/les-domaines';
import { laDecision } from '@/lib/publication/les-adresses-des-apps';
import { laMigrationDesDomaines, laMigrationDesNoms, SQL_DES_DOMAINES } from '@/lib/domaines/le-sql-des-domaines';

const P = '0f1e2d3c-4b5a-4968-8776-655443322110';
const O = { cible: 'vavi.fly.dev', interdits: ['vavi.dev', 'vavi.app'] };

describe('le domaine saisi', () => {
  it('nettoie la saisie et donne l’unique CNAME à créer', () => {
    expect(lePlanDns(' HTTPS://Boutique.Le-The.fr/accueil?x=1 ', O)).toEqual({ ok: true, hote: 'boutique.le-the.fr', racine: null, enregistrement: { type: 'CNAME', nom: 'boutique', valeur: 'vavi.fly.dev' } });
    expect(lePlanDns('www.le-the.fr.', O)).toMatchObject({ ok: true, hote: 'www.le-the.fr', enregistrement: { nom: 'www' } });
  });
  it('bascule un domaine racine vers www et le dit', () => {
    expect(lePlanDns('le-the.fr', O)).toMatchObject({ ok: true, hote: 'www.le-the.fr', racine: 'le-the.fr' });
  });
  it('refuse ce qui n’est pas un domaine, et les domaines de vavi, de Fly ou d’exemple', () => {
    for (const x of ['', 'pas un domaine', 'localhost', 'x.fly.dev', 'apercu-x.vavi.app', 'www.vavi.dev', 'example.com', `${'a'.repeat(64)}.fr`]) expect(lePlanDns(x, O).ok, x).toBe(false);
  });
  it('la cible du CNAME : VAVI_CIBLE_DNS, sinon l’hôte de la console, jamais une adresse de Fly', () => {
    expect(laCibleDns({ FLY_APP_NAME: 'vavi-prod' }, 'www.vavi.dev')).toBe('www.vavi.dev');
    expect(laCibleDns({ VAVI_CIBLE_DNS: 'Cible.vavi.dev' }, 'www.vavi.dev')).toBe('cible.vavi.dev');
  });
});

describe('les certificats par Caddy (OVH, 02/12)', () => {
  const H = 'www.le-the.fr';
  const reponse = (corps: unknown, status = 200) => (async () => new Response(JSON.stringify(corps), { status })) as unknown as typeof fetch;
  const panne = (async () => { throw new Error('certificat inconnu'); }) as unknown as typeof fetch;
  const dns = (t: Record<string, string[]>) => async (h: string) => { if (!t[h]) throw new Error('NXDOMAIN'); return t[h]!; };
  it('choisi par VAVI_CERTIFICATS=caddy, la cible du CNAME est VAVI_CIBLE_DNS ou l’hôte de la console', () => {
    expect(caddyDeLEnvironnement({ FLY_API_TOKEN: 't' }, 'www.vavi.dev')).toBeNull();
    expect(caddyDeLEnvironnement({ VAVI_CERTIFICATS: 'caddy' }, 'www.vavi.dev')).toEqual({ cible: 'www.vavi.dev' });
    expect(laCibleDns({ VAVI_CERTIFICATS: 'caddy', FLY_APP_NAME: 'vavi' }, 'www.vavi.dev')).toBe('www.vavi.dev');
    expect(laCibleDns({ VAVI_CERTIFICATS: 'caddy', VAVI_CIBLE_DNS: 'Cible.vavi.dev' }, 'www.vavi.dev')).toBe('cible.vavi.dev');
    // Caddy prime sur un jeton Fly resté dans l'environnement copié de Fly.
    expect(lesCertificats({ VAVI_CERTIFICATS: 'caddy', FLY_API_TOKEN: 't' }, 'www.vavi.dev')?.qui).toBe('caddy');
    // Plus de Fly (18/12) : un jeton Fly resté dans l'environnement ne branche plus rien.
    expect(lesCertificats({ FLY_API_TOKEN: 't' }, 'www.vavi.dev')).toBeNull();
    expect(lesCertificats({}, 'www.vavi.dev')).toBeNull();
  });
  it('actif seulement quand le domaine répond la preuve de vavi, pour cet hôte, en HTTPS', async () => {
    expect((await lEtatParCaddy({ cible: 'www.vavi.dev', appeler: reponse(laPreuve(`${H}:443`)) }, H)).valeur).toBe('actif');
    // Un autre serveur, ou la preuve d'un autre hôte : pas actif.
    const t = dns({ [H]: ['9.9.9.9'], 'www.vavi.dev': ['1.2.3.4'] });
    expect((await lEtatParCaddy({ cible: 'www.vavi.dev', appeler: reponse({ ok: 1 }), resoudre: t }, H)).valeur).toBe('en_attente');
    expect((await lEtatParCaddy({ cible: 'www.vavi.dev', appeler: reponse(laPreuve('autre.fr')), resoudre: t }, H)).valeur).toBe('en_attente');
  });
  it('sans réponse en HTTPS : DNS vu s’il mène au serveur de vavi, sinon en attente', async () => {
    expect((await lEtatParCaddy({ cible: 'www.vavi.dev', appeler: panne, resoudre: dns({ [H]: ['1.2.3.4'], 'www.vavi.dev': ['1.2.3.4'] }) }, H)).valeur).toBe('dns_vu');
    expect((await lEtatParCaddy({ cible: 'www.vavi.dev', appeler: panne, resoudre: dns({ 'www.vavi.dev': ['1.2.3.4'] }) }, H)).valeur).toBe('en_attente');
  });
});
