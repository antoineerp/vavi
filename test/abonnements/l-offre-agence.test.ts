/**
 * L'offre Agence (Antoine, 30/11 : des freelances qui refacturent vavi à leurs clients) : 10 projets, toutes natures, à la
 * grille (modifiable dans /admin) ; sa migration est celle que sa source écrit ; sur un PostgreSQL réel, la base refusait
 * « agence » avant elle et l'accepte après (abonnement, offert, tarif), rejouée sans dommage.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLES_DE_LA_GRILLE, laGrille, lePeutPublier, leMontant, OFFRES } from '@/lib/abonnements/les-offres';
import { CHEMIN_DE_LA_MIGRATION_DE_L_OFFRE_AGENCE, laMigrationDeLOffreAgence, laMigrationDesAbonnements } from '@/lib/abonnements/le-sql-des-abonnements';
import { laMigrationDesProjets, laMigrationDeLaMiseEnLigne } from '@/lib/projets/le-sql-des-projets';
import { demarrer, POSTGRES_PRESENT, type UnPostgres } from '../aides/un-postgres';

const MOI = 'aaaaaaaa-0000-4000-8000-00000000000a';

describe('l’offre Agence', () => {
  it('sa migration est exactement celle que sa source écrit', () => {
    expect(readFileSync(join(__dirname, '../..', CHEMIN_DE_LA_MIGRATION_DE_L_OFFRE_AGENCE), 'utf8')).toBe(laMigrationDeLOffreAgence());
  });
  it('10 projets de toute nature, au prix de la grille, changé par l’administrateur', () => {
    expect(OFFRES.agence).toMatchObject({ projets: 10, natures: null });
    const actif = { etat: 'actif' as const, offre: 'agence' as const, projets: 10, jusquAu: null, resilieALaFin: false };
    expect(lePeutPublier(actif, 'app', 9)).toEqual({ permis: true });
    expect(lePeutPublier(actif, 'boutique', 10)).toMatchObject({ permis: false, pourquoi: 'quota' });
    expect(CLES_DE_LA_GRILLE).toContain('agence');
    expect(leMontant('agence', 2, laGrille({ agence: 24900 }))).toBe(24900 + 2 * 1500);
  });
});

describe.runIf(POSTGRES_PRESENT)('l’offre Agence, sur un PostgreSQL réel', () => {
  let pg: UnPostgres;
  beforeAll(() => {
    pg = demarrer('vavi-l-offre-agence', 55881);
    pg.admin(`insert into auth.users (id, email, email_confirmed_at) values ('${MOI}', 'moi@a.fr', now());`);
    pg.admin(laMigrationDesProjets()); pg.admin(laMigrationDeLaMiseEnLigne()); pg.admin(laMigrationDesAbonnements());
  }, 90_000);
  afterAll(() => pg?.arreter());
  it('refusée avant sa migration, acceptée après, rejouée sans dommage', () => {
    const tarif = `insert into public.vavi_tarifs (cle, centimes) values ('agence', 19900) on conflict (cle) do update set centimes = excluded.centimes;`;
    expect(pg.service(tarif).ok).toBe(false);
    pg.admin(laMigrationDeLOffreAgence()); pg.admin(laMigrationDeLOffreAgence());
    expect(pg.service(tarif).ok).toBe(true);
    expect(pg.service(`insert into public.vavi_offerts (compte, offre, jusqu_au) values ('${MOI}', 'agence', now() + interval '30 days');`).ok).toBe(true);
    expect(pg.service(`select public.vavi_abonnement_recu('${MOI}', 'agence', 0, 'active', now() + interval '30 days', false, 'cus_ABCDEF1', 'sub_AGENCE001', 100, 19900);`).ok).toBe(true);
    expect(pg.admin(`select offre from public.vavi_abonnements where compte = '${MOI}';`).trim()).toBe('agence');
    expect(pg.service(`insert into public.vavi_offerts (compte, offre, jusqu_au) values ('${MOI}', 'autre', now()) on conflict (compte) do update set offre = excluded.offre;`).ok).toBe(false);
  });
});
