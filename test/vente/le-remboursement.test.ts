/**
 * LE REMBOURSEMENT DEPUIS LA CONSOLE (Antoine, 09/12 : combler les manques face à Shopify), sur un PostgreSQL réel, Stripe
 * seul joué : une commande payée se rembourse en partie puis en entier, jamais au-delà ; Stripe reçoit le paiement de la
 * session et une clé d'idempotence ; la commande garde chaque remboursement une fois ; « remettre en stock » rend les
 * unités ; l'acheteur est prévenu. Une commande à payer ne se rembourse pas.
 * Et l'INCIDENT trouvé en chemin : le paiement d'un article au stock VIDE (illimité) le posait à 0, l'article devenait
 * épuisé après sa première vente.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sqlDeLaBase } from '@/lib/backend/pipeline/la-base';
import { schemaDuProjet } from '@/lib/relais/le-schema-d-une-app';
import { CHEMIN_DE_LA_MIGRATION_DU_REMBOURSEMENT, laMigrationDeLaVente, laMigrationDuRemboursement } from '@/lib/vente/le-sql-de-la-vente';
import { confirmerLaVente, ouvrirLaVente, type DependancesDeLaVente } from '@/lib/vente/la-vente';
import { ceQuiResteARembourser, rembourserUneCommande, type DependancesDuRemboursement } from '@/lib/vente/le-remboursement';
import { unManifeste } from '../aides/un-manifeste';
import { demarrer, POSTGRES_PRESENT, type UnPostgres } from '../aides/un-postgres';

const P = '2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e';
const S = schemaDuProjet(P)!;
const PROPRIO = 'aaaaaaaa-0000-4000-8000-00000000000a';
const M = unManifeste({ nature: 'boutique', fonctions: { panier: true },
  roles: [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }],
  tables: [{ nom: 'the', libelle: 'Thés', appartenance: 'publique', lecture: ['visiteur', 'gerant'], ecriture: ['gerant'],
    champs: [{ nom: 'nom', libelle: 'Nom', type: 'texte', obligatoire: true }, { nom: 'prix', libelle: 'Prix', type: 'montant', obligatoire: true },
      { nom: 'stock', libelle: 'Stock', type: 'entier' }],
    vente: { prix: 'prix', libelle: 'nom', stock: 'stock' } }],
  vente: { pays: 'FR', devise: 'EUR', livraison: { pays: ['FR'], prix: 0 } } });

describe('le remboursement, en fonction pure', () => {
  it('ce qui reste à rendre : le montant payé moins les remboursements inscrits', () => {
    expect(ceQuiResteARembourser({ vente_montant_centimes: 6000, vente_remboursements: [{ centimes: 1500 }, { centimes: 500 }] })).toEqual({ deja: 2000, reste: 4000 });
    expect(ceQuiResteARembourser({ vente_montant_centimes: 6000, vente_remboursements: null })).toEqual({ deja: 0, reste: 6000 });
  });
  it('sa migration est exactement celle que sa source écrit', () => {
    expect(readFileSync(join(__dirname, '../..', CHEMIN_DE_LA_MIGRATION_DU_REMBOURSEMENT), 'utf8')).toBe(laMigrationDuRemboursement());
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

describe.runIf(POSTGRES_PRESENT)('le remboursement, sur un PostgreSQL réel', () => {
  let pg: UnPostgres;
  let ids: { sencha: string; illimite: string };
  const rpc: DependancesDeLaVente['rpc'] = async (fonction, args) => {
    const appel = `public.${fonction}(${Object.entries(args).map(([k, v]) => `${k} => ${litteral(v)}`).join(', ')})`;
    const r = pg.service(`${EN_TABLE.has(fonction) ? `select coalesce(json_agg(r), '[]') from ${appel} r;` : `select to_jsonb(${appel});`}`);
    if (!r.ok) return { data: null, error: { message: r.sortie } };
    return { data: r.sortie === '' ? null : JSON.parse(r.sortie), error: null };
  };
  const appels: { url: string; body?: string; headers: Record<string, string> }[] = [];
  const rembourses = new Map<string, string>();
  const stripe: DependancesDeLaVente['stripe'] = async (url, init) => {
    appels.push({ url, body: init.body, headers: init.headers });
    if (url.includes('/v1/checkout/sessions/')) return { ok: true, json: async () => ({ id: url.split('/').pop(), payment_intent: `pi_${url.split('/').pop()}` }) };
    if (url.endsWith('/v1/refunds')) {
      const cle = init.headers['idempotency-key']!;
      const id = rembourses.get(cle) ?? `re_${rembourses.size + 1}`;
      rembourses.set(cle, id);
      return { ok: true, json: async () => ({ id, amount: Number(new URLSearchParams(init.body).get('amount')), status: 'succeeded' }) };
    }
    return { ok: true, json: async () => ({ id: `cs_${appels.length}`, url: 'https://checkout.stripe.test/' }) };
  };
  const courriels: { a: string; texte: string }[] = [];
  const d = (): DependancesDeLaVente & DependancesDuRemboursement => ({
    rpc, leProjet: async () => ({ lu: true, valeur: { proprietaire: PROPRIO, appJson: JSON.stringify(M) } }),
    leCompte: async () => ({ cle: 'sk_test_x', compte: 'acct_proprio1' }), secretDuWebhook: 'whsec_x', stripe, journal: () => {},
    courrier: async (m) => { courriels.push(m); return true; },
  });
  const ACHETEUR = { nom: 'Ada Lovelace', courriel: 'ada@exemple.fr', adresse: { line1: '1 rue', postal_code: '75001', city: 'Paris', country: 'FR' } };
  /** Une commande ouverte puis payée par le webhook signé : son identifiant. */
  const commanderEtPayer = async (lignes: { table: string; id: string; quantite: number }[], session: string): Promise<string> => {
    const avant = appels.length;
    const o = await ouvrirLaVente(d(), P, { lignes, acheteur: ACHETEUR }, null, 'https://vavi.test');
    expect(o.statut).toBe(200);
    const commande = String(new URLSearchParams(appels[avant]!.body).get('metadata[vavi_commande]'));
    const montant = Number(pg.admin(`select vente_montant_centimes from ${S}.commande where id = '${commande}';`));
    const corps = JSON.stringify({ type: 'checkout.session.completed', account: 'acct_proprio1', data: { object: { id: session, payment_status: 'paid', amount_total: montant, currency: 'eur',
      customer_details: { email: 'ada@exemple.fr', name: 'Ada' }, metadata: { vavi_projet: P, vavi_commande: commande, vavi_montant: String(montant), vavi_devise: 'EUR' } } } });
    const t = Math.floor(Date.now() / 1000);
    expect((await confirmerLaVente(d(), corps, `t=${t},v1=${createHmac('sha256', 'whsec_x').update(`${t}.${corps}`).digest('hex')}`)).corps).toMatchObject({ recu: true });
    return commande;
  };

  beforeAll(() => {
    pg = demarrer('vavi-le-remboursement', 55783);
    pg.admin(`insert into auth.users (id, email, email_confirmed_at) values ('${PROPRIO}', 'moi@a.fr', now());\ncreate schema ${S};`);
    for (const g of sqlDeLaBase(M, { schema: S, proprietaire: PROPRIO })) pg.admin(`begin;\nset search_path to '';\n${g.sql}\ncommit;`);
    pg.admin(laMigrationDeLaVente());
    pg.admin(laMigrationDuRemboursement());
    pg.admin(laMigrationDuRemboursement()); // rejouée sans dommage
    ids = { sencha: pg.admin(`insert into ${S}.the (owner_id, nom, prix, stock) values ('${PROPRIO}', 'Sencha', 30, 5) returning id;`),
      illimite: pg.admin(`insert into ${S}.the (owner_id, nom, prix) values ('${PROPRIO}', 'Thé du jour', 10) returning id;`) };
  }, 90_000);
  afterAll(() => pg?.arreter());

  it('INCIDENT — un article au stock vide (illimité) le reste après sa vente ; il ne devient pas épuisé', async () => {
    await commanderEtPayer([{ table: 'the', id: ids.illimite, quantite: 2 }], 'cs_illimite');
    expect(pg.admin(`select coalesce(stock::text, 'vide') from ${S}.the where id = '${ids.illimite}';`)).toBe('vide');
  });

  it('une commande à payer ne se rembourse pas', async () => {
    const avant = appels.length;
    await ouvrirLaVente(d(), P, { lignes: [{ table: 'the', id: ids.sencha, quantite: 1 }], acheteur: ACHETEUR }, null, 'https://vavi.test');
    const commande = String(new URLSearchParams(appels[avant]!.body).get('metadata[vavi_commande]'));
    expect(await rembourserUneCommande(d(), P, { id: commande })).toMatchObject({ statut: 409, corps: { error: expect.stringContaining('pas été payée') } });
  });

  it('en partie, puis le reste entier remis en stock ; jamais au-delà ; l’acheteur prévenu', async () => {
    const commande = await commanderEtPayer([{ table: 'the', id: ids.sencha, quantite: 2 }], 'cs_sencha');
    expect(pg.admin(`select stock from ${S}.the where id = '${ids.sencha}';`)).toBe('3');
    const partiel = await rembourserUneCommande(d(), P, { id: commande, centimes: 1500, motif: 'Un sachet abîmé' });
    expect(partiel).toMatchObject({ statut: 200, corps: { rembourse: 1500, reste: 4500, averti: true } });
    const refund = appels.filter((a) => a.url.endsWith('/v1/refunds')).at(-1)!;
    expect(new URLSearchParams(refund.body).get('payment_intent')).toBe('pi_cs_sencha');
    expect(refund.headers['stripe-account']).toBe('acct_proprio1');
    expect(courriels.at(-1)!.texte).toMatch(/15,00\s€.*\n*[\s\S]*Un sachet abîmé/);
    expect(await rembourserUneCommande(d(), P, { id: commande, centimes: 5000 })).toMatchObject({ statut: 400 });
    expect(await rembourserUneCommande(d(), P, { id: commande, restock: true })).toMatchObject({ statut: 200, corps: { rembourse: 4500, reste: 0, restock: true } });
    expect(pg.admin(`select stock from ${S}.the where id = '${ids.sencha}';`)).toBe('5');
    expect(pg.admin(`select jsonb_array_length(vente_remboursements) || ' ' || etat from ${S}.commande where id = '${commande}';`)).toBe('2 payee');
    expect(await rembourserUneCommande(d(), P, { id: commande })).toMatchObject({ statut: 400, corps: { error: expect.stringContaining('déjà entièrement') } });
  });

  it('un même remboursement Stripe ne s’inscrit qu’une fois ; le navigateur n’appelle pas la fonction', async () => {
    const c = pg.admin(`select id from ${S}.commande where vente_remboursements is not null limit 1;`);
    pg.service(`select public.app_rembourser_une_commande('${S}', '${c}', 're_1', 1500, null);`);
    expect(pg.admin(`select jsonb_array_length(vente_remboursements) from ${S}.commande where id = '${c}';`)).toBe('2');
    expect(pg.comme(null, `select public.app_rembourser_une_commande('${S}', '${c}', 're_x', 1, null);`).ok).toBe(false);
  });
});
