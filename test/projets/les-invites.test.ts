/**
 * Inviter son client dans un projet (Antoine, 30/11 : des freelances qui livrent un site) : la migration est celle que sa
 * source écrit ; l'adresse se lit en minuscules ou se refuse ; sur un PostgreSQL réel, la plateforme seule lit et écrit les
 * invités, une adresse mal formée est refusée par la base, le projet effacé emporte ses invités, et le navigateur n'y
 * touche pas.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHEMIN_DE_LA_MIGRATION_DES_DROITS_DE_GESTION, CHEMIN_DE_LA_MIGRATION_DES_DROITS_DES_INVITES, CHEMIN_DE_LA_MIGRATION_DES_DROITS_ELARGIS, CHEMIN_DE_LA_MIGRATION_DES_INVITES, lAdresseDeLInvite, laMigrationDesDroitsDeGestion, laMigrationDesDroitsDesInvites, laMigrationDuDroitDesPaiements, CHEMIN_DE_LA_MIGRATION_DU_DROIT_DES_PAIEMENTS, laMigrationDesDroitsElargis, laMigrationDesInvites } from '@/lib/projets/les-invites';
import { laMigrationDesProjets, laMigrationDeLaMiseEnLigne } from '@/lib/projets/le-sql-des-projets';
import { laMigrationDeLaCorbeille } from '@/lib/projets/la-corbeille';
import { demarrer, POSTGRES_PRESENT, type UnPostgres } from '../aides/un-postgres';

const MOI = 'aaaaaaaa-0000-4000-8000-00000000000a';
const CLIENT = 'cccccccc-0000-4000-8000-00000000000c';
const P = '11111111-2222-4333-8444-555555555555';

describe('les invités d’un projet', () => {
  it('leur migration est exactement celle que sa source écrit (sinon : npx tsx scripts/ecrire-la-migration-du-socle.ts)', () => {
    expect(readFileSync(join(__dirname, '../..', CHEMIN_DE_LA_MIGRATION_DES_INVITES), 'utf8')).toBe(laMigrationDesInvites());
    expect(readFileSync(join(__dirname, '../..', CHEMIN_DE_LA_MIGRATION_DES_DROITS_DES_INVITES), 'utf8')).toBe(laMigrationDesDroitsDesInvites());
    expect(readFileSync(join(__dirname, '../..', CHEMIN_DE_LA_MIGRATION_DES_DROITS_ELARGIS), 'utf8')).toBe(laMigrationDesDroitsElargis());
    expect(readFileSync(join(__dirname, '../..', CHEMIN_DE_LA_MIGRATION_DES_DROITS_DE_GESTION), 'utf8')).toBe(laMigrationDesDroitsDeGestion());
    expect(readFileSync(join(__dirname, '../..', CHEMIN_DE_LA_MIGRATION_DU_DROIT_DES_PAIEMENTS), 'utf8')).toBe(laMigrationDuDroitDesPaiements());
  });
  it('une adresse se lit en minuscules, sans espaces ; ce qui n’en est pas une est refusé', () => {
    expect(lAdresseDeLInvite('  Claire@Boulangerie.FR ')).toBe('claire@boulangerie.fr');
    for (const x of ['', 'claire', 'claire@', '@b.fr', 'a b@c.fr', null, `${'a'.repeat(250)}@b.fr`]) expect(lAdresseDeLInvite(x)).toBeNull();
  });
});

describe.runIf(POSTGRES_PRESENT)('les invités, sur un PostgreSQL réel', () => {
  let pg: UnPostgres;
  beforeAll(() => {
    pg = demarrer('vavi-les-invites', 55880);
    pg.admin(`insert into auth.users (id, email, email_confirmed_at) values ('${MOI}', 'moi@a.fr', now()), ('${CLIENT}', 'claire@boulangerie.fr', now());`);
    pg.admin(laMigrationDesProjets()); pg.admin(laMigrationDeLaMiseEnLigne()); pg.admin(laMigrationDeLaCorbeille());
    pg.admin(laMigrationDesInvites()); pg.admin(laMigrationDesInvites()); // rejouée sans dommage
    pg.admin(laMigrationDesDroitsDesInvites()); pg.admin(laMigrationDesDroitsDesInvites());
    pg.service(`insert into public.vavi_projets (id, proprietaire, nom) values ('${P}', '${MOI}', 'La boulangerie');`);
  }, 90_000);
  afterAll(() => pg?.arreter());
  it('la plateforme invite et lit ; la base refuse une adresse mal formée ou en majuscules', () => {
    expect(pg.service(`insert into public.vavi_invites (projet, courriel) values ('${P}', 'claire@boulangerie.fr');`).ok).toBe(true);
    expect(pg.service(`select courriel from public.vavi_invites where projet = '${P}';`).sortie.trim()).toBe('claire@boulangerie.fr');
    expect(pg.service(`insert into public.vavi_invites (projet, courriel) values ('${P}', 'Claire@B.fr');`).ok).toBe(false);
    expect(pg.service(`insert into public.vavi_invites (projet, courriel) values ('${P}', 'pas une adresse');`).ok).toBe(false);
  });
  it('un invité voit le contenu par défaut ; ses droits ne sont que ceux de la liste (30/11)', () => {
    expect(pg.service(`select droits from public.vavi_invites where projet = '${P}' and courriel = 'claire@boulangerie.fr';`).sortie.trim()).toBe('{contenu}');
    expect(pg.service(`update public.vavi_invites set droits = '{contenu,visites,publier}' where projet = '${P}';`).ok).toBe(true);
    expect(pg.service(`update public.vavi_invites set droits = '{contenu,secrets}' where projet = '${P}';`).ok).toBe(false);
  });
  it('les droits élargis (07/12) : refusés avant leur migration, permis après ; un inconnu reste refusé', () => {
    expect(pg.service(`update public.vavi_invites set droits = '{contenu,agents,a_valider,cles}' where projet = '${P}';`).ok).toBe(false);
    pg.admin(laMigrationDesDroitsElargis()); pg.admin(laMigrationDesDroitsElargis()); // rejouée sans dommage
    expect(pg.service(`update public.vavi_invites set droits = '{contenu,agents,a_valider,cles}' where projet = '${P}';`).ok).toBe(true);
    expect(pg.service(`update public.vavi_invites set droits = '{contenu,secrets}' where projet = '${P}';`).ok).toBe(false);
  });
  it('les droits de gestion (07/12) : refusés avant leur migration, permis après', () => {
    expect(pg.service(`update public.vavi_invites set droits = '{messages,donnees,commandes,utilisateurs}' where projet = '${P}';`).ok).toBe(false);
    pg.admin(laMigrationDesDroitsDeGestion()); pg.admin(laMigrationDesDroitsDeGestion());
    expect(pg.service(`update public.vavi_invites set droits = '{messages,donnees,commandes,utilisateurs,a_valider}' where projet = '${P}';`).ok).toBe(true);
    expect(pg.service(`update public.vavi_invites set droits = '{contenu,versions}' where projet = '${P}';`).ok).toBe(false);
  });
  it('le droit des paiements (09/12) : refusé avant sa migration, permis après', () => {
    expect(pg.service(`update public.vavi_invites set droits = '{commandes,paiements}' where projet = '${P}';`).ok).toBe(false);
    pg.admin(laMigrationDuDroitDesPaiements()); pg.admin(laMigrationDuDroitDesPaiements());
    expect(pg.service(`update public.vavi_invites set droits = '{commandes,paiements}' where projet = '${P}';`).ok).toBe(true);
    expect(pg.service(`update public.vavi_invites set droits = '{contenu,versions}' where projet = '${P}';`).ok).toBe(false);
  });
  it('ni l’invitée ni le propriétaire, depuis le navigateur, ne lisent ni n’écrivent la table', () => {
    for (const qui of [CLIENT, MOI, null]) {
      expect(pg.comme(qui, `select count(*) from public.vavi_invites;`).ok).toBe(false);
      expect(pg.comme(qui, `insert into public.vavi_invites (projet, courriel) values ('${P}', 'x@y.fr');`).ok).toBe(false);
    }
  });
  it('le projet effacé emporte ses invités', () => {
    pg.service(`delete from public.vavi_projets where id = '${P}';`);
    expect(pg.service(`select count(*) from public.vavi_invites;`).sortie.trim()).toBe('0');
  });
});
