/**
 * LES COMPTES RELIÉS PAR CHAQUE UTILISATEUR (Antoine, 28/11), sur PostgreSQL réel, avec toutes les migrations du dépôt :
 *  - une ligne par (projet, compte, connecteur) ; seule la plateforme (service_role) la lit ou l'écrit, jamais un navigateur ;
 *  - un compte effacé (d'une app, ou de Supabase) emporte ses accès reliés ; un projet effacé, tous ceux du projet.
 * ⚠️ ROUGE AVANT : la table n'existait pas.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { appliquer, lesMigrationsDuDepot } from '@/scripts/appliquer-les-migrations';
import { demarrer, POSTGRES_PRESENT, type UnPostgres } from '../aides/un-postgres';

const PROPRIO = '00000000-0000-4000-8000-0000000000aa';
const ANNE = '00000000-0000-4000-8000-0000000000a1';
const BOB = '00000000-0000-4000-8000-0000000000b2';
const P = '00000000-0000-4000-8000-00000000cafe';

describe.runIf(POSTGRES_PRESENT)('les comptes reliés, sur une base réelle', () => {
  let pg: UnPostgres;
  beforeAll(() => {
    pg = demarrer('vavi-comptes-relies', 55931);
    const b = appliquer(pg.admin, lesMigrationsDuDepot());
    if (!b.ok) throw new Error(`${b.arret} : ${b.pourquoi}`);
    pg.admin(`insert into auth.users (id, email) values ('${PROPRIO}', 'p@a.fr'), ('${BOB}', 'bob@a.fr');
      insert into public.vavi_projets (id, proprietaire, nom) values ('${P}', '${PROPRIO}', 'Tri des mails');
      insert into public.vavi_comptes_d_app (id, schema_de_l_app, email) values ('${ANNE}', 'app_tri', 'anne@a.fr');`);
  });
  afterAll(() => pg?.arreter());

  it('la plateforme écrit et lit ; un navigateur, ni l’un ni l’autre', () => {
    expect(pg.service(`insert into public.vavi_comptes_relies (projet, compte, nom, valeur) values ('${P}', '${ANNE}', 'gmail', 'vavi.a'), ('${P}', '${BOB}', 'gmail', 'vavi.b');`).ok).toBe(true);
    expect(pg.service(`select count(*) from public.vavi_comptes_relies where projet = '${P}';`).sortie).toBe('2');
    expect(pg.comme(ANNE, 'select count(*) from public.vavi_comptes_relies;').ok).toBe(false);
    expect(pg.comme(null, 'select count(*) from public.vavi_comptes_relies;').ok).toBe(false);
  });
  it('un nom de connecteur mal formé est refusé ; une seule ligne par compte et par connecteur', () => {
    expect(pg.service(`insert into public.vavi_comptes_relies (projet, compte, nom, valeur) values ('${P}', '${ANNE}', 'Gmail!', 'x');`).ok).toBe(false);
    expect(pg.service(`insert into public.vavi_comptes_relies (projet, compte, nom, valeur) values ('${P}', '${ANNE}', 'gmail', 'x');`).ok).toBe(false);
  });
  it('le compte effacé emporte ses accès, d’une app ou de Supabase', () => {
    pg.admin(`delete from public.vavi_comptes_d_app where id = '${ANNE}';`);
    expect(pg.admin(`select string_agg(compte::text, ',') from public.vavi_comptes_relies;`)).toBe(BOB);
    pg.admin(`delete from auth.users where id = '${BOB}';`);
    expect(pg.admin('select count(*) from public.vavi_comptes_relies;')).toBe('0');
  });
  it('le projet effacé emporte tous les accès de ses utilisateurs', () => {
    pg.service(`insert into public.vavi_comptes_relies (projet, compte, nom, valeur) values ('${P}', '${PROPRIO}', 'gmail', 'vavi.p');`);
    pg.admin(`delete from public.vavi_projets where id = '${P}';`);
    expect(pg.admin('select count(*) from public.vavi_comptes_relies;')).toBe('0');
  });
});
