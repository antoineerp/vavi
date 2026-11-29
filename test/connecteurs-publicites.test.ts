/**
 * Les publicités Meta (29/11, Antoine : « des campagnes ciblées par des agents », oui à « créées en pause, rien de
 * dépensé avant que le propriétaire l'active ») : un agent prépare la campagne, jamais il ne l'active. La garde lit la
 * requête, le corps JSON ou de formulaire et ce qu'ils emboîtent (un lot Graph), avant que rien ne sorte.
 */
import { describe, expect, it } from 'vitest';
import { laGardeDesEcritures, MODELES_OAUTH } from '@/lib/connecteurs/l-autorisation';
import { fetchSortant, type OptionsSortie } from '@/lib/connecteurs/la-sortie';
import { appelerUnConnecteur, lireUnConnecteur, type Connecteur } from '@/lib/connecteurs/les-connecteurs';

const ads = MODELES_OAUTH.find((m) => m.id === 'meta-ads')!;
const g = ads.garde!;

describe('la garde des publicités', () => {
  it('le modèle demande les droits des publicités, sur l’hôte de Meta', () => {
    expect(ads).toMatchObject({ nomDansLApp: 'meta_ads', fournisseur: 'meta', baseUrl: 'https://graph.facebook.com' });
    expect(ads.portees).toContain('ads_management');
  });
  it('une création se fait en pause ; sans pause, ou active, elle est refusée', () => {
    expect(laGardeDesEcritures(g, 'POST', '/v21.0/act_123/campaigns', JSON.stringify({ name: 'Noël', objective: 'OUTCOME_TRAFFIC', status: 'PAUSED' }))).toEqual({ ok: true, valeur: true });
    expect(laGardeDesEcritures(g, 'POST', '/act_123/adsets', JSON.stringify({ name: 'FR 25-45', targeting: { geo_locations: { countries: ['FR'] } } })).ok).toBe(false);
    expect(laGardeDesEcritures(g, 'POST', '/act_123/ads', JSON.stringify({ name: 'x', status: 'ACTIVE' })).ok).toBe(false);
    expect(laGardeDesEcritures(g, 'POST', '/act_123/ads', 'name=x&status=active').ok).toBe(false);
  });
  it('activer après coup est refusé, où que la valeur se cache (requête, corps, lot, copie)', () => {
    expect(laGardeDesEcritures(g, 'POST', '/120330000', JSON.stringify({ status: 'ACTIVE' })).ok).toBe(false);
    expect(laGardeDesEcritures(g, 'POST', '/120330000?status=ACTIVE', undefined).ok).toBe(false);
    expect(laGardeDesEcritures(g, 'POST', '/120330000/copies', JSON.stringify({ status_option: 'ACTIVE' })).ok).toBe(false);
    expect(laGardeDesEcritures(g, 'POST', '/', JSON.stringify({ batch: JSON.stringify([{ method: 'POST', relative_url: '120330000', body: 'status=ACTIVE' }]) })).ok).toBe(false);
    expect(laGardeDesEcritures(g, 'POST', '/', `batch=${encodeURIComponent(JSON.stringify([{ method: 'POST', relative_url: '1', body: 'status=ACTIVE' }]))}`).ok).toBe(false);
    expect(laGardeDesEcritures(g, 'POST', '/120330000', JSON.stringify({ name: 'Campagne active de Noël', status: 'PAUSED' })).ok).toBe(true);
    expect(laGardeDesEcritures(g, 'GET', '/120330000/insights?fields=clicks,spend', undefined).ok).toBe(true);
  });
  it('dans l’appel de l’agent : refusé avant de sortir, le geste dit ; en pause, la requête part', async () => {
    const c = lireUnConnecteur({ nom: 'meta_ads', libelle: ads.nom, baseUrl: ads.baseUrl, cle: '',
      oauth: { fournisseur: 'meta', portees: [...ads.portees], renouvellement: null, jeton: 'j', expire: 9e15, compte: null } });
    if (!c.ok) throw new Error(c.raison);
    const vus: string[] = [];
    const sortir = (url: string, o: OptionsSortie) => { vus.push(url); return fetchSortant(url, { ...o, resolveur: async () => ['157.240.0.1'], transport: (async () => Response.json({ id: '1' })) as unknown as typeof fetch }); };
    const deps = (x: Connecteur) => ({ lire: async () => ({ ok: true as const, valeur: x }), noms: async () => ({ ok: true as const, valeur: [x.nom] }), sortir });
    const refus = await appelerUnConnecteur('meta_ads', { chemin: '/act_1/ads', methode: 'POST', requete: { name: 'x', status: 'ACTIVE' } }, deps(c.valeur));
    expect(refus).toMatchObject({ ok: false, statut: 400, erreur: 'écriture refusée' });
    expect(vus).toEqual([]);
    expect(await appelerUnConnecteur('meta_ads', { chemin: '/act_1/campaigns', methode: 'POST', requete: { name: 'x', status: 'PAUSED' } }, deps(c.valeur))).toMatchObject({ ok: true });
    expect(vus).toHaveLength(1);
  });
});
