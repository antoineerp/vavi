/**
 * ============================================================================
 * INCIDENT 08/12 — UNE RÉSERVATION SE PRENAIT À TOUTE HEURE, UN JOUR DE FERMETURE COMPRIS (Antoine : « une vraie gestion
 * de planning, les réservations et les disponibilités »)
 * ============================================================================
 *
 * Une période `exclusive` refusait le double, rien d'autre : un rendez-vous à 3 h du matin, un dimanche fermé, une
 * semaine de congés, la veille pour le lendemain, dans deux ans — tout passait. LES DISPONIBILITÉS, PAR LA BASE :
 *   · hors des horaires d'ouverture (app.json, puis la console) : refusé ; sur un même jour, dans UNE plage ;
 *   · des dates sans heure : chaque jour occupé est ouvert (en nuits, jusqu'à la veille du départ) ;
 *   · une fermeture posée par le propriétaire : refusée pour tous, dite « fermé » ; rouverte, la place revient ;
 *   · `delai` et `horizon` : trop tard, trop loin, refusés ;
 *   · le propriétaire dans la console (`service_role`) passe outre les horaires, pas une fermeture ;
 *   · les horaires changés dans la console restent, quoi que dise ensuite app.json ;
 *   · `<table>_occupations` rend les horaires et les fermetures (comme des places prises).
 *
 * ⚠️ ROUGE AVANT (98140d2) : `periode.disponibilites` n'existait pas, chaque écriture refusée ci-dessous passait.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { lireLeManifeste, type Manifeste } from '@/lib/backend/app/manifeste';
import { horairesLus } from '@/lib/backend/app/les-disponibilites';
import { sqlDeLaBase } from '@/lib/backend/pipeline/la-base';
import { demarrer, POSTGRES_PRESENT, type UnPostgres, enComptesDeLApp } from '../aides/un-postgres';

const SEMAINE = { lun: [['09:00', '12:00'], ['14:00', '18:00']], mar: [['09:00', '12:00'], ['14:00', '18:00']], mer: [['09:00', '12:00']], jeu: [['9h', '18h']], ven: [['09:00', '18:00']], sam: [['09:00', '12:00']] };
const CABINET = (horaires: unknown = SEMAINE) => ({
  version: 1, nature: 'app', nom: 'Cabinet', description: 'Prendre rendez-vous.', langues: { principale: 'fr' },
  direction: { couleurs: { fond: '#ffffff', texte: '#111111', accent: '#1f6f5c', surface: '#f5f5f5', bordure: '#e5e5e5' }, polices: { titres: 'Inter', texte: 'Inter' }, rayon: 'doux' },
  organisations: 'une',
  roles: [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }, { nom: 'client', libelle: 'Client', obtenu: 'invitation' }],
  tables: [
    { nom: 'rdv', libelle: 'Rendez-vous', appartenance: 'personnelle', lecture: ['gerant', 'client'], ecriture: ['gerant', 'client'],
      champs: [
        { nom: 'objet', libelle: 'Objet', type: 'texte', obligatoire: true },
        { nom: 'praticien', libelle: 'Praticien', type: 'choix', valeurs: ['anne', 'bruno'], obligatoire: true },
        { nom: 'debut', libelle: 'Début', type: 'date_heure', obligatoire: true },
        { nom: 'fin', libelle: 'Fin', type: 'date_heure', obligatoire: true },
      ],
      periode: { debut: 'debut', fin: 'fin', libelle: 'objet', exclusive: true, ressource: 'praticien', disponibilites: { horaires, creneau: 30 } } },
    { nom: 'sejours', libelle: 'Séjours', appartenance: 'personnelle', lecture: ['gerant', 'client'], ecriture: ['gerant', 'client'],
      champs: [
        { nom: 'nom', libelle: 'Nom', type: 'texte', obligatoire: true },
        { nom: 'arrivee', libelle: 'Arrivée', type: 'date', obligatoire: true },
        { nom: 'depart', libelle: 'Départ', type: 'date', obligatoire: true },
      ],
      periode: { debut: 'arrivee', fin: 'depart', libelle: 'nom', exclusive: true, nuits: true,
        disponibilites: { horaires: { lun: [['00:00', '24:00']], mar: [['00:00', '24:00']], mer: [['00:00', '24:00']], jeu: [['00:00', '24:00']], ven: [['00:00', '24:00']], sam: [['00:00', '24:00']] }, delai: 1440, horizon: 365 } } },
  ],
});

const lu = (json: unknown): Manifeste => {
  const r = lireLeManifeste(json);
  if (!r.ok) throw new Error(r.erreurs.join(' ; '));
  return r.manifeste;
};

describe('1 — app.json déclare les disponibilités ; une heure mal écrite est réparée, une plage fausse refusée', () => {
  it('« 9h » devient « 09:00 »', () => {
    const t = lu(CABINET()).tables[0]!;
    expect(t.periode?.disponibilites?.horaires?.jeu).toEqual([['09:00', '18:00']]);
    expect(t.periode?.disponibilites?.fuseau).toBe('Europe/Paris');
  });
  it('une plage à l’envers, des plages qui se recouvrent, sans `exclusive` : refusés, nommés', () => {
    expect(lireLeManifeste(CABINET({ lun: [['12:00', '09:00']] })).ok).toBe(false);
    const r = lireLeManifeste(CABINET({ lun: [['09:00', '12:00'], ['11:00', '13:00']] }));
    expect(!r.ok && r.erreurs.join('\n')).toMatch(/lun : deux plages se recouvrent/);
    const sans = structuredClone(CABINET()) as unknown as { tables: { periode: Record<string, unknown> }[] };
    sans.tables[0]!.periode.exclusive = false;
    expect(!lireLeManifeste(sans).ok && (lireLeManifeste(sans) as { erreurs: string[] }).erreurs.join('\n')).toMatch(/seule une période `exclusive`/);
    expect(horairesLus({ dim: [['10:00', '11:00']] }).lu).toBe(true);
    expect(horairesLus({ dimanche: [] }).lu).toBe(false);
  });
});

const S = 'app_cabinet';
const GERANT = '11111111-1111-1111-1111-111111111111';
const CLARA = '22222222-2222-2222-2222-222222222222';

describe.runIf(POSTGRES_PRESENT)('2 — la base réelle tient les horaires, les fermetures, le délai et l’horizon', () => {
  let pg: UnPostgres;
  const poser = (json: unknown) => { for (const g of sqlDeLaBase(lu(json), { schema: S, proprietaire: GERANT })) pg.admin(`begin;\nset search_path to '';\n${g.sql}\ncommit;`); };
  const rdv = (debut: string, fin: string, qui = 'anne') => pg.comme(CLARA, `insert into ${S}.rdv (objet, praticien, debut, fin) values ('Visite', '${qui}', '${debut}', '${fin}');`);
  const plateforme = (sql: string) => pg.comme(GERANT, `select set_config('vavi.plateforme', 'oui', false) is null;\n${sql};`);
  // Lundi 4 janvier 2027 (heure de Paris, +01).
  beforeAll(() => {
    pg = demarrer('vavi-disponibilites', 55833);
    pg.admin(`insert into auth.users values ('${GERANT}', 'g@a.fr'), ('${CLARA}', 'clara@a.fr');\ncreate schema ${S};\n${enComptesDeLApp(S, [CLARA])}`);
    poser(CABINET());
    expect(pg.comme(GERANT, `select ${S}.attribuer_un_role('clara@a.fr', 'client');`).sortie).toBe('donne');
  });
  afterAll(() => pg?.arreter());

  it('dans une plage : accepté ; à cheval sur la pause, la nuit, un dimanche : refusés', () => {
    expect(rdv('2027-01-04 09:00+01', '2027-01-04 09:30+01').ok).toBe(true);
    expect(rdv('2027-01-04 11:30+01', '2027-01-04 14:30+01').sortie).toMatch(/en dehors des horaires/);
    expect(rdv('2027-01-04 03:00+01', '2027-01-04 03:30+01').sortie).toMatch(/en dehors des horaires/);
    expect(rdv('2027-01-10 10:00+01', '2027-01-10 10:30+01').sortie).toMatch(/en dehors des horaires/);
    expect(rdv('2027-01-07 17:30+01', '2027-01-07 18:00+01').ok).toBe(true);
  });

  it('le propriétaire dans la console passe outre les horaires', () => {
    expect(pg.service(`insert into ${S}.rdv (owner_id, objet, praticien, debut, fin) values ('${GERANT}', 'Urgence', 'anne', '2027-01-10 10:00+01', '2027-01-10 10:30+01');`).ok).toBe(true);
  });

  it('une fermeture : refusée pour tous, dite « fermé » ; rouverte, la place revient', () => {
    const id = plateforme(`select ${S}.rdv_fermer('anne', '2027-01-05 00:00+01', '2027-01-06 00:00+01', 'Congé')`).sortie.split('\n').find((x) => /^\d+$/.test(x));
    expect(id).toBeTruthy();
    expect(rdv('2027-01-05 10:00+01', '2027-01-05 10:30+01').sortie).toMatch(/fermé sur cette période/);
    expect(rdv('2027-01-05 10:00+01', '2027-01-05 10:30+01', 'bruno').ok).toBe(true);
    expect(pg.service(`insert into ${S}.rdv (owner_id, objet, praticien, debut, fin) values ('${GERANT}', 'X', 'anne', '2027-01-05 10:00+01', '2027-01-05 10:30+01');`).sortie).toMatch(/fermé/);
    const occ = JSON.parse(pg.comme(CLARA, `select ${S}.rdv_occupations('2027-01-05 00:00+01', '2027-01-06 00:00+01', 'anne');`).sortie) as { horaires: Record<string, unknown>; occupations: unknown[] };
    expect(occ.occupations.length).toBe(1);
    expect(Object.keys(occ.horaires)).toContain('lun');
    expect(plateforme(`select ${S}.rdv_rouvrir(${id})`).ok).toBe(true);
    expect(rdv('2027-01-05 10:00+01', '2027-01-05 10:30+01').ok).toBe(true);
  });

  it('les fonctions de la console : refusées sans la marque de la plateforme', () => {
    expect(pg.comme(CLARA, `select ${S}.rdv_fermer(null, '2027-01-05', '2027-01-06', 'x');`).ok).toBe(false);
    expect(pg.comme(GERANT, `select ${S}.rdv_horaires(null, '{}');`).sortie).toMatch(/réservé à la plateforme/);
  });

  it('des horaires changés dans la console : appliqués, et gardés quand app.json est reposé ; ceux d’un praticien priment', () => {
    expect(plateforme(`select ${S}.rdv_horaires('', '{"dim": [["10:00", "12:00"]]}'::jsonb)`).ok).toBe(true);
    poser(CABINET());
    expect(rdv('2027-01-17 10:00+01', '2027-01-17 10:30+01').ok).toBe(true);
    expect(rdv('2027-01-18 10:00+01', '2027-01-18 10:30+01').sortie).toMatch(/en dehors des horaires/);
    expect(plateforme(`select ${S}.rdv_horaires('bruno', '{"lun": [["10:00", "11:00"]]}'::jsonb)`).ok).toBe(true);
    expect(rdv('2027-01-18 10:00+01', '2027-01-18 10:30+01', 'bruno').ok).toBe(true);
    const d = JSON.parse(plateforme(`select ${S}.rdv_disponibilites()`).sortie.split('\n').find((x) => x.startsWith('{'))!) as { horaires: { ressource: string; par: string }[] };
    expect(d.horaires.map((h) => `${h.ressource}:${h.par}`)).toEqual([':console', 'bruno:console']);
    // Toujours ouvert : des horaires nuls.
    expect(plateforme(`select ${S}.rdv_horaires('', null)`).ok).toBe(true);
    expect(rdv('2027-01-19 03:00+01', '2027-01-19 03:30+01').ok).toBe(true);
  });

  it('des dates en nuits : chaque nuit un jour ouvert ; le délai et l’horizon tiennent', () => {
    const sej = (a: string, d: string) => pg.comme(CLARA, `insert into ${S}.sejours (nom, arrivee, depart) values ('X', '${a}', '${d}');`);
    const jour = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    // Le prochain lundi au moins 3 jours plus tard : lundi → mercredi (nuits du lundi et du mardi).
    let n = 3; while (new Date(`${jour(n)}T12:00:00Z`).getUTCDay() !== 1) n++;
    expect(sej(jour(n), jour(n + 2)).ok).toBe(true);
    // Vendredi → lundi : la nuit du dimanche est fermée.
    expect(sej(jour(n + 4), jour(n + 7)).sortie).toMatch(/fermé à l’une de ces dates/);
    // Vendredi → dimanche : le départ un dimanche ne compte pas, les nuits de vendredi et samedi sont ouvertes.
    expect(sej(jour(n + 4), jour(n + 6)).ok).toBe(true);
    expect(sej(jour(0), jour(1)).sortie).toMatch(/trop tard|fermé/);
    let loin = 400; while (new Date(`${jour(loin)}T12:00:00Z`).getUTCDay() !== 2) loin++;
    expect(sej(jour(loin), jour(loin + 1)).sortie).toMatch(/trop loin/);
  });
});
