/**
 * Les branchements de Claude liés à un projet (06/12), sur un PostgreSQL réel : la table n'est lue que par la clé de
 * service (ni un compte, ni anonyme), un branchement part avec son projet, et la mémoire du projet tient 12 000 signes.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { laMigrationDesNotes, laMigrationDesProjets } from '@/lib/projets/le-sql-des-projets';
import { laMigrationDesBranchements } from '@/lib/mcp/la-portee';
import { demarrer, POSTGRES_PRESENT, type UnPostgres } from '../aides/un-postgres';

const MOI = 'aaaaaaaa-0000-4000-8000-00000000000a';
const P = '11111111-2222-4333-8444-555555555555';
const B = '99999999-2222-4333-8444-555555555555';

describe.runIf(POSTGRES_PRESENT)('les branchements liés, sur un PostgreSQL réel', () => {
  let pg: UnPostgres;
  beforeAll(() => {
    pg = demarrer('vavi-les-branchements', 55951);
    pg.admin(`insert into auth.users (id, email, email_confirmed_at) values ('${MOI}', 'moi@a.fr', now());`);
    pg.admin(laMigrationDesProjets());
    pg.admin(laMigrationDesNotes());
    pg.admin(laMigrationDesBranchements());
    pg.admin(laMigrationDesBranchements()); // rejouée sans dommage
    pg.service(`insert into public.vavi_projets (id, proprietaire, nom) values ('${P}', '${MOI}', 'Client A');`);
  }, 60_000);
  afterAll(() => pg?.arreter());

  it('la clé de service seule lit et écrit les branchements', () => {
    expect(pg.service(`insert into public.vavi_branchements (attache, compte, projet) values ('${B}', '${MOI}', '${P}');`).ok).toBe(true);
    expect(pg.comme(MOI, `select count(*) from public.vavi_branchements;`).ok).toBe(false);
  });

  it('un branchement part avec son projet', () => {
    pg.service(`delete from public.vavi_projets where id = '${P}';`);
    expect(pg.service(`select count(*) from public.vavi_branchements where attache = '${B}';`).sortie).toBe('0');
  });

  it('la mémoire du projet tient 12 000 signes, pas un de plus', () => {
    pg.service(`insert into public.vavi_projets (id, proprietaire, nom) values ('${P}', '${MOI}', 'Client A');`);
    expect(pg.service(`update public.vavi_projets set notes = repeat('a', 12000) where id = '${P}';`).ok).toBe(true);
    expect(pg.service(`update public.vavi_projets set notes = repeat('a', 12001) where id = '${P}';`).ok).toBe(false);
  });
});
