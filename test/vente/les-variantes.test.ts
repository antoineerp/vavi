/**
 * LES VARIANTES D'UN ARTICLE (09/12, Antoine sur une boutique de vélos : « j'ai essayé d'ajouter une couleur à un article. Je
 * dois créer un article par couleur ? »). Une table qui se vend, rattachée à la table d'un article qui se vend, porte ses
 * variantes : chacune son libellé (« Rouge »), son prix (vide : celui de l'article), son stock, sa photo. Ici :
 *  - en fonctions pures : la boutique les reconnaît, le chiffrage nomme « Article — Variante », prend le prix de l'article
 *    quand la variante n'a pas le sien, borne au stock de la variante, refuse l'article seul quand il a des variantes, et
 *    un code de remise qui vise l'article vise ses variantes ;
 *  - sur un PostgreSQL réel : la commande naît au prix lu en base (celui de l'article pour une variante sans prix), et le
 *    paiement confirmé décompte le stock de LA VARIANTE.
 * Sur le code d'avant, la variante sans prix était refusée (« n'a pas encore de prix ») et la ligne s'appelait « Rouge ».
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import { sqlDeLaBase } from '@/lib/backend/pipeline/la-base';
import { schemaDuProjet } from '@/lib/relais/le-schema-d-une-app';
import { laMigrationDeLaVente } from '@/lib/vente/le-sql-de-la-vente';
import { laBoutique } from '@/lib/vente/la-boutique';
import { chiffrer, laRemiseDuCode, type ArticleLu, type VariantesLues } from '@/lib/vente/le-chiffrage';
import { confirmerLaVente, ouvrirLaVente, type DependancesDeLaVente } from '@/lib/vente/la-vente';
import { unManifeste } from '../aides/un-manifeste';
import { demarrer, POSTGRES_PRESENT, type UnPostgres } from '../aides/un-postgres';

const P = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
const S = schemaDuProjet(P)!;
const PROPRIO = 'aaaaaaaa-0000-4000-8000-00000000000a';
const M = unManifeste({ nature: 'boutique', fonctions: { panier: true },
  roles: [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }],
  tables: [
    { nom: 'velo', libelle: 'Vélos', appartenance: 'publique', lecture: ['visiteur', 'gerant'], ecriture: ['gerant'],
      champs: [{ nom: 'nom', libelle: 'Nom', type: 'texte', obligatoire: true }, { nom: 'prix', libelle: 'Prix', type: 'montant', obligatoire: true },
        { nom: 'stock', libelle: 'Stock', type: 'entier' }, { nom: 'gamme', libelle: 'Gamme', type: 'texte' }],
      vente: { prix: 'prix', libelle: 'nom', stock: 'stock', categorie: 'gamme' } },
    { nom: 'couleur', libelle: 'Couleur', appartenance: 'rattachee', parent: 'velo', lecture: ['visiteur', 'gerant'], ecriture: ['gerant'],
      champs: [{ nom: 'nom', libelle: 'Couleur', type: 'texte', obligatoire: true }, { nom: 'prix', libelle: 'Prix', type: 'montant' },
        { nom: 'stock', libelle: 'Stock', type: 'entier' }, { nom: 'photo', libelle: 'Photo', type: 'image' }],
      vente: { prix: 'prix', libelle: 'nom', stock: 'stock' } },
  ],
  vente: { pays: 'FR', devise: 'EUR', livraison: { pays: ['FR'], prix: 0 } } });
const B = laBoutique(M)!;

const lu = (x: Partial<ArticleLu> & { id: string }): ArticleLu => ({ prix: null, libelle: null, stock: null, tva: null, poids: null, options: null, ...x });
const LUES = new Map<string, readonly ArticleLu[]>([
  ['velo', [lu({ id: 'v1', libelle: 'OneBot City', prix: '1490', categorie: 'ville' })]],
  ['couleur', [lu({ id: 'rouge', libelle: 'Rouge', stock: 3 }), lu({ id: 'or', libelle: 'Or', prix: '1690', stock: 1 })]],
]);
const V: VariantesLues = { meres: new Map([['couleur', new Map([['rouge', 'v1'], ['or', 'v1']])]]), declinees: new Set() };

describe('les variantes, en fonctions pures', () => {
  it('la boutique reconnaît la table qui décline un article, et l’article qu’elle décline', () => {
    expect(B.articles.get('couleur')).toMatchObject({ mere: 'velo' });
    expect(B.articles.get('velo')).toMatchObject({ variantes: ['couleur'] });
  });

  it('INCIDENT — une variante sans prix coûte le prix de l’article et se nomme « Article — Variante »', () => {
    const c = chiffrer(B, [{ table: 'couleur', id: 'rouge', quantite: 1 }], LUES, null, undefined, V);
    expect(c).toMatchObject({ forme: 'chiffre', panier: { lignes: [{ table: 'couleur', id: 'rouge', libelle: 'OneBot City — Rouge', centimes: 149000 }] } });
  });

  it('une variante qui a son prix le garde ; son stock est le sien', () => {
    expect(chiffrer(B, [{ table: 'couleur', id: 'or', quantite: 1 }], LUES, null, undefined, V))
      .toMatchObject({ panier: { lignes: [{ libelle: 'OneBot City — Or', centimes: 169000 }] } });
    expect(chiffrer(B, [{ table: 'couleur', id: 'or', quantite: 2 }], LUES, null, undefined, V)).toMatchObject({ forme: 'refus', statut: 409 });
  });

  it('un article qui a des variantes ne s’achète pas seul ; une variante dont l’article a disparu est retirée', () => {
    expect(chiffrer(B, [{ table: 'velo', id: 'v1', quantite: 1 }], LUES, null, undefined, { ...V, declinees: new Set(['velo:v1']) }))
      .toMatchObject({ forme: 'refus', statut: 409, raison: expect.stringContaining('variante') });
    expect(chiffrer(B, [{ table: 'couleur', id: 'rouge', quantite: 1 }], LUES, null, undefined, { meres: new Map(), declinees: new Set() }))
      .toMatchObject({ forme: 'chiffre', panier: { lignes: [], retirees: [{ id: 'rouge' }] } });
  });

  it('un code de remise qui vise l’article, ou sa catégorie, vise ses variantes', () => {
    const c = chiffrer(B, [{ table: 'couleur', id: 'rouge', quantite: 1 }], LUES, null, undefined, V);
    if (c.forme !== 'chiffre') throw new Error('chiffré');
    expect(laRemiseDuCode(B, 'VELO', { pourcentage: 10, montant: null, cible: 'velo' }, c.panier.lignes, ['ville'], 149000)).toMatchObject({ centimes: 14900 });
    expect(laRemiseDuCode(B, 'VILLE', { pourcentage: 10, montant: null, cible: 'ville' }, c.panier.lignes, ['ville'], 149000)).toMatchObject({ centimes: 14900 });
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
const EN_TABLE = new Set(['app_articles_a_vendre', 'app_remise_du_code', 'app_les_variantes']);

describe.runIf(POSTGRES_PRESENT)('les variantes, sur un PostgreSQL réel', () => {
  let pg: UnPostgres;
  let ids: { velo: string; rouge: string; or: string };
  const rpc: DependancesDeLaVente['rpc'] = async (fonction, args) => {
    const appel = `public.${fonction}(${Object.entries(args).map(([k, v]) => `${k} => ${litteral(v)}`).join(', ')})`;
    const r = pg.service(`${EN_TABLE.has(fonction) ? `select coalesce(json_agg(r), '[]') from ${appel} r;` : `select to_jsonb(${appel});`}`);
    if (!r.ok) return { data: null, error: { message: r.sortie } };
    return { data: r.sortie === '' ? null : JSON.parse(r.sortie), error: null };
  };
  const sessions: string[] = [];
  const d = (): DependancesDeLaVente => ({
    rpc, leProjet: async () => ({ lu: true, valeur: { proprietaire: PROPRIO, appJson: JSON.stringify(M) } }),
    leCompte: async () => ({ cle: 'sk_test_x', compte: 'acct_proprio1' }), secretDuWebhook: 'whsec_x',
    stripe: async (_u, init) => { sessions.push(init.body ?? ''); return { ok: true, json: async () => ({ id: `cs_${sessions.length}`, url: 'https://checkout.stripe.test/' }) }; },
    journal: () => {},
  });
  const ACHETEUR = { nom: 'Ada Lovelace', courriel: 'ada@exemple.fr', adresse: { line1: '1 rue', postal_code: '75001', city: 'Paris', country: 'FR' } };

  beforeAll(() => {
    pg = demarrer('vavi-les-variantes', 55782);
    pg.admin(`insert into auth.users (id, email, email_confirmed_at) values ('${PROPRIO}', 'moi@a.fr', now());\ncreate schema ${S};`);
    for (const g of sqlDeLaBase(M, { schema: S, proprietaire: PROPRIO })) pg.admin(`begin;\nset search_path to '';\n${g.sql}\ncommit;`);
    pg.admin(laMigrationDeLaVente());
    const velo = pg.admin(`insert into ${S}.velo (owner_id, nom, prix, stock) values ('${PROPRIO}', 'OneBot City', 1490, 0) returning id;`);
    ids = { velo,
      rouge: pg.admin(`insert into ${S}.couleur (owner_id, velo_id, nom, stock) values ('${PROPRIO}', '${velo}', 'Rouge', 3) returning id;`),
      or: pg.admin(`insert into ${S}.couleur (owner_id, velo_id, nom, prix, stock) values ('${PROPRIO}', '${velo}', 'Or', 1690, 1) returning id;`) };
  }, 90_000);
  afterAll(() => pg?.arreter());

  it('INCIDENT — la variante sans prix naît au prix de l’article, la dorée au sien ; l’article seul est refusé', async () => {
    const o = await ouvrirLaVente(d(), P, { lignes: [{ table: 'couleur', id: ids.rouge, quantite: 2 }, { table: 'couleur', id: ids.or, quantite: 1 }], acheteur: ACHETEUR }, null, 'https://vavi.test');
    expect(o.statut).toBe(200);
    const commande = String(new URLSearchParams(sessions[0]).get('metadata[vavi_commande]'));
    expect(pg.admin(`select vente_montant_centimes from ${S}.commande where id = '${commande}';`)).toBe(String(2 * 149000 + 169000));
    expect(new URLSearchParams(sessions[0]).get('line_items[0][price_data][product_data][name]')).toBe('OneBot City — Rouge');
    const seul = await ouvrirLaVente(d(), P, { lignes: [{ table: 'velo', id: ids.velo, quantite: 1 }], acheteur: ACHETEUR }, null, 'https://vavi.test');
    expect(seul).toMatchObject({ statut: 409, corps: { error: expect.stringContaining('variante') } });
  });

  it('le paiement confirmé décompte le stock de la variante, pas celui de l’article', async () => {
    const commande = String(new URLSearchParams(sessions[0]).get('metadata[vavi_commande]'));
    const montant = 2 * 149000 + 169000;
    const corps = JSON.stringify({ type: 'checkout.session.completed', account: 'acct_proprio1', data: { object: { id: 'cs_v', payment_status: 'paid', amount_total: montant, currency: 'eur',
      customer_details: { email: 'ada@exemple.fr', name: 'Ada' }, metadata: { vavi_projet: P, vavi_commande: commande, vavi_montant: String(montant), vavi_devise: 'EUR' } } } });
    const t = Math.floor(Date.now() / 1000);
    expect((await confirmerLaVente(d(), corps, `t=${t},v1=${createHmac('sha256', 'whsec_x').update(`${t}.${corps}`).digest('hex')}`)).corps).toEqual({ recu: true, deja: false });
    expect(pg.admin(`select string_agg(nom || '=' || stock, ' ' order by nom) from ${S}.couleur;`)).toBe('Or=0 Rouge=1');
    expect(pg.admin(`select stock from ${S}.velo;`)).toBe('0');
  });

  it('un identifiant hors motif est refusé par la base ; le navigateur n’appelle pas la fonction', () => {
    expect(pg.service(`select * from public.app_les_variantes('${S}', 'couleur; drop', 'velo_id', array['x'], null);`).sortie).toMatch(/identifiant refusé/);
    expect(pg.comme(null, `select * from public.app_les_variantes('${S}', 'couleur', 'velo_id', array['x'], null);`).ok).toBe(false);
  });
});
