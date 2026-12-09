/**
 * LES AVIS D'ACHETEURS VÉRIFIÉS (Antoine, 09/12 : combler les manques face à Shopify ; des avis vérifiés, jamais inventés),
 * sur un PostgreSQL réel, Stripe et le courrier joués : seul l'acheteur d'une commande payée note, par son jeton, ce qu'il a
 * acheté (une variante note son article) ; le site lit les avis publiés, la moyenne, et combien sont masqués ; la boutique
 * masque avec un motif sans rien réécrire ; UNE invitation par commande, une semaine après le paiement.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sqlDeLaBase } from '@/lib/backend/pipeline/la-base';
import { schemaDuProjet } from '@/lib/relais/le-schema-d-une-app';
import { laMigrationDeLaVente, laMigrationDuRemboursement } from '@/lib/vente/le-sql-de-la-vente';
import { confirmerLaVente, ouvrirLaVente, type DependancesDeLaVente } from '@/lib/vente/la-vente';
import { CHEMIN_DE_LA_MIGRATION_DES_AVIS, deposerUnAvis, inviterAuxAvis, laMigrationDesAvis, laPageDesAvis, lAdresseDesAvis, leCourrielDeLInvitation, leNomPublie, lireLesAvis, masquerUnAvis } from '@/lib/vente/les-avis';
import { unManifeste } from '../aides/un-manifeste';
import { demarrer, POSTGRES_PRESENT, type UnPostgres } from '../aides/un-postgres';

const P = '4d5e6f7a-8b9c-4d0e-8f1a-2b3c4d5e6f70';
const S = schemaDuProjet(P)!;
const PROPRIO = 'aaaaaaaa-0000-4000-8000-00000000000a';
const leManifeste = (avis: boolean) => unManifeste({ nature: 'boutique', nom: 'Vélos Rhône', fonctions: { panier: true },
  roles: [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }],
  tables: [
    { nom: 'velo', libelle: 'Vélos', appartenance: 'publique', lecture: ['visiteur', 'gerant'], ecriture: ['gerant'],
      champs: [{ nom: 'nom', libelle: 'Nom', type: 'texte', obligatoire: true }, { nom: 'prix', libelle: 'Prix', type: 'montant', obligatoire: true }],
      vente: { prix: 'prix', libelle: 'nom' } },
    { nom: 'couleur', libelle: 'Couleur', appartenance: 'rattachee', parent: 'velo', lecture: ['visiteur', 'gerant'], ecriture: ['gerant'],
      champs: [{ nom: 'nom', libelle: 'Couleur', type: 'texte', obligatoire: true }, { nom: 'prix', libelle: 'Prix', type: 'montant' }],
      vente: { prix: 'prix', libelle: 'nom' } },
  ],
  vente: { pays: 'FR', devise: 'EUR', livraison: { pays: ['FR'], prix: 0 }, avis } });

describe('les avis, en fonctions pures', () => {
  it('le nom publié : le prénom et l’initiale du nom, rien de plus', () => {
    expect(leNomPublie('Ada Lovelace')).toBe('Ada L.');
    expect(leNomPublie('  ada  king lovelace ')).toBe('ada L.');
    expect(leNomPublie('Ada')).toBe('Ada');
    expect(leNomPublie(null)).toBe('');
  });
  it('l’invitation dit ce qui a été acheté, une fois chaque article, le lien et pourquoi elle arrive', () => {
    const c = leCourrielDeLInvitation({ nom: 'Ada Lovelace', lignes: [{ libelle: 'Rando — Rouge' }, { libelle: 'Rando — Rouge' }, { libelle: 'Casque' }] },
      { nom: 'Vélos Rhône', langue: 'fr' }, lAdresseDesAvis(P, 'c', 'j'));
    expect(c.sujet).toBe('Votre avis sur votre commande chez Vélos Rhône');
    expect(c.texte).toMatch(/Bonjour Ada,[\s\S]*- Rando — Rouge\n- Casque\n[\s\S]*https:\/\/www\.vavi\.dev\/api\/pay\/4d5e6f7a[^\s]*\/donner-mon-avis\?commande=c&jeton=j[\s\S]*unique/);
  });
  it('sa migration est exactement celle que sa source écrit', () => {
    expect(readFileSync(join(__dirname, '../..', CHEMIN_DE_LA_MIGRATION_DES_AVIS), 'utf8')).toBe(laMigrationDesAvis());
  });
});

const litteral = (v: unknown): string => {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  const q = (t: string) => `'${t.replace(/'/g, "''")}'`;
  if (typeof v === 'string') return q(v);
  if (Array.isArray(v) && v.every((x) => typeof x === 'string')) return `ARRAY[${v.map((x) => q(x)).join(', ')}]::text[]`;
  return `${q(JSON.stringify(v))}::jsonb`;
};
const EN_TABLE = new Set(['app_articles_a_vendre', 'app_remise_du_code', 'app_les_variantes', 'app_les_avis', 'app_avis_a_demander']);

describe.runIf(POSTGRES_PRESENT)('les avis d’acheteurs vérifiés, sur un PostgreSQL réel', () => {
  let pg: UnPostgres;
  let velo: string, rouge: string, casque: string;
  let avis = true;
  const rpc: DependancesDeLaVente['rpc'] = async (fonction, args) => {
    const appel = `public.${fonction}(${Object.entries(args).map(([k, v]) => `${k} => ${litteral(v)}`).join(', ')})`;
    const r = pg.service(`${EN_TABLE.has(fonction) ? `select coalesce(json_agg(r), '[]') from ${appel} r;` : `select to_jsonb(${appel});`}`);
    if (!r.ok) return { data: null, error: { message: r.sortie } };
    return { data: r.sortie === '' ? null : JSON.parse(r.sortie), error: null };
  };
  const appels: string[] = [];
  const courriels: { a: string; sujet: string; texte: string }[] = [];
  const d = () => ({
    rpc, leProjet: async () => ({ lu: true as const, valeur: { proprietaire: PROPRIO, appJson: JSON.stringify(leManifeste(avis)) } }),
    leCompte: async () => ({ cle: 'sk_test_x', compte: 'acct_proprio1' }), secretDuWebhook: 'whsec_x',
    stripe: (async (_u: string, init: { body?: string }) => { appels.push(init.body ?? ''); return { ok: true, json: async () => ({ id: `cs_${appels.length}`, url: 'https://checkout.stripe.test/' }) }; }) as DependancesDeLaVente['stripe'],
    clePublique: null, journal: (l: string) => { if (process.env.JOURNAL) console.log(l); }, courrier: async (m: { a: string; sujet: string; texte: string }) => { courriels.push(m); return true; },
  }) as DependancesDeLaVente & { courrier: (m: { a: string; sujet: string; texte: string }) => Promise<boolean> };
  /** Une commande ouverte, payée par le webhook signé si `payer` : son identifiant et son jeton. */
  const commander = async (lignes: { table: string; id: string; quantite: number }[], payer: boolean): Promise<{ id: string; jeton: string }> => {
    const avant = appels.length;
    const o = await ouvrirLaVente(d(), P, { lignes, acheteur: { nom: 'Ada Lovelace', courriel: 'ada@exemple.fr', adresse: { line1: '1 rue', postal_code: '69001', city: 'Lyon', country: 'FR' } } }, null, 'https://vavi.test');
    expect(o.statut).toBe(200);
    const id = String(new URLSearchParams(appels[avant]).get('metadata[vavi_commande]'));
    if (payer) {
      const montant = Number(pg.admin(`select vente_montant_centimes from ${S}.commande where id = '${id}';`));
      const corps = JSON.stringify({ type: 'checkout.session.completed', account: 'acct_proprio1', data: { object: { id: `cs_paye_${id}`, payment_status: 'paid', amount_total: montant, currency: 'eur',
        customer_details: { email: 'ada@exemple.fr', name: 'Ada' }, metadata: { vavi_projet: P, vavi_commande: id, vavi_montant: String(montant), vavi_devise: 'EUR' } } } });
      const t = Math.floor(Date.now() / 1000);
      expect((await confirmerLaVente(d(), corps, `t=${t},v1=${createHmac('sha256', 'whsec_x').update(`${t}.${corps}`).digest('hex')}`)).corps).toMatchObject({ recu: true });
    }
    return { id, jeton: pg.admin(`select coalesce(vente_jeton, '') from ${S}.commande where id = '${id}';`) };
  };
  const vieillir = (id: string, jours: number) => pg.admin(`update ${S}.commande set created_at = now() - interval '${jours} days' where id = '${id}';`);
  let payee: { id: string; jeton: string };

  beforeAll(async () => {
    pg = demarrer('vavi-les-avis', 55785);
    pg.admin(`insert into auth.users (id, email, email_confirmed_at) values ('${PROPRIO}', 'moi@a.fr', now());\ncreate schema ${S};\ncreate table public.vavi_projets (id uuid primary key);\ninsert into public.vavi_projets values ('${P}');\ngrant select on public.vavi_projets to service_role;`);
    for (const g of sqlDeLaBase(leManifeste(true), { schema: S, proprietaire: PROPRIO })) pg.admin(`begin;\nset search_path to '';\n${g.sql}\ncommit;`);
    pg.admin(laMigrationDeLaVente());
    pg.admin(laMigrationDuRemboursement());
    pg.admin(laMigrationDesAvis());
    pg.admin(laMigrationDesAvis()); // rejouée sans dommage
    velo = pg.admin(`insert into ${S}.velo (owner_id, nom, prix) values ('${PROPRIO}', 'Rando', 900) returning id;`);
    casque = pg.admin(`insert into ${S}.velo (owner_id, nom, prix) values ('${PROPRIO}', 'Casque', 60) returning id;`);
    rouge = pg.admin(`insert into ${S}.couleur (owner_id, velo_id, nom) values ('${PROPRIO}', '${velo}', 'Rouge') returning id;`);
    payee = await commander([{ table: 'couleur', id: rouge, quantite: 1 }, { table: 'velo', id: casque, quantite: 1 }], true);
  }, 90_000);
  afterAll(() => pg?.arreter());

  it('la page de la commande payée, à son jeton seulement : une note par article, la variante notant son article', async () => {
    expect(payee.jeton.length).toBeGreaterThanOrEqual(32);
    expect(await laPageDesAvis(d(), P, payee.id, '0'.repeat(payee.jeton.length), null)).toBeNull();
    const html = (await laPageDesAvis(d(), P, payee.id, payee.jeton, null))!;
    expect(html).toContain('Rando — Rouge');
    expect(html).toContain('Casque');
    expect(html.match(/<form method="post">/g)).toHaveLength(2);
    const aPayer = await commander([{ table: 'velo', id: casque, quantite: 1 }], false);
    expect(await laPageDesAvis(d(), P, aPayer.id, payee.jeton, null)).toBeNull();
  });

  it('seul l’acheteur payé publie ; le site lit l’avis sur l’article, le prénom et l’initiale, ce qui a été acheté', async () => {
    const champs = { commande: payee.id, jeton: payee.jeton, table: 'couleur', id: rouge, note: '5', texte: 'Léger et solide.' };
    expect(await deposerUnAvis(d(), P, { ...champs, note: '0' })).toBe('refus');
    expect(await deposerUnAvis(d(), P, { ...champs, jeton: 'x'.repeat(64) })).toBeNull();
    expect(await deposerUnAvis(d(), P, { ...champs, id: casque, table: 'velo', note: '4', texte: '' })).toBe('merci');
    expect(await deposerUnAvis(d(), P, champs)).toBe('merci');
    expect(await deposerUnAvis(d(), P, { ...champs, note: '4', texte: 'Léger, solide, un peu cher.' })).toBe('merci'); // le dernier remplace
    const lus = await lireLesAvis(d(), P, { table: 'velo', id: velo });
    expect(lus).toEqual({ statut: 200, corps: { nombre: 1, moyenne: 4, masques: 0, avis: [expect.objectContaining({ note: 4, texte: 'Léger, solide, un peu cher.', nom: 'Ada L.', achat: 'Rando — Rouge' })] } });
    expect((await lireLesAvis(d(), P, { table: 'velo', id: casque })).corps).toMatchObject({ nombre: 1, moyenne: 4 });
    // La base refuse un avis sans commande payée, même appelée directement.
    expect(pg.service(`select public.app_deposer_un_avis('${S}', '${payee.id}', '${'y'.repeat(64)}', 'velo', '${casque}', '{"table":"velo","id":"${casque}","note":1}'::jsonb);`).sortie).toBe('f');
  });

  it('la boutique masque avec un motif, jamais ne réécrit ; le site dit combien sont masqués ; remontré, il revient', async () => {
    expect(await masquerUnAvis(d(), P, { commande: payee.id, table: 'velo', id: velo, motif: 'hors sujet' })).toBe(true);
    expect((await lireLesAvis(d(), P, { table: 'velo', id: velo })).corps).toEqual({ nombre: 0, moyenne: null, masques: 1, avis: [] });
    expect(await deposerUnAvis(d(), P, { commande: payee.id, jeton: payee.jeton, table: 'couleur', id: rouge, note: '5', texte: 'encore' })).toBe('refus');
    expect(pg.admin(`select vente_avis -> 'avis' -> 1 ->> 'texte' from ${S}.commande where id = '${payee.id}';`)).toBe('Léger, solide, un peu cher.');
    expect(await masquerUnAvis(d(), P, { commande: payee.id, table: 'velo', id: velo, motif: null })).toBe(true);
    expect((await lireLesAvis(d(), P, { table: 'velo', id: velo })).corps).toMatchObject({ nombre: 1, masques: 0 });
  });

  it('une invitation par commande payée, une semaine après ; jamais deux ; une boutique sans avis n’invite pas', async () => {
    expect(await inviterAuxAvis(d())).toEqual({ envoyees: 0, ratees: 0, closes: 0 }); // trop tôt
    vieillir(payee.id, 8);
    expect(await inviterAuxAvis(d())).toEqual({ envoyees: 1, ratees: 0, closes: 0 });
    expect(courriels.at(-1)).toMatchObject({ a: 'ada@exemple.fr', sujet: 'Votre avis sur votre commande chez Vélos Rhône' });
    expect(courriels.at(-1)!.texte).toContain(`/donner-mon-avis?commande=${payee.id}&jeton=${payee.jeton}`);
    expect(await inviterAuxAvis(d())).toEqual({ envoyees: 0, ratees: 0, closes: 0 });
    const autre = await commander([{ table: 'velo', id: casque, quantite: 1 }], true);
    vieillir(autre.id, 8);
    avis = false;
    expect(await inviterAuxAvis(d())).toEqual({ envoyees: 0, ratees: 0, closes: 1 });
    expect((await lireLesAvis(d(), P, { table: 'velo', id: casque })).corps).toMatchObject({ nombre: 0 });
    avis = true;
    expect(await inviterAuxAvis(d())).toEqual({ envoyees: 0, ratees: 0, closes: 0 });
  });

  it('le navigateur n’appelle aucune de ces fonctions', () => {
    expect(pg.comme(null, `select * from public.app_les_avis('${S}', 'velo', '${velo}');`).ok).toBe(false);
    expect(pg.comme(null, 'select * from public.app_avis_a_demander(0, 30);').ok).toBe(false);
  });
});
