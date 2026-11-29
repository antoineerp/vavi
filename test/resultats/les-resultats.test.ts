/** Les résultats d'une app (29/11) : ce qui ne se calcule pas vaut « — », jamais 0 ; le lien de campagne ; le bilan du lundi. */
import { describe, expect, it } from 'vitest';
import { leBilan, leLienDeCampagne, lesResultats, unNomDeCampagne, vautUnBilan, type DonneesBrutes } from '@/lib/resultats/les-resultats';
import { laMigrationDesResultats } from '@/lib/resultats/le-sql-des-resultats';

const RIEN: DonneesBrutes = {
  visites: 0, visitesAvant: 0, messages: 0, messagesAvant: 0, ventes: [], ventesAvant: 0, campagnes: [],
  demarchage: { prepares: 0, envoyes: 0, ecartes: 0, attente: 0, desinscrits: 0 }, coutDuMois: 0, ventesDuMois: 0,
};

describe('les résultats', () => {
  it('sans visite ni message, les taux et les écarts ne se calculent pas : null, jamais 0', () => {
    const r = lesResultats(RIEN);
    expect(r).toMatchObject({ tauxDeContact: null, tauxDeVente: null, coutParVente: null, ecarts: { visites: null, messages: null, ventes: null } });
    expect(vautUnBilan(r)).toBe(false);
  });
  it('relie visites, messages et ventes ; compare à la période d’avant ; le coût par vente du mois', () => {
    const r = lesResultats({ ...RIEN, visites: 400, visitesAvant: 200, messages: 12, messagesAvant: 16, ventes: [{ devise: 'EUR', nombre: 3, centimes: 45000 }], ventesAvant: 1, coutDuMois: 1.5, ventesDuMois: 4 });
    expect(r).toMatchObject({ nombreDeVentes: 3, tauxDeContact: 3, tauxDeVente: 25, coutParVente: 0.38, ecarts: { visites: 100, messages: -25, ventes: 200 } });
    expect(vautUnBilan(r)).toBe(true);
  });
  it('le coût inconnu reste inconnu', () => {
    expect(lesResultats({ ...RIEN, coutDuMois: null, ventesDuMois: 2 }).coutParVente).toBeNull();
  });
});

describe('le lien de campagne', () => {
  it('ajoute utm_source, utm_medium et utm_campaign, les noms mis en forme', () => {
    expect(leLienDeCampagne('https://atelier.fr/offre?x=1', 'LinkedIn', 'Social', 'Salon Lyon 2026'))
      .toEqual({ lu: true, lien: 'https://atelier.fr/offre?x=1&utm_source=linkedin&utm_medium=social&utm_campaign=salon-lyon-2026' });
    expect(leLienDeCampagne('https://atelier.fr', 'affiche', '', 'Noël')).toEqual({ lu: true, lien: 'https://atelier.fr/?utm_source=affiche&utm_campaign=noel' });
    expect(leLienDeCampagne('atelier.fr', 'a', '', 'b')).toEqual({ lu: false, pourquoi: 'adresse' });
    expect(leLienDeCampagne('javascript:alert(1)', 'a', '', 'b')).toEqual({ lu: false, pourquoi: 'adresse' });
    expect(leLienDeCampagne('https://atelier.fr', '  ', '', 'b')).toEqual({ lu: false, pourquoi: 'campagne' });
    expect(unNomDeCampagne('—')).toBeNull();
  });
});

describe('le bilan du lundi', () => {
  it('dit la semaine en chiffres, les messages à valider, et comment ne plus le recevoir', () => {
    const r = lesResultats({ ...RIEN, visites: 120, visitesAvant: 100, messages: 4, ventes: [{ devise: 'EUR', nombre: 1, centimes: 9900 }], campagnes: [{ campagne: 'salon', visites: 30 }], demarchage: { prepares: 5, envoyes: 3, ecartes: 1, attente: 2, desinscrits: 1 } });
    const b = leBilan(r, { langue: 'fr', app: 'Atelier Lou', adresse: 'https://www.vavi.dev/projets/x/resultats?jours=7' });
    expect(b.sujet).toBe('La semaine de Atelier Lou : 120 visites, 4 messages, 1 ventes');
    expect(b.texte).toContain('· Visites du site : 120 (+20 %)');
    expect(b.texte).toContain('salon : 30');
    expect(b.texte).toContain('2 message(s) attendent votre validation.');
    expect(b.texte).toContain('Désactivez-le dans l’écran « Résultats »');
  });
  it('la migration pose le réveil du lundi et ne lit que le schéma d’une app', () => {
    const sql = laMigrationDesResultats();
    expect(sql).toContain("cron.schedule('vavi-bilan-du-lundi', '0 6 * * 1'");
    expect(sql).toContain("p_schema !~ '^app_[0-9a-f_]{20}$'");
  });
});
