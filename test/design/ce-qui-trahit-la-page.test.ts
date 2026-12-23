/** Le jugement du relevé de la page rendue (26/11) : seuils purs, dits avec leur remplaçant, jamais sur un écran de travail. */
import { describe, expect, it } from 'vitest';
import { ceQuiTrahitLaPage, FORMES_QUI_TRAHISSENT, leDessinDeLaPage, leLogoDeLaPage } from '@/lib/design/ce-qui-trahit-la-page';
import { FORMES_RELEVEES } from '@/lib/seo/le-releve-de-la-page';
import { unManifeste } from '../aides/un-manifeste';

const vide = Object.fromEntries(FORMES_RELEVEES.map((id) => [id, { n: 0, exemple: '' }]));

describe('ce qui trahit la page rendue', () => {
  it('chaque forme relevée a son seuil, ses mots et son remplaçant, et rien d’autre', () => {
    expect(FORMES_QUI_TRAHISSENT.map((f) => f.id).sort()).toEqual([...FORMES_RELEVEES].sort());
    for (const f of FORMES_QUI_TRAHISSENT) expect(f.auLieu.length).toBeGreaterThan(20);
  });
  it('sous le seuil, rien ; au seuil, la forme dite avec son exemple et ce qui la remplace', () => {
    const site = unManifeste({ nature: 'site' });
    expect(ceQuiTrahitLaPage(site, vide)).toEqual([]);
    expect(ceQuiTrahitLaPage(site, { ...vide, 'icones-en-pastille': { n: 2, exemple: '' } })).toEqual([]);
    const r = ceQuiTrahitLaPage(site, { ...vide, 'bande-d-appel': { n: 1, exemple: 'Prêt à commencer ?' } });
    expect(r).toHaveLength(1);
    expect(r[0]!.found).toContain('Prêt à commencer ?');
    expect(r[0]!.instead).toContain('AppelFinal');
  });
  it('04/12 — la rangée de cartes à texte seul et l’aplat de couleur sont dits ; l’aplat d’une direction sans dégradé ne l’est pas', () => {
    const releve = { ...vide, 'cartes-a-texte-seul': { n: 4, exemple: 'Nos valeurs' }, 'aplat-de-couleur': { n: 1, exemple: 'Nos valeurs' } };
    const site = unManifeste({ nature: 'site' });
    expect(ceQuiTrahitLaPage(site, releve).map((x) => x.instead)).toEqual([expect.stringMatching(/editorial list/), expect.stringMatching(/fondu/)]);
    const sansDegrade = { ...site, direction: { ...site.direction, degrade: false } };
    expect(ceQuiTrahitLaPage(sansDegrade, releve)).toHaveLength(1);
  });
  it('rien sur une app sans vitrine publique, rien sans relevé', () => {
    const privee = unManifeste({ nature: 'app', roles: [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }],
      tables: [{ nom: 'note', libelle: 'Notes', appartenance: 'personnelle', lecture: ['gerant'], ecriture: ['gerant'], champs: [{ nom: 'texte', libelle: 'Texte', type: 'texte' }] }] });
    expect(ceQuiTrahitLaPage(unManifeste({ nature: 'site' }), null)).toEqual([]);
    const tout = Object.fromEntries(FORMES_RELEVEES.map((id) => [id, { n: 9, exemple: 'x' }]));
    expect(ceQuiTrahitLaPage(unManifeste({ nature: 'site' }), tout)).toHaveLength(FORMES_RELEVEES.length);
    expect(ceQuiTrahitLaPage(privee, tout)).toEqual([]);
  });
  it('le dessin de l’accueil (Antoine, 23/12, remplace le 26/11) : facultatif, absent rien ; trop simple, dit avec « ou retire-le » ; jamais sur une boutique', () => {
    const site = unManifeste({ nature: 'site' });
    expect(leDessinDeLaPage(site, { ...vide, dessin: { n: 0, exemple: '' } })).toBeUndefined();
    expect(leDessinDeLaPage(site, { ...vide, dessin: { n: 22, exemple: 'Le geste' } })).toMatch(/« Le geste » has 22 shapes: too basic[\s\S]*remove it if it does not serve this subject/);
    expect(leDessinDeLaPage(site, { ...vide, dessin: { n: 90, exemple: 'Le geste' } })).toBeUndefined();
    expect(leDessinDeLaPage(unManifeste({ nature: 'boutique', fonctions: { panier: true },
      roles: [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }, { nom: 'client', libelle: 'Client', obtenu: 'inscription' }],
      tables: [{ nom: 'article', libelle: 'Articles', appartenance: 'publique', lecture: ['visiteur', 'client', 'gerant'], ecriture: ['gerant'],
        champs: [{ nom: 'nom', libelle: 'Nom', type: 'texte', obligatoire: true }, { nom: 'prix', libelle: 'Prix', type: 'montant', obligatoire: true }],
        vente: { prix: 'prix', libelle: 'nom' } }],
      vente: { pays: 'FR', devise: 'EUR', livraison: { pays: ['FR'], prix: 5 } } }), { ...vide, dessin: { n: 0, exemple: '' } })).toBeUndefined();
    expect(leDessinDeLaPage(site, vide)).toBeUndefined();
  });
  it('le logo de l’en-tête (Antoine, 23/12, remplace le 02/12) : sans symbole dessiné, dit ; un symbole à côté du nom en vraie police, ou le déposé, rien', () => {
    const site = unManifeste({ nature: 'site' });
    expect(leLogoDeLaPage(site, { ...vide, logo: { n: 0, exemple: 'TERAVELO' } })).toMatch(/no drawn symbol[\s\S]*font of the direction/);
    expect(leLogoDeLaPage(site, { ...vide, logo: { n: 2, exemple: 'TERAVELO' } })).toBeUndefined();
    expect(leLogoDeLaPage(site, { ...vide, logo: { n: 14, exemple: '' } })).toBeUndefined();
    expect(leLogoDeLaPage(site, { ...vide, logo: { n: -1, exemple: '' } })).toBeUndefined();
    const depose = { ...site, direction: { ...site.direction, logo: 'https://exemple.test/logo.png' } } as typeof site;
    expect(leLogoDeLaPage(depose, { ...vide, logo: { n: 0, exemple: '' } })).toBeUndefined();
    expect(leLogoDeLaPage(site, null)).toBeUndefined();
  });
});
