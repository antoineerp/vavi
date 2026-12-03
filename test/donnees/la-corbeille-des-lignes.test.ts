/**
 * La corbeille des lignes de la console (Antoine, 03/12 : « supprimer les lignes une par une, ou toutes les lignes »), sur
 * un PostgreSQL réel : une ligne, plusieurs, toutes (ou toutes celles que la recherche trouve) partent d'un coup ; leurs
 * lignes rattachées partent avec elles et les références qui les désignaient se vident ; « Annuler » rend tout, sous les
 * mêmes identifiants, liens compris ; une ligne figée par son cycle reste ; ni un compte ni le navigateur n'y touchent.
 * Avant ce geste, `vavi_console_supprimer` effaçait une ligne pour de bon, une à la fois.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sqlDeLaBase } from '@/lib/backend/pipeline/la-base';
import { laMigrationDeLaCorbeilleDesLignes, laMigrationDesDonnees } from '@/lib/donnees/le-sql-des-donnees';
import { laMigrationDesMembres } from '@/lib/donnees/le-sql-des-membres';
import { ceQuiSupprime } from '@/scripts/appliquer-les-migrations';
import { demarrer, POSTGRES_PRESENT, type UnPostgres } from '../aides/un-postgres';
import { NOTES, lu } from './une-app';

const S = 'app_corbeille';
const MOI = '11111111-1111-1111-1111-111111111111';
const OUVERTS = `array['brouillon']`;
// Notes (à cycle), leurs dépenses (rattachées : parties en cascade) et des rappels qui désignent une note (vidés).
const APP = { ...NOTES, tables: [...NOTES.tables, { nom: 'rappels', libelle: 'Rappels', appartenance: 'personnelle', lecture: ['responsable'], ecriture: ['responsable'],
  champs: [{ nom: 'quand', libelle: 'Quand', type: 'texte', obligatoire: true }, { nom: 'note_id', libelle: 'Note', type: 'reference', table: 'notes' }] }] };

describe.runIf(POSTGRES_PRESENT)('la corbeille des lignes de la console, sur un PostgreSQL réel', () => {
  let pg: UnPostgres;
  const json = <T,>(sql: string): T => { const r = pg.service(sql); if (!r.ok) throw new Error(r.sortie); return JSON.parse(r.sortie) as T; };
  const note = (objet: string): string => json<{ id: string }>(`select public.vavi_console_ecrire('${S}', 'notes', null, '${JSON.stringify({ objet, montant: 10 })}'::jsonb, '${MOI}', ${OUVERTS});`).id;
  const compter = (table: string, ou = 'true'): number => Number(pg.admin(`select count(*) from ${S}.${table} where ${ou};`));
  const supprimer = (ids: string[] | null, cherche: string | null = null) => json<{ supprimees: number; gardees: number; lot: string | null }>(
    `select public.vavi_console_supprimer_lignes('${S}', 'notes', ${ids ? `array[${ids.map((i) => `'${i}'`).join(',')}]::uuid[]` : 'null'}, ${ids ? 'false' : 'true'}, ${cherche ? `'${cherche}'` : 'null'}, ${OUVERTS});`);
  const restaurer = (lot: string): number => Number(pg.service(`select public.vavi_console_restaurer_lignes('${S}', '${lot}');`).sortie);

  beforeAll(() => {
    pg = demarrer('vavi-la-corbeille-des-lignes', 55903);
    pg.admin(`insert into auth.users values ('${MOI}', 'moi@a.fr');\ncreate schema ${S};`);
    for (const g of sqlDeLaBase(lu(APP), { schema: S, proprietaire: MOI })) pg.admin(`begin;\nset search_path to '';\n${g.sql}\ncommit;`);
    pg.admin(laMigrationDesDonnees());
    pg.admin(laMigrationDesMembres());
    pg.admin(laMigrationDeLaCorbeilleDesLignes());
    pg.admin(laMigrationDeLaCorbeilleDesLignes());
  }, 120_000);
  afterAll(() => pg?.arreter());

  it('une ligne part avec ses lignes rattachées et ce qui la désignait se vide ; « Annuler » rend tout, liens compris', () => {
    const a = note('Train'), b = note('Repas');
    pg.admin(`insert into ${S}.depenses (owner_id, notes_id, libelle) values ('${MOI}', '${a}', 'Billet'), ('${MOI}', '${a}', 'Taxi'), ('${MOI}', '${b}', 'Café');\n`
      + `insert into ${S}.rappels (owner_id, quand, note_id) values ('${MOI}', 'lundi', '${a}');\n`
      + `insert into ${S}.notes_journal (ligne, transition, de, vers) values ('${a}', 'soumettre', 'brouillon', 'brouillon');`);
    const s = supprimer([a]);
    expect(s).toMatchObject({ supprimees: 1, gardees: 0 });
    expect([compter('notes'), compter('depenses'), compter('rappels', 'note_id is not null')]).toEqual([1, 1, 0]);
    expect(json<unknown[]>(`select public.vavi_console_corbeille('${S}', 'notes');`)).toEqual([expect.objectContaining({ lot: s.lot, nombre: 1 })]);
    expect(restaurer(s.lot!)).toBe(1);
    expect([compter('notes', `id = '${a}'`), compter('depenses', `notes_id = '${a}'`), compter('rappels', `note_id = '${a}'`), compter('notes_journal', `ligne = '${a}'`)]).toEqual([1, 2, 1, 1]);
    expect(json<unknown[]>(`select public.vavi_console_corbeille('${S}', 'notes');`)).toEqual([]);
    expect(restaurer(s.lot!)).toBe(0);
  });

  it('plusieurs lignes cochées partent d’un coup ; une ligne figée par son cycle reste', () => {
    const c = note('Hôtel'), d = note('Parking');
    pg.admin(`update ${S}.notes set etat = 'soumise' where id = '${d}';`);
    const avant = compter('notes');
    expect(supprimer([c, d])).toMatchObject({ supprimees: 1, gardees: 1 });
    expect(compter('notes')).toBe(avant - 1);
    expect(compter('notes', `id = '${d}'`)).toBe(1);
    expect(supprimer([d])).toMatchObject({ supprimees: 0, gardees: 1, lot: null });
  });

  it('toutes les lignes, ou toutes celles que la recherche trouve, puis tout revient', () => {
    pg.admin(`update ${S}.notes set etat = 'brouillon';`);
    note('Péage A7'); note('Péage A6');
    const total = compter('notes');
    const trouvees = supprimer(null, 'péage');
    expect(trouvees.supprimees).toBe(2);
    expect(compter('notes')).toBe(total - 2);
    const toutes = supprimer(null);
    expect([toutes.supprimees, compter('notes'), compter('depenses')]).toEqual([total - 2, 0, 0]);
    expect(restaurer(toutes.lot!)).toBe(total - 2);
    expect(restaurer(trouvees.lot!)).toBe(2);
    expect(compter('notes')).toBe(total);
  });

  it('aucune ligne choisie est refusé ; un schéma hors des apps est refusé', () => {
    expect(pg.service(`select public.vavi_console_supprimer_lignes('${S}', 'notes', array[]::uuid[], false, null, null);`).ok).toBe(false);
    expect(pg.service(`select public.vavi_console_supprimer_lignes('public', 'vavi_projets', null, true, null, null);`).ok).toBe(false);
    expect(pg.service(`select public.vavi_console_restaurer_lignes('public', '${MOI}');`).ok).toBe(false);
  });

  it('ni un compte ni le navigateur n’appellent ces fonctions ni ne lisent la corbeille', () => {
    for (const qui of [MOI, null]) {
      expect(pg.comme(qui, `select public.vavi_console_supprimer_lignes('${S}', 'notes', null, true, null, null);`).ok).toBe(false);
      expect(pg.comme(qui, `select public.vavi_console_restaurer_lignes('${S}', '${MOI}');`).ok).toBe(false);
      expect(pg.comme(qui, `select public.vavi_console_corbeille('${S}', 'notes');`).ok).toBe(false);
      expect(pg.comme(qui, `select count(*) from public.vavi_lignes_a_la_corbeille;`).ok).toBe(false);
    }
  });

});

describe('la migration de la corbeille des lignes', () => {
  it('s’applique seule au déploiement : elle ne supprime rien hors du corps d’une fonction', () => {
    expect(ceQuiSupprime(laMigrationDeLaCorbeilleDesLignes())).toBeNull();
  });
});
