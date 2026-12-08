/**
 * SANS ENGAGEMENT (Antoine, 08/12 : « sans engagement de durée, résiliable à tout moment ») — remplace l'engagement d'un
 * an du 27/11 :
 *   · « Résilier » arrête toujours à la fin du mois payé (`cancel_at_period_end`), même pour un abonné qui avait un terme ;
 *   · la page de paiement le dit ;
 *   · la base n'écrit plus de terme, et la migration efface celui déjà noté.
 * ⚠️ ROUGE AVANT (3af1575) : un abonnement neuf recevait un an d'engagement, « Résilier » posait `cancel_at` au terme, la
 * page de paiement disait « Engagement de 12 mois ».
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { lEtat, GRILLE_DU_CODE, type Abonnement } from '@/lib/abonnements/les-offres';
import { ouvrirLePaiement } from '@/lib/abonnements/stripe-billing';
import { resilierLAbonnement, type DependancesDesAbonnements } from '@/lib/abonnements/l-abonnement';
import { laMigrationDesProjets, laMigrationDeLaMiseEnLigne } from '@/lib/projets/le-sql-des-projets';
import { laMigrationDesAbonnements, laMigrationSansEngagement } from '@/lib/abonnements/le-sql-des-abonnements';
import { demarrer, POSTGRES_PRESENT, type UnPostgres } from '../aides/un-postgres';

const COMPTE = 'aaaaaaaa-0000-4000-8000-00000000000a';
const JOUR = 24 * 60 * 60 * 1000;
const T = Date.parse('2026-12-08T12:00:00Z');
const ab = (x: Partial<Abonnement> = {}): Abonnement => ({ offre: 'site', projetsEnPlus: 0, statut: 'active', finDePeriode: new Date(T + 20 * JOUR).toISOString(), impayeDepuis: null, resilieALaFin: false, ...x });

describe('sans engagement, pur', () => {
  it('« Résilier » arrête à la fin du mois payé, même avec un ancien terme en base', async () => {
    const appels: { url: string; body?: string }[] = [];
    const d = { cle: 'sk_test_vavi', maintenant: T, journal: () => {},
      stripe: async (url: string, init: { body?: string }) => { appels.push({ url, body: init.body }); return { ok: true, json: async () => ({}) }; },
      lAbonnement: async () => ({ lu: true, valeur: { ...ab(), engageJusquAu: new Date(T + 200 * JOUR).toISOString(), client: 'cus_ABCDEF1', abonnement: 'sub_ABCDEF1' } }),
    } as unknown as DependancesDesAbonnements;
    expect(await resilierLAbonnement(d, COMPTE)).toEqual({ fait: true });
    expect(appels.map((a) => a.body)).toEqual(['cancel_at_period_end=true']);
  });
  it('l’état d’un abonnement actif ne porte aucun terme', () => {
    expect(lEtat({ ...ab(), engageJusquAu: new Date(T + 200 * JOUR).toISOString() } as Abonnement, T)).not.toHaveProperty('engageJusquAu');
  });
  it('la page de paiement dit « sans engagement »', async () => {
    const corps: string[] = [];
    for (const langue of ['fr', 'en'] as const) {
      await ouvrirLePaiement(async (_u, init) => { corps.push(String(init.body)); return { ok: true, json: async () => ({ url: 'https://checkout.stripe.com/x' }) }; }, 'sk',
        { compte: COMPTE, courriel: null, client: null, offre: 'site', projetsEnPlus: 0, langue, retourOk: 'https://v/ok', retourAnnule: 'https://v', grille: GRILLE_DU_CODE, coupon: null });
    }
    const [fr, en] = corps.map((c) => new URLSearchParams(c).get('custom_text[submit][message]') ?? '');
    expect(fr).toMatch(/Sans engagement de durée.*résiliable à tout moment/);
    expect(en).toMatch(/No minimum term.*cancel at any time/);
    expect(`${fr} ${en}`).not.toMatch(/12|Engagement de|commitment|reconduit|renewed tacitly/);
  });
});

describe.runIf(POSTGRES_PRESENT)('sans engagement, dans la base', () => {
  let pg: UnPostgres;
  const recu = (statut: string, abonnement: string, le: number, offre = 'site') =>
    pg.service(`select public.vavi_abonnement_recu('${COMPTE}', '${offre}', 0, '${statut}', now() + interval '30 days', false, 'cus_ABCDEF1', '${abonnement}', ${le}, 900);`);
  const terme = () => pg.admin(`select coalesce(engage_jusqu_au::text, 'aucun') from public.vavi_abonnements where compte = '${COMPTE}';`);
  beforeAll(() => {
    pg = demarrer('vavi-sans-engagement', 55842);
    pg.admin(`insert into auth.users (id, email, email_confirmed_at) values ('${COMPTE}', 'moi@a.fr', now());`);
    pg.admin(laMigrationDesProjets());
    pg.admin(laMigrationDeLaMiseEnLigne());
    pg.admin(laMigrationDesAbonnements());
  }, 90_000);
  afterAll(() => pg?.arreter());

  it('un abonnement neuf, puis un changement d’offre : aucun terme', () => {
    recu('active', 'sub_UN0000001', 100);
    expect(terme()).toBe('aucun');
    recu('active', 'sub_DEUX00001', 110, 'pro');
    expect(terme()).toBe('aucun');
  });
  it('la migration efface le terme d’un abonné engagé avant le 08/12, et se rejoue', () => {
    pg.admin(`update public.vavi_abonnements set engage_jusqu_au = now() + interval '200 days' where compte = '${COMPTE}';`);
    pg.admin(laMigrationSansEngagement());
    expect(terme()).toBe('aucun');
    pg.admin(laMigrationSansEngagement());
    expect(terme()).toBe('aucun');
  });
});
