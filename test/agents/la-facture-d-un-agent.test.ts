/**
 * Un agent émet une facture électronique et la dépose chez la plateforme agréée du propriétaire (Antoine, 29/11, étape 3).
 * Rougit sur le code d'avant : seule une commande de la boutique avait son XML Factur-X (« unknown request facture »), un
 * XML ne partait pas tel quel (le connecteur l'encodait en JSON) et aucun fichier ne partait en formulaire.
 *  - le XML tient le schéma officiel CII D16B (xmllint), le vendeur lu d'app.json, jamais saisi par l'agent ;
 *  - une facture à régler dit son reste dû (BR-CO-16) ; un manque du droit est nommé, rien n'est rendu ;
 *  - le connecteur envoie un texte typé (application/xml) ou un fichier en multipart/form-data.
 */
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { executer, nouveauxCompteurs, type Briques } from '@/lib/agents/le-protocole';
import { lesBriquesReelles } from '@/lib/agents/les-briques';
import { lireLaFactureDUneApp, leXmlDUneFacture } from '@/lib/vente/la-facture-d-une-app';
import { leCorpsDeLAppel, appelerUnConnecteur } from '@/lib/connecteurs/les-connecteurs';
import { fetchSortant, type OptionsSortie } from '@/lib/connecteurs/la-sortie';

const XMLLINT = (() => { try { execFileSync('xmllint', ['--version'], { stdio: 'ignore' }); return true; } catch { return false; } })();
const XSD = join(__dirname, '../fixtures/cii-d16b/CrossIndustryInvoice_100pD16B.xsd');
const valide = (xml: string): string => {
  const f = join(mkdtempSync(join(tmpdir(), 'facturx-')), 'f.xml');
  writeFileSync(f, xml);
  try { execFileSync('xmllint', ['--noout', '--schema', XSD, f], { stdio: 'pipe' }); return 'valide'; } catch (e) { return String((e as { stderr?: Buffer }).stderr ?? e); }
};
const APP = { nom: 'Atelier', editeur: { nom: 'Atelier Exemple SAS', adresse: '3 rue du Port, 44000 Nantes', immatriculation: '732 829 320 00074', tva: 'FR44732829320', courriel: 'contact@exemple.fr' }, vente: undefined };
const FACTURE = { numero: '2026-014', date: '2026-11-29', acheteur: { nom: 'Rive SARL', siren: '732829320', adresse: { ligne1: '1 quai', cp: '69002', ville: 'Lyon', pays: 'FR' } },
  lignes: [{ libelle: 'Pose', quantite: 2, prix_ht: 100, taux: 20 }, { libelle: 'Livre', quantite: 1, prix_ttc: 10.55, taux: 5.5 }], deja_paye: 50 };
const balise = (xml: string, b: string) => new RegExp(`<ram:${b}(?: [^>]*)?>([^<]+)</ram:${b}>`).exec(xml)?.[1];

describe('la facture électronique d’une app', () => {
  it('le XML tient le schéma CII D16B ; le reste dû est le total moins ce qui est payé', () => {
    const f = lireLaFactureDUneApp(FACTURE);
    if (!f.lu) throw new Error(f.pourquoi);
    const x = leXmlDUneFacture(APP as never, f.valeur);
    if (x.forme !== 'xml') throw new Error(x.manques.join());
    if (XMLLINT) expect(valide(x.xml)).toBe('valide');
    expect(balise(x.xml, 'GrandTotalAmount')).toBe('250.55');
    expect(balise(x.xml, 'TotalPrepaidAmount')).toBe('50.00');
    expect(balise(x.xml, 'DuePayableAmount')).toBe('200.55');
    expect(x.xml).toContain('<ram:ID>2026-014</ram:ID>');
    expect(x.xml).toContain('Atelier Exemple SAS');
  });
  it('le vendeur n’est jamais inventé : sans editeur, ni pays, ni régime, le manque est nommé', () => {
    const f = lireLaFactureDUneApp(FACTURE);
    if (!f.lu) throw new Error(f.pourquoi);
    expect(leXmlDUneFacture({ nom: 'A', editeur: undefined, vente: undefined } as never, f.valeur)).toMatchObject({ forme: 'manque',
      manques: [expect.stringMatching(/nom légal/), expect.stringMatching(/pays du vendeur/), expect.stringMatching(/régime de TVA/)] });
  });
  it('une forme fausse est refusée en le disant', () => {
    expect(lireLaFactureDUneApp({ ...FACTURE, date: '29/11/2026' })).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/YYYY-MM-DD/) });
    expect(lireLaFactureDUneApp({ ...FACTURE, lignes: [{ libelle: 'x', taux: 20 }] })).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/prix_ttc.*prix_ht/) });
    expect(lireLaFactureDUneApp({ ...FACTURE, lignes: [] }).lu).toBe(false);
  });
  it('par le protocole : rendu à l’agent, au journal ; un manque refuse avec ce qui manque', async () => {
    const b = (manifeste: unknown) => lesBriquesReelles({ base: {} as never, schema: 's', compte: 'c', cleIA: null, modele: 'm', plafondIA: async () => ({ lu: true, valeur: true }),
      connecteurs: () => ({}) as never, proprietaire: 'c', comptesQuiOntRelie: async () => ({ lu: true, valeur: [] }), projet: 'p', pieces: {} as never,
      secret: async () => ({ lu: true, valeur: null }), plafondDEnvoi: async () => ({ lu: true, valeur: true }), manifeste: async () => ({ lu: true, valeur: manifeste as never }) });
    const c = nouveauxCompteurs(true);
    expect(await executer('facture', { facture: FACTURE }, b(APP), c)).toMatchObject({ lu: true, valeur: { numero: '2026-014', xml: expect.stringContaining('CrossIndustryInvoice') } });
    expect(c.journal).toEqual(['facture 2026-014 → Factur-X XML ready']);
    expect(await executer('facture', { facture: FACTURE }, b({ nom: 'A' }), nouveauxCompteurs())).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/not compliant yet.*nom légal/) });
  });
});

describe('le connecteur dépose un XML ou un fichier', () => {
  it('un texte part tel quel avec son type ; un fichier part en multipart avec ses champs', () => {
    expect(leCorpsDeLAppel({ requete: '<x/>', type: 'application/xml' }, 'f')).toEqual({ ok: true, valeur: { corps: '<x/>', type: 'application/xml' } });
    expect(leCorpsDeLAppel({ requete: { a: 1 } }, 'f')).toEqual({ ok: true, valeur: { corps: '{"a":1}', type: 'application/json' } });
    expect(leCorpsDeLAppel({ requete: '<x/>', type: 'pas un type' }, 'f').ok).toBe(false);
    const m = leCorpsDeLAppel({ requete: { destinataire: '732829320' }, fichier: { champ: 'file', nom: 'f"1.xml', type: 'application/xml', octets: new Uint8Array(Buffer.from('<x/>')) } }, 'BND');
    if (!m.ok || !m.valeur) throw new Error('refusé');
    expect(m.valeur.type).toBe('multipart/form-data; boundary=BND');
    expect(Buffer.from(m.valeur.corps as Uint8Array).toString()).toBe('--BND\r\nContent-Disposition: form-data; name="destinataire"\r\n\r\n732829320\r\n'
      + '--BND\r\nContent-Disposition: form-data; name="file"; filename="f_1.xml"\r\nContent-Type: application/xml\r\n\r\n<x/>\r\n--BND--\r\n');
  });
  it('un agent dépose le XML chez la PDP par son connecteur, avec la clé du propriétaire', async () => {
    const vus: { url: string; o: OptionsSortie }[] = [];
    const deps = {
      noms: async () => ({ ok: true as const, valeur: ['pdp'] }),
      lire: async () => ({ ok: true as const, valeur: { nom: 'pdp', libelle: null, baseUrl: 'https://api.pdp.example/v1', acces: { mode: 'bearer' } as never, cle: 'sk_pdp' } }),
      sortir: (url: string, o: OptionsSortie) => { vus.push({ url, o }); return fetchSortant(url, { ...o, resolveur: async () => ['142.250.0.1'], transport: (async () => Response.json({ id: 'inv_1' })) as unknown as typeof fetch }); },
    };
    const b: Briques = lesBriquesReelles({ base: {} as never, schema: 's', compte: 'c', cleIA: null, modele: 'm', plafondIA: async () => ({ lu: true, valeur: true }),
      connecteurs: () => deps, proprietaire: 'c', comptesQuiOntRelie: async () => ({ lu: true, valeur: [] }), projet: 'p', pieces: {} as never,
      secret: async () => ({ lu: true, valeur: null }), plafondDEnvoi: async () => ({ lu: true, valeur: true }) });
    const r = await executer('connecteur', { nom: 'pdp', chemin: '/invoices', methode: 'POST', fichier: { nom: '2026-014.xml', type: 'application/xml', contenu: Buffer.from('<x/>').toString('base64') } }, b, nouveauxCompteurs());
    expect(r).toMatchObject({ lu: true, valeur: { ok: true, statut: 200, donnees: { id: 'inv_1' } } });
    expect(vus[0]!.url).toBe('https://api.pdp.example/v1/invoices');
    expect(vus[0]!.o.entetes!['content-type']).toMatch(/^multipart\/form-data; boundary=vavi-/);
    expect(Buffer.from(vus[0]!.o.corps as Uint8Array).toString()).toContain('filename="2026-014.xml"');
    // La même porte, sans agent : un appel ordinaire en JSON reste ce qu'il était.
    const j = await appelerUnConnecteur('pdp', { chemin: '/x', methode: 'POST', requete: { a: 1 } }, deps);
    expect(j.ok).toBe(true);
    expect(vus[1]!.o).toMatchObject({ corps: '{"a":1}', entetes: { 'content-type': 'application/json' } });
  });
});
