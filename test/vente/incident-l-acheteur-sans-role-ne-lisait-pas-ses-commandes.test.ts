/**
 * INCIDENT 04/12 (Antoine, OneBotBike repris dans vavi : « on ne voit pas le bouton de connexion ») : une boutique dont le
 * seul rôle est son propriétaire n'offrait aucun compte à ses acheteurs, et, offert, ce compte (sans rôle déclaré) n'aurait
 * lu aucune de ses commandes : la lecture de `commande` exigeait un rôle de l'app. Qui a commandé relit SES commandes,
 * celles qu'il a passées connecté ou que sa confirmation de courriel lui a rattachées ; jamais celles d'un autre.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sqlDeLaBase } from '@/lib/backend/pipeline/la-base';
import { schemaDuProjet } from '@/lib/relais/le-schema-d-une-app';
import { laMigrationDeLaVente } from '@/lib/vente/le-sql-de-la-vente';
import { laMigrationDesCommandes } from '@/lib/vente/les-commandes';
import { unManifeste } from '../aides/un-manifeste';
import { demarrer, POSTGRES_PRESENT, type UnPostgres } from '../aides/un-postgres';

const P = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
const S = schemaDuProjet(P)!;
const PROPRIO = 'aaaaaaaa-0000-4000-8000-00000000004a';
const ACHETEUR = 'cccccccc-0000-4000-8000-00000000004c';
const AUTRE = 'dddddddd-0000-4000-8000-00000000004d';
const M = unManifeste({ nature: 'boutique', fonctions: { panier: true },
  roles: [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }],
  tables: [{ nom: 'velo', libelle: 'Vélos', appartenance: 'publique', lecture: ['visiteur', 'gerant'], ecriture: ['gerant'],
    champs: [{ nom: 'nom', libelle: 'Nom', type: 'texte', obligatoire: true }, { nom: 'prix', libelle: 'Prix', type: 'montant', obligatoire: true }],
    vente: { prix: 'prix', libelle: 'nom' } }],
  vente: { pays: 'FR', devise: 'EUR', livraison: { pays: ['FR'], prix: 0 } } });

describe.runIf(POSTGRES_PRESENT)('l’acheteur d’une boutique sans rôle de client, sur un PostgreSQL réel', () => {
  let pg: UnPostgres;
  beforeAll(() => {
    pg = demarrer('vavi-l-acheteur-sans-role', 55941);
    pg.admin(`insert into auth.users (id, email, email_confirmed_at) values ('${PROPRIO}', 'moi@a.fr', now()), ('${ACHETEUR}', 'bob@exemple.fr', now()), ('${AUTRE}', 'eve@exemple.fr', now());\ncreate schema ${S};`);
    for (const g of sqlDeLaBase(M, { schema: S, proprietaire: PROPRIO })) pg.admin(`begin;\nset search_path to '';\n${g.sql}\ncommit;`);
    pg.admin(laMigrationDeLaVente());
    pg.admin(laMigrationDesCommandes());
    pg.admin(`insert into ${S}.commande (owner_id, vente_courriel) values ('${PROPRIO}', 'bob@exemple.fr'), ('${PROPRIO}', 'eve@exemple.fr');`);
  }, 90_000);
  afterAll(() => pg?.arreter());

  it('sa commande d’invité, rattachée à son compte, il la lit ; pas celle d’un autre', () => {
    expect(pg.service(`select public.app_rattacher_les_commandes('${S}', '${PROPRIO}', '${ACHETEUR}', 'bob@exemple.fr');`).sortie).toBe('1');
    expect(pg.comme(ACHETEUR, `select count(*) from ${S}.commande;`).sortie).toBe('1');
    expect(pg.comme(AUTRE, `select count(*) from ${S}.commande;`).sortie).toBe('0');
    const sansCompte = pg.comme(null, `select count(*) from ${S}.commande;`);
    expect(sansCompte.ok ? sansCompte.sortie : 'refusé').not.toMatch(/^[1-9]/);
  });

  it('le propriétaire les lit toutes ; l’acheteur ne les change pas', () => {
    expect(pg.comme(PROPRIO, `select count(*) from ${S}.commande;`).sortie).toBe('2');
    expect(pg.comme(ACHETEUR, `update ${S}.commande set vente_courriel = 'x@y.fr';`).ok).toBe(false);
  });
});
