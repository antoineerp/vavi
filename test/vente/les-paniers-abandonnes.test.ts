/**
 * LES PANIERS ABANDONNÉS (Antoine, 09/12 : combler les manques face à Shopify ; courriel seul, consentement, RGPD), sur un
 * PostgreSQL réel, Stripe et le courrier joués : sans la case cochée, aucun rappel ; cochée, UN courriel une heure après,
 * jamais deux, jamais si la même adresse a recommandé depuis ; son lien rouvre le panier par son jeton, et seulement lui.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sqlDeLaBase } from '@/lib/backend/pipeline/la-base';
import { schemaDuProjet } from '@/lib/relais/le-schema-d-une-app';
import { laMigrationDeLaVente } from '@/lib/vente/le-sql-de-la-vente';
import { ouvrirLaVente, type DependancesDeLaVente } from '@/lib/vente/la-vente';
import { CHEMIN_DE_LA_MIGRATION_DES_PANIERS_ABANDONNES, lAdresseDeReprise, laMigrationDesPaniersAbandonnes, leCourrielDuRappel, relancerLesPaniers, reprendreUnPanier, type PanierARappeler } from '@/lib/vente/les-paniers-abandonnes';
import { unManifeste } from '../aides/un-manifeste';
import { demarrer, POSTGRES_PRESENT, type UnPostgres } from '../aides/un-postgres';

const P = '3c4d5e6f-7a8b-4c9d-8e1f-2a3b4c5d6e7f';
const S = schemaDuProjet(P)!;
const PROPRIO = 'aaaaaaaa-0000-4000-8000-00000000000a';
const M = unManifeste({ nature: 'boutique', nom: 'Maison Thé', fonctions: { panier: true },
  roles: [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }],
  tables: [{ nom: 'the', libelle: 'Thés', appartenance: 'publique', lecture: ['visiteur', 'gerant'], ecriture: ['gerant'],
    champs: [{ nom: 'nom', libelle: 'Nom', type: 'texte', obligatoire: true }, { nom: 'prix', libelle: 'Prix', type: 'montant', obligatoire: true }],
    vente: { prix: 'prix', libelle: 'nom' } }],
  vente: { pays: 'FR', devise: 'EUR', livraison: { pays: ['FR'], prix: 0 } } });

describe('le rappel d’un panier, en fonctions pures', () => {
  const p: PanierARappeler = { schema_de_l_app: S, id: '11111111-1111-4111-8111-111111111111', courriel: 'ada@exemple.fr', nom: 'Ada Lovelace',
    lignes: [{ libelle: 'Sencha', quantite: 2 }], montant: 6000, devise: 'EUR', rappel: { projet: P, retour: 'https://maison.sites.vavi.dev/panier', jeton: 'j'.repeat(64) } };
  it('le lien rouvre la page du panier avec son jeton ; une adresse non https ne s’envoie pas', () => {
    expect(lAdresseDeReprise(p)).toBe(`https://maison.sites.vavi.dev/panier?reprendre=${p.id}.${'j'.repeat(64)}`);
    expect(lAdresseDeReprise({ ...p, rappel: { ...p.rappel, retour: 'javascript:alert(1)' } })).toBeNull();
  });
  it('le courriel dit les articles, le total, le lien, et pourquoi il arrive, une seule fois', () => {
    const c = leCourrielDuRappel(p, { nom: 'Maison Thé', langue: 'fr', devise: 'EUR' }, 'https://x/panier');
    expect(c.sujet).toBe('Votre panier vous attend chez Maison Thé');
    expect(c.texte).toMatch(/Bonjour Ada,[\s\S]*- 2 × Sencha[\s\S]*60,00\s€[\s\S]*https:\/\/x\/panier[\s\S]*unique, parce que vous avez demandé un rappel/);
  });
  it('sa migration est exactement celle que sa source écrit', () => {
    expect(readFileSync(join(__dirname, '../..', CHEMIN_DE_LA_MIGRATION_DES_PANIERS_ABANDONNES), 'utf8')).toBe(laMigrationDesPaniersAbandonnes());
  });
});

const litteral = (v: unknown): string => {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return String(v);
  const q = (t: string) => `'${t.replace(/'/g, "''")}'`;
  if (typeof v === 'string') return q(v);
  if (Array.isArray(v) && v.every((x) => typeof x === 'string')) return `ARRAY[${v.map((x) => q(x)).join(', ')}]::text[]`;
  return `${q(JSON.stringify(v))}::jsonb`;
};
const EN_TABLE = new Set(['app_articles_a_vendre', 'app_remise_du_code', 'app_les_variantes', 'app_paniers_a_relancer']);

describe.runIf(POSTGRES_PRESENT)('les paniers abandonnés, sur un PostgreSQL réel', () => {
  let pg: UnPostgres;
  let sencha: string;
  const rpc: DependancesDeLaVente['rpc'] = async (fonction, args) => {
    const appel = `public.${fonction}(${Object.entries(args).map(([k, v]) => `${k} => ${litteral(v)}`).join(', ')})`;
    const r = pg.service(`${EN_TABLE.has(fonction) ? `select coalesce(json_agg(r), '[]') from ${appel} r;` : `select to_jsonb(${appel});`}`);
    if (!r.ok) return { data: null, error: { message: r.sortie } };
    return { data: r.sortie === '' ? null : JSON.parse(r.sortie), error: null };
  };
  const sessions: string[] = [];
  const courriels: { a: string; sujet: string; texte: string }[] = [];
  const d = () => ({
    rpc, leProjet: async () => ({ lu: true as const, valeur: { proprietaire: PROPRIO, appJson: JSON.stringify(M) } }),
    leCompte: async () => ({ cle: 'sk_test_x', compte: 'acct_proprio1' }), secretDuWebhook: 'whsec_x',
    stripe: (async (_u: string, init: { body?: string }) => { sessions.push(init.body ?? ''); return { ok: true, json: async () => ({ id: `cs_${sessions.length}`, url: 'https://checkout.stripe.test/' }) }; }) as DependancesDeLaVente['stripe'],
    journal: () => {}, courrier: async (m: { a: string; sujet: string; texte: string }) => { courriels.push(m); return true; },
  });
  const ouvrir = async (courriel: string, rappel: boolean): Promise<string> => {
    const avant = sessions.length;
    const o = await ouvrirLaVente(d(), P, { lignes: [{ table: 'the', id: sencha, quantite: 2 }], cancelUrl: `https://vavi.test/s/${P}/panier`,
      acheteur: { nom: 'Ada Lovelace', courriel, adresse: { line1: '1 rue', postal_code: '75001', city: 'Paris', country: 'FR' }, ...(rappel ? { rappel: true } : {}) } }, null, 'https://vavi.test');
    expect(o.statut).toBe(200);
    return String(new URLSearchParams(sessions[avant]).get('metadata[vavi_commande]'));
  };
  const vieillir = (id: string, minutes: number) => pg.admin(`update ${S}.commande set created_at = now() - interval '${minutes} minutes' where id = '${id}';`);

  beforeAll(() => {
    pg = demarrer('vavi-les-paniers-abandonnes', 55784);
    pg.admin(`insert into auth.users (id, email, email_confirmed_at) values ('${PROPRIO}', 'moi@a.fr', now());\ncreate schema ${S};`);
    for (const g of sqlDeLaBase(M, { schema: S, proprietaire: PROPRIO })) pg.admin(`begin;\nset search_path to '';\n${g.sql}\ncommit;`);
    pg.admin(laMigrationDeLaVente());
    pg.admin(laMigrationDesPaniersAbandonnes());
    pg.admin(laMigrationDesPaniersAbandonnes()); // rejouée sans dommage
    sencha = pg.admin(`insert into ${S}.the (owner_id, nom, prix) values ('${PROPRIO}', 'Sencha', 30) returning id;`);
  }, 90_000);
  afterAll(() => pg?.arreter());

  it('sans la case cochée, aucun rappel ; cochée, un seul courriel une heure après, jamais deux', async () => {
    const sans = await ouvrir('bob@exemple.fr', false);
    const avec = await ouvrir('ada@exemple.fr', true);
    vieillir(sans, 90); vieillir(avec, 30);
    expect(await relancerLesPaniers(d())).toEqual({ envoyes: 0, rates: 0 }); // trop tôt
    vieillir(avec, 90);
    expect(await relancerLesPaniers(d())).toEqual({ envoyes: 1, rates: 0 });
    expect(courriels).toHaveLength(1);
    expect(courriels[0]).toMatchObject({ a: 'ada@exemple.fr', sujet: 'Votre panier vous attend chez Maison Thé' });
    expect(courriels[0]!.texte).toContain(`https://vavi.test/s/${P}/panier?reprendre=${avec}.`);
    expect(await relancerLesPaniers(d())).toEqual({ envoyes: 0, rates: 0 });
  });

  it('le lien rouvre le panier par son jeton, et seulement lui', async () => {
    const code = /reprendre=([^\s]+)/.exec(courriels[0]!.texte)![1]!;
    expect(await reprendreUnPanier(d(), P, { reprendre: code })).toEqual({ statut: 200, corps: { lignes: [{ table: 'the', id: sencha, quantite: 2 }] } });
    expect((await reprendreUnPanier(d(), P, { reprendre: `${code.split('.')[0]}.${'0'.repeat(64)}` })).statut).toBe(404);
  });

  it('la même adresse a recommandé depuis : pas de rappel ; le navigateur n’appelle pas les fonctions', async () => {
    const premiere = await ouvrir('cleo@exemple.fr', true);
    await ouvrir('cleo@exemple.fr', false);
    vieillir(premiere, 120);
    expect(await relancerLesPaniers(d())).toEqual({ envoyes: 0, rates: 0 });
    expect(pg.comme(null, 'select * from public.app_paniers_a_relancer(0, 48);').ok).toBe(false);
  });
});
