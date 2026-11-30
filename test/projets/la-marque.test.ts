/**
 * La marque blanche d'une agence (Antoine, 30/11) : le nom se lit propre ou se refuse ; il ne se montre qu'avec l'offre
 * Agence en cours ; sa migration est celle que sa source écrit ; sur un PostgreSQL réel, la plateforme seule l'écrit, la
 * base refuse une balise, et le navigateur n'y touche pas.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHEMIN_DE_LA_MIGRATION_DES_MARQUES, laMarqueSeMontre, laMigrationDesMarques, leNomDeLaMarque } from '@/lib/projets/la-marque';
import { demarrer, POSTGRES_PRESENT, type UnPostgres } from '../aides/un-postgres';

const MOI = 'aaaaaaaa-0000-4000-8000-00000000000a';

describe('la marque d’une agence', () => {
  it('sa migration est exactement celle que sa source écrit', () => {
    expect(readFileSync(join(__dirname, '../..', CHEMIN_DE_LA_MIGRATION_DES_MARQUES), 'utf8')).toBe(laMigrationDesMarques());
  });
  it('le nom se lit propre ; vide, trop long ou fait de balises, il est refusé', () => {
    expect(leNomDeLaMarque('  Studio   Martin ')).toBe('Studio Martin');
    expect(leNomDeLaMarque('<script>')).toBe('script');
    for (const x of ['', '   ', 'x'.repeat(61), null]) expect(leNomDeLaMarque(x)).toBeNull();
  });
  it('se montre avec l’offre Agence en cours (payée, en grâce), jamais sans', () => {
    expect(laMarqueSeMontre({ etat: 'actif', offre: 'agence' })).toBe(true);
    expect(laMarqueSeMontre({ etat: 'grace', offre: 'agence' })).toBe(true);
    expect(laMarqueSeMontre({ etat: 'actif', offre: 'pro' })).toBe(false);
    expect(laMarqueSeMontre({ etat: 'suspendu', offre: 'agence' })).toBe(false);
    expect(laMarqueSeMontre({ etat: 'aucun' })).toBe(false);
  });
});

describe.runIf(POSTGRES_PRESENT)('la marque, sur un PostgreSQL réel', () => {
  let pg: UnPostgres;
  beforeAll(() => {
    pg = demarrer('vavi-la-marque', 55882);
    pg.admin(`insert into auth.users (id, email, email_confirmed_at) values ('${MOI}', 'moi@a.fr', now());`);
    pg.admin(laMigrationDesMarques()); pg.admin(laMigrationDesMarques());
  }, 90_000);
  afterAll(() => pg?.arreter());
  it('la plateforme l’écrit ; la base refuse une balise ; le navigateur n’y touche pas', () => {
    expect(pg.service(`insert into public.vavi_marques (compte, nom) values ('${MOI}', 'Studio Martin');`).ok).toBe(true);
    expect(pg.service(`update public.vavi_marques set nom = '<b>x</b>' where compte = '${MOI}';`).ok).toBe(false);
    expect(pg.comme(MOI, `select nom from public.vavi_marques;`).ok).toBe(false);
    expect(pg.comme(MOI, `update public.vavi_marques set nom = 'Autre';`).ok).toBe(false);
  });
});
