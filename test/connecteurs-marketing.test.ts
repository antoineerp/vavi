/**
 * Les branchements du directeur marketing (Antoine, 29/11 : un plan suivi de ses retombées) :
 *  - Brevo et Dropcontact, à clé : la clé part dans l'en-tête que chaque service attend, sous sa base ;
 *  - Search Console et la fiche Google, comptes reliés chez Google : la page d'accord demande leur seule portée.
 * Chaque appel sort par la porte, simulée au transport et au DNS seuls.
 */
import { describe, expect, it } from 'vitest';
import { completerLeModele, MODELES_DE_CONNECTEURS } from '@/lib/connecteurs/l-acces';
import { adresseDAccord, MODELES_OAUTH } from '@/lib/connecteurs/l-autorisation';
import { fetchSortant, type OptionsSortie } from '@/lib/connecteurs/la-sortie';
import { appelerUnConnecteur, lireUnConnecteur, type Connecteur } from '@/lib/connecteurs/les-connecteurs';

const CLIENT = { id: '1234567890123456', secret: 'secret-de-l-app' };

async function appeler(id: string, chemin: string) {
  const m = MODELES_DE_CONNECTEURS.find((x) => x.id === id)!;
  const c = completerLeModele(m, {}, 'cle-du-service');
  if (!c.ok) throw new Error(c.raison);
  const lu = lireUnConnecteur({ nom: m.nomDansLApp, libelle: m.nom, ...c.valeur });
  if (!lu.ok) throw new Error(lu.raison);
  const vus: { url: string; o: OptionsSortie }[] = [];
  const sortir = (url: string, o: OptionsSortie) => {
    vus.push({ url, o });
    return fetchSortant(url, { ...o, resolveur: async () => ['93.184.216.34'], transport: (async () => Response.json({ ok: 1 })) as unknown as typeof fetch });
  };
  const k: Connecteur = lu.valeur;
  const r = await appelerUnConnecteur(m.nomDansLApp, { chemin }, { lire: async () => ({ ok: true as const, valeur: k }), noms: async () => ({ ok: true as const, valeur: [k.nom] }), sortir });
  return { r, vus };
}

describe('les branchements du directeur marketing', () => {
  it('Brevo : la clé dans « api-key », sous /v3', async () => {
    const { r, vus } = await appeler('brevo', '/contacts?limit=10');
    expect(r).toMatchObject({ ok: true, repondu: true });
    expect(vus[0]!.url).toBe('https://api.brevo.com/v3/contacts?limit=10');
    expect(vus[0]!.o.entetes).toMatchObject({ 'api-key': 'cle-du-service' });
  });
  it('Dropcontact : la clé dans « X-Access-Token »', async () => {
    const { vus } = await appeler('dropcontact', '/v1/enrich/all/abc');
    expect(vus[0]!.url).toBe('https://api.dropcontact.com/v1/enrich/all/abc');
    expect(vus[0]!.o.entetes).toMatchObject({ 'X-Access-Token': 'cle-du-service' });
  });
  it('Search Console (lecture seule) et la fiche Google : leur seule portée, chez Google', () => {
    for (const [id, portee] of [['search-console', 'https://www.googleapis.com/auth/webmasters.readonly'], ['fiche-google', 'https://www.googleapis.com/auth/business.manage']] as const) {
      const m = MODELES_OAUTH.find((x) => x.id === id)!;
      const u = new URL(adresseDAccord(m, CLIENT, 'https://www.vavi.dev/api/connecteurs/retour', 'ETAT', 'verif'));
      expect(u.origin).toBe('https://accounts.google.com');
      expect(u.searchParams.get('scope')!.split(' ')).toContain(portee);
      expect(lireUnConnecteur({ nom: m.nomDansLApp, libelle: m.nom, baseUrl: m.baseUrl, cle: '' }).ok, id).toBe(true);
    }
    expect(MODELES_OAUTH.find((x) => x.id === 'fiche-google')!.aide.fr).toMatch(/demande d’accès/);
  });
});
