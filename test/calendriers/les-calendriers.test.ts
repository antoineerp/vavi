/**
 * ============================================================================
 * 28/11 — UN APPARTEMENT LOUÉ SUR SON SITE, SUR AIRBNB ET SUR BOOKING (essai d'Antoine)
 * ============================================================================
 *
 * « Dès qu'il y a une réservation sur une des plateformes, mon appartement ne doit plus apparaître comme disponible sur
 * aucune. » Claude l'avait déconseillé : la consigne `agenda` disait qu'une synchronisation attendait vavi, rien ne servait
 * ni ne lisait un calendrier iCal, et un agent n'a pas de réseau.
 * LA RÈGLE, POUR TOUTE TABLE À PÉRIODE EXCLUSIVE : vavi sert ses périodes prises en iCal à une adresse signée (des dates,
 * rien d'autre) ; il lit les calendriers que le propriétaire branche, et la base refuse une période prise ailleurs ;
 * juste avant un paiement, il les relit, et une ligne recouverte n'est pas encaissée.
 *
 * ⚠️ ROUGE AVANT (f3aaca4) : `lib/calendriers` n'existait pas, ni `occupations_externes`, ni `<table>_externes`.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ecrireLeCalendrier, lireLeCalendrier } from '@/lib/calendriers/le-format-ical';
import { cheminDuFlux, duSecret, enSecret, estUnCalendrier, lireLeFlux, lireUnCalendrier, releverUnCalendrier, unNomDeCalendrier } from '@/lib/calendriers/les-calendriers';
import { lesTablesACalendrier } from '@/lib/calendriers/les-calendriers-reels';
import { lireLeManifeste, type Manifeste } from '@/lib/backend/app/manifeste';
import { sqlDeLaBase } from '@/lib/backend/pipeline/la-base';
import { leMenu } from '@/app/projets/[id]/la-navigation';
import { CE_QUE_CLAUDE_FAIT_DANS_LA_PAGE } from '@/squelette/les-types-des-tables';
import { demarrer, POSTGRES_PRESENT, type UnPostgres } from '../aides/un-postgres';

const LOCATION = {
  version: 1, nature: 'app', nom: 'Appartements', description: 'Louer un appartement.', langues: { principale: 'fr' },
  direction: { couleurs: { fond: '#ffffff', texte: '#111111', accent: '#1f6f5c', surface: '#f5f5f5', bordure: '#e5e5e5' }, polices: { titres: 'Inter', texte: 'Inter' }, rayon: 'doux' },
  organisations: 'une', roles: [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }],
  tables: [
    { nom: 'logements', libelle: 'Logements', appartenance: 'organisation', lecture: ['gerant'], ecriture: ['gerant'],
      champs: [{ nom: 'nom', libelle: 'Nom', type: 'texte', obligatoire: true }] },
    { nom: 'sejours', libelle: 'Séjours', appartenance: 'organisation', lecture: ['gerant'], ecriture: ['gerant'],
      champs: [
        { nom: 'nom', libelle: 'Nom', type: 'texte', obligatoire: true },
        { nom: 'logement', libelle: 'Logement', type: 'reference', table: 'logements', obligatoire: true },
        { nom: 'arrivee', libelle: 'Arrivée', type: 'date', obligatoire: true },
        { nom: 'depart', libelle: 'Départ', type: 'date', obligatoire: true },
      ],
      periode: { debut: 'arrivee', fin: 'depart', libelle: 'nom', exclusive: true, ressource: 'logement', nuits: true } },
    { nom: 'notes', libelle: 'Notes', appartenance: 'organisation', lecture: ['gerant'], ecriture: ['gerant'],
      champs: [{ nom: 'texte', libelle: 'Texte', type: 'texte', obligatoire: true }] },
  ],
};
const M: Manifeste = (() => { const r = lireLeManifeste(LOCATION); if (!r.ok) throw new Error(r.erreurs.join(' ; ')); return r.manifeste; })();
const CLE = Buffer.alloc(32, 7);
const PROJET = '11111111-2222-3333-4444-555555555555';

const AIRBNB = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Airbnb Inc//Hosting Calendar//EN',
  'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20270310', 'DTEND;VALUE=DATE:20270314', 'UID:a1@airbnb.com', 'SUMMARY:Reserved', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART:20270401T140000Z', 'DTEND:20270402T100000Z', 'UID:a2@airbnb.com', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20270501', 'UID:a3', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20270601', 'DTEND;VALUE=DATE:20270603', 'STATUS:CANCELLED', 'UID:a4', 'END:VEVENT',
  'END:VCALENDAR'].join('\r\n');

describe('1 — le format iCal (pur)', () => {
  it('lit Airbnb : des jours entiers, une heure UTC, un jour sans fin ; une annulation ne prend rien', () => {
    const r = lireLeCalendrier(AIRBNB);
    expect(r).toMatchObject({ lu: true });
    if (!r.lu) return;
    expect(r.valeur.map((p) => [Date.parse(p.debut), Date.parse(p.fin)])).toEqual([
      [Date.parse('2027-03-10T00:00:00Z'), Date.parse('2027-03-14T00:00:00Z')],
      [Date.parse('2027-04-01T14:00:00Z'), Date.parse('2027-04-02T10:00:00Z')],
      [Date.parse('2027-05-01T00:00:00Z'), Date.parse('2027-05-02T00:00:00Z')],
    ]);
    expect(r.valeur[0]!.uid).toBe('a1@airbnb.com');
  });
  it('refuse ce qui n’est pas un calendrier : une page de connexion n’efface rien', () => {
    expect(lireLeCalendrier('<html>Sign in</html>')).toMatchObject({ lu: false });
  });
  it('écrit ses périodes en jours entiers, sans nom, et se relit', () => {
    const t = ecrireLeCalendrier({ nom: 'Séjours', maintenant: '2027-01-01T00:00:00Z', uid: (p) => `x${p.debut}`,
      periodes: [{ debut: '2027-03-10T00:00:00Z', fin: '2027-03-14T00:00:00Z' }] });
    expect(t).toMatch(/DTSTART;VALUE=DATE:20270310/);
    expect(t).not.toMatch(/Martin|@exemple/);
    const r = lireLeCalendrier(t);
    expect(r.lu && r.valeur.map((p) => Date.parse(p.fin))).toEqual([Date.parse('2027-03-14T00:00:00Z')]);
  });
});

describe('2 — l’adresse servie et ce que le propriétaire colle (pur)', () => {
  it('l’adresse se signe : la bonne se lit, une autre table ou une autre clé non', () => {
    const chemin = cheminDuFlux(CLE, PROJET, 'sejours', 'abc');
    const [, , , projet, cible, signe] = chemin.split('/');
    expect(projet).toBe(PROJET);
    expect(lireLeFlux(CLE, PROJET, decodeURIComponent(cible!), signe!)).toEqual({ table: 'sejours', ressource: 'abc' });
    expect(lireLeFlux(CLE, PROJET, 'sejours~autre', signe!)).toBeNull();
    expect(lireLeFlux(Buffer.alloc(32, 8), PROJET, decodeURIComponent(cible!), signe!)).toBeNull();
  });
  it('seule une table exclusive se synchronise ; webcal:// est une adresse https', () => {
    const tables = lesTablesACalendrier(M);
    expect(tables.map((t) => t.nom)).toEqual(['sejours']);
    const nom = unNomDeCalendrier();
    expect(estUnCalendrier(nom)).toBe(true);
    const lu = lireUnCalendrier({ libelle: 'Airbnb', table: 'sejours', ressource: 'l1', adresse: 'webcal://www.airbnb.fr/calendar/ical/1.ics?s=x' }, tables, nom);
    expect(lu).toMatchObject({ lu: true, valeur: { adresse: 'https://www.airbnb.fr/calendar/ical/1.ics?s=x', ressource: 'l1' } });
    expect(lireUnCalendrier({ libelle: 'Airbnb', table: 'notes', adresse: 'https://a.fr/x.ics' }, tables, nom)).toMatchObject({ lu: false });
    expect(lireUnCalendrier({ libelle: 'Airbnb', table: 'sejours', adresse: 'http://a.fr/x.ics' }, tables, nom)).toMatchObject({ lu: false });
    if (lu.lu) expect(duSecret(nom, enSecret(lu.valeur))).toEqual(lu.valeur);
  });
  it('un calendrier illisible ne touche pas à la base', async () => {
    const remplaces: unknown[] = [];
    const c = { nom: 'CALENDRIER_0A0B0C0D', libelle: 'Booking', table: 'sejours', ressource: null, adresse: 'https://x' };
    const r = await releverUnCalendrier(c, { lire: async () => ({ lu: true, valeur: '<html/>' }), remplacer: async (_c, p) => { remplaces.push(p); return { lu: true, valeur: p.length }; } });
    expect(r).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/^Booking : /) });
    expect(remplaces).toEqual([]);
    expect(await releverUnCalendrier(c, { lire: async () => ({ lu: true, valeur: AIRBNB }), remplacer: async (_c, p) => ({ lu: true, valeur: p.length }) })).toEqual({ lu: true, valeur: 3 });
  });
  it('l’écran est au menu dès qu’une table est exclusive, et Claude n’apprend plus que la synchro attend vavi', () => {
    const ecrans = (calendriers: boolean) => leMenu('fr', { vend: false, planning: true, calendriers }).flatMap((r) => r.ecrans.map((e) => e.ecran));
    expect(ecrans(true)).toContain('calendriers');
    expect(ecrans(false)).not.toContain('calendriers');
    expect(CE_QUE_CLAUDE_FAIT_DANS_LA_PAGE.agenda).not.toMatch(/waits for vavi/);
    expect(CE_QUE_CLAUDE_FAIT_DANS_LA_PAGE.agenda).toMatch(/Synchroniser les calendriers/);
  });
});

const S = 'app_location';
const GERANT = '11111111-1111-1111-1111-111111111111';

describe.runIf(POSTGRES_PRESENT)('3 — la base réelle refuse une période prise ailleurs', () => {
  let pg: UnPostgres;
  let l1 = '';
  let l2 = '';
  const MARQUE = "select set_config('vavi.plateforme', 'oui', false);";
  const sejour = (du: string, au: string, logement = l1) => pg.comme(GERANT, `insert into ${S}.sejours (nom, logement, arrivee, depart) values ('Client', '${logement}', '${du}', '${au}') returning id;`);
  const externes = (source: string, ressource: string, periodes: unknown[], marque = true) =>
    pg.comme(GERANT, `${marque ? MARQUE : ''}\nselect ${S}.sejours_externes('${source}', '${ressource}', '${JSON.stringify(periodes)}'::jsonb);`);

  beforeAll(() => {
    pg = demarrer('vavi-calendriers', 55893);
    pg.admin(`insert into auth.users values ('${GERANT}', 'g@a.fr');\ncreate schema ${S};`);
    for (const g of sqlDeLaBase(M, { schema: S, proprietaire: GERANT })) pg.admin(`begin;\nset search_path to '';\n${g.sql}\ncommit;`);
    l1 = pg.comme(GERANT, `insert into ${S}.logements (nom) values ('Marais') returning id;`).sortie.split('\n')[0]!;
    l2 = pg.comme(GERANT, `insert into ${S}.logements (nom) values ('Bastille') returning id;`).sortie.split('\n')[0]!;
  });
  afterAll(() => pg?.arreter());

  it('seule la plateforme pose les périodes lues ailleurs', () => {
    expect(externes('CALENDRIER_0A0B0C0D', l1, [{ debut: '2027-03-10T00:00:00Z', fin: '2027-03-14T00:00:00Z', uid: 'a1' }], false).sortie).toMatch(/réservé à la plateforme/);
    expect(externes('CALENDRIER_0A0B0C0D', l1, [{ debut: '2027-03-10T00:00:00Z', fin: '2027-03-14T00:00:00Z', uid: 'a1' }]).sortie.split('\n').at(-1)).toBe('1');
  });
  it('une réservation sur ces nuits est refusée dans ce logement, pas dans l’autre ; le jour du départ reste libre', () => {
    expect(sejour('2027-03-12', '2027-03-15').sortie).toMatch(/déjà prise sur un autre calendrier/);
    expect(sejour('2027-03-12', '2027-03-15', l2).ok).toBe(true);
    expect(sejour('2027-03-14', '2027-03-16').ok).toBe(true);
  });
  it('les occupations servies (et donc le calendrier servi) comprennent les périodes lues ailleurs', () => {
    const o = JSON.parse(pg.comme(GERANT, `select ${S}.sejours_occupations('2027-03-01 00:00+00', '2027-03-31 00:00+00', '${l1}');`).sortie) as { occupations: { debut: string }[] };
    expect(o.occupations.map((x) => Date.parse(x.debut))).toEqual([Date.parse('2027-03-10T00:00:00Z'), Date.parse('2027-03-14T00:00:00Z')]);
  });
  it('une ligne déjà là, recouverte ensuite : la base la garde, `_ailleurs` le dit avant le paiement', () => {
    const id = sejour('2027-04-10', '2027-04-12').sortie.split('\n')[0]!;
    expect(pg.comme(GERANT, `select ${S}.sejours_ailleurs('${id}');`).sortie).toBe('f');
    externes('CALENDRIER_0A0B0C0D', l1, [{ debut: '2027-04-11T00:00:00Z', fin: '2027-04-13T00:00:00Z', uid: 'a2' }]);
    expect(pg.comme(GERANT, `select ${S}.sejours_ailleurs('${id}');`).sortie).toBe('t');
    expect(pg.comme(GERANT, `update ${S}.sejours set nom = 'Client payé' where id = '${id}';`).ok).toBe(true);
  });
  it('un calendrier retiré (liste vide) ne prend plus rien', () => {
    externes('CALENDRIER_0A0B0C0D', l1, []);
    expect(sejour('2027-03-11', '2027-03-13').ok).toBe(true);
  });
});
