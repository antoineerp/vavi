/**
 * LA PAGE DE PAIEMENT INTÉGRÉE AU SITE (Antoine, 07/12) : le panier demande une session Stripe montée dans sa page
 * (`ui_mode: embedded_page`), sur le compte relié du propriétaire, à la version d'API du Stripe.js chargé ; les moyens de
 * paiement ne sont jamais nommés (Stripe montre ceux que le marchand a activés : carte, Klarna…). Sans clé publique, ou
 * d'un autre mode que la clé secrète : la page hébergée, comme avant. Le webhook signé reste le seul qui fait payer.
 * Rougit sur le code d'avant : la session restait hébergée et la réponse n'avait que `url`.
 */
import { describe, expect, it } from 'vitest';
import { unManifeste } from '../aides/un-manifeste';
import { laClePubliqueQuiVa, ouvrirLaVente, type DependancesDeLaVente } from '@/lib/vente/la-vente';
import { VERSION_STRIPE_INTEGREE } from '@/lib/vente/stripe';

const P = '0f1e2d3c-4b5a-4968-8776-655443322110';
const MANIFESTE = { nature: 'boutique', fonctions: { panier: true },
  roles: [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }],
  tables: [{ nom: 'the', libelle: 'Thés', appartenance: 'publique', lecture: ['visiteur', 'gerant'], ecriture: ['gerant'],
    champs: [{ nom: 'nom', libelle: 'Nom', type: 'texte', obligatoire: true }, { nom: 'prix', libelle: 'Prix', type: 'montant', obligatoire: true }],
    vente: { prix: 'prix', libelle: 'nom' } }],
  vente: { pays: 'FR', devise: 'EUR', livraison: { pays: ['FR'], prix: 5 } } };
const ACHETEUR = { nom: 'Ada Lovelace', courriel: 'ada@exemple.fr', adresse: { line1: '1 rue', postal_code: '75001', city: 'Paris', country: 'FR' } };

function unMonde(clePublique: string | null) {
  const envois: { corps: URLSearchParams; entetes: Record<string, string> }[] = [];
  const d: DependancesDeLaVente = {
    async rpc(fonction) {
      if (fonction === 'app_articles_a_vendre') return { data: [{ id: 'a', prix: 30, libelle: 'Sencha', stock: null, tva: null, poids: null, options: null }], error: null };
      if (fonction === 'app_ouvrir_une_commande') return { data: 'c1', error: null };
      return { data: null, error: null };
    },
    leProjet: async () => ({ lu: true, valeur: { proprietaire: 'proprio', appJson: JSON.stringify(unManifeste(MANIFESTE)) } }),
    leCompte: async () => ({ cle: 'sk_test_x', compte: 'acct_proprio1' }),
    secretDuWebhook: 'whsec_x',
    clePublique,
    stripe: async (_u, init) => {
      const corps = new URLSearchParams(init.body ?? '');
      envois.push({ corps, entetes: init.headers });
      return { ok: true, json: async () => (corps.get('ui_mode') === 'embedded_page' ? { id: 'cs_1', client_secret: 'cs_1_secret_z' } : { id: 'cs_1', url: 'https://checkout.stripe.test/cs_1' }) };
    },
    journal: () => {},
  };
  return { d, envois };
}
const ouvrir = (d: DependancesDeLaVente, integree: unknown) =>
  ouvrirLaVente(d, P, { lignes: [{ table: 'the', id: 'a', quantite: 1 }], acheteur: ACHETEUR, successUrl: `https://vavi.test/s/${P}/panier`, integree }, null, 'https://vavi.test');

describe('la page de paiement intégrée au site', () => {
  it('demandée et la clé publique posée : une session montée dans la page, sur le compte du propriétaire, sans moyen de paiement imposé', async () => {
    const m = unMonde('pk_test_abc');
    const o = await ouvrir(m.d, true);
    expect(o).toEqual({ statut: 200, corps: { secret: 'cs_1_secret_z', cle: 'pk_test_abc', compte: 'acct_proprio1' } });
    const { corps, entetes } = m.envois[0]!;
    expect(corps.get('ui_mode')).toBe('embedded_page');
    expect(corps.get('return_url')).toBe(`https://vavi.test/s/${P}/panier?payment=success`);
    expect(corps.has('success_url')).toBe(false);
    expect(corps.has('cancel_url')).toBe(false);
    expect([...corps.keys()].some((k) => k.startsWith('payment_method_types'))).toBe(false);
    expect(corps.get('metadata[vavi_commande]')).toBe('c1');
    expect(entetes['stripe-account']).toBe('acct_proprio1');
    expect(entetes['stripe-version']).toBe(VERSION_STRIPE_INTEGREE);
  });
  it('INCIDENT 09/12 — Link ne passe plus devant : la page intégrée ne le montre jamais, la carte et Klarna se voient d’emblée', async () => {
    const m = unMonde('pk_test_abc');
    await ouvrir(m.d, true);
    expect(m.envois[0]!.corps.get('wallet_options[link][display]')).toBe('never');
    const h = unMonde(null);
    await ouvrir(h.d, true);
    expect(h.envois[0]!.corps.has('wallet_options[link][display]')).toBe(false);
  });
  it('sans clé publique, ou non demandée : la page hébergée par Stripe, comme avant', async () => {
    for (const [cle, demandee] of [[null, true], ['pk_test_abc', false], ['pk_test_abc', undefined]] as const) {
      const m = unMonde(cle);
      expect(await ouvrir(m.d, demandee)).toEqual({ statut: 200, corps: { url: 'https://checkout.stripe.test/cs_1' } });
      expect(m.envois[0]!.corps.has('ui_mode')).toBe(false);
      expect(m.envois[0]!.entetes['stripe-version']).toBeUndefined();
    }
  });
  it('la clé publique doit être du même mode que la secrète (test avec test, live avec live), sinon la page hébergée', () => {
    expect(laClePubliqueQuiVa(true, 'pk_test_a', 'sk_test_b')).toBe('pk_test_a');
    expect(laClePubliqueQuiVa(true, 'pk_live_a', 'sk_live_b')).toBe('pk_live_a');
    expect(laClePubliqueQuiVa(true, 'pk_live_a', 'sk_test_b')).toBeNull();
    expect(laClePubliqueQuiVa(true, 'sk_test_a', 'sk_test_b')).toBeNull();
    expect(laClePubliqueQuiVa('oui', 'pk_test_a', 'sk_test_b')).toBeNull();
    expect(laClePubliqueQuiVa(true, null, 'sk_test_b')).toBeNull();
  });
});
