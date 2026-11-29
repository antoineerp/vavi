/**
 * LA FACTURE HYBRIDE D'UN AGENT (Antoine, 29/11 : « enchaîne ») — `ctx.facture.electronique(f, { pdf })` rend le PDF de
 * l'agent devenu Factur-X : PDF/A-3 B qui porte `factur-x.xml` (AFRelationship Alternative), XMP accordé à Info, sRGB en
 * OutputIntent, identifiant, en-tête 1.7 ; une police EMPLOYÉE non embarquée refuse en la nommant, une police seulement
 * listée (jsPDF en liste quatorze) est ôtée. Rougit sur le code d'avant : le PDF était ignoré, seul le XML revenait.
 */
import { describe, expect, it } from 'vitest';
import { PDFDict, PDFDocument, PDFName, PDFRawStream, rgb, StandardFonts, decodePDFRawStream } from 'pdf-lib';
import { executer, nouveauxCompteurs } from '@/lib/agents/le-protocole';
import { lesBriquesReelles } from '@/lib/agents/les-briques';
import { leProfilSRGB, lePdfFacturX, NOM_DU_XML } from '@/lib/vente/le-pdf-factur-x';

const APP = { nom: 'Atelier', editeur: { nom: 'Atelier Exemple SAS', adresse: '3 rue du Port, 44000 Nantes', immatriculation: '732 829 320 00074', tva: 'FR44732829320', courriel: 'contact@exemple.fr' } };
const FACTURE = { numero: '2026-014', date: '2026-11-29', acheteur: { nom: 'Rive SARL', siren: '732829320', adresse: { ligne1: '1 quai', cp: '69002', ville: 'Lyon', pays: 'FR' } },
  lignes: [{ libelle: 'Pose', quantite: 2, prix_ht: 100, taux: 20 }] };
const XML = '<?xml version="1.0" encoding="UTF-8"?><rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100"/>';

/** Un PDF dessiné sans texte ; `liste` : une police standard déclarée sur la page sans être employée (comme jsPDF). */
async function unDessin(o: { texte?: boolean; liste?: boolean } = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const p = doc.addPage([595, 842]);
  p.drawRectangle({ x: 40, y: 700, width: 200, height: 40, color: rgb(0.8, 0.1, 0.1) });
  if (o.texte) p.drawText('Facture 2026-014', { x: 40, y: 760, size: 18, font: await doc.embedFont(StandardFonts.Helvetica) });
  if (o.liste) {
    const r = p.node.Resources()!;
    r.set(PDFName.of('Font'), doc.context.obj({ F9: doc.context.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Courier' }) }));
  }
  return doc.save();
}
const latin1 = (b: Uint8Array) => new TextDecoder('latin1').decode(b);

describe('la facture hybride', () => {
  it('le profil sRGB : un ICC v2 bien formé (taille, signature, classe écran, RGB vers XYZ)', () => {
    const icc = leProfilSRGB();
    const v = new DataView(icc.buffer, icc.byteOffset, icc.byteLength);
    expect(v.getUint32(0)).toBe(icc.byteLength);
    expect(latin1(icc.slice(36, 40))).toBe('acsp');
    expect([icc[8], icc[9]]).toEqual([2, 0x10]);
    expect(latin1(icc.slice(12, 24))).toBe('mntrRGB XYZ ');
    expect(v.getUint32(128)).toBe(9);
  });

  it('le PDF devient PDF/A-3 qui porte factur-x.xml, sans que le dessin change', async () => {
    const avant = await unDessin({ liste: true });
    const r = await lePdfFacturX(avant, XML, { numero: '2026-014', vendeur: 'Atelier Exemple SAS', date: new Date('2026-11-29T10:00:00Z') });
    if (!r.lu) throw new Error(r.pourquoi);
    expect(latin1(r.valeur.slice(0, 8))).toBe('%PDF-1.7');
    const doc = await PDFDocument.load(r.valeur, { updateMetadata: false });
    const cat = doc.catalog;
    // Le XML attaché, en AF, « Alternative ».
    const af = cat.lookup(PDFName.of('AF')) as unknown as { get(i: number): unknown; size(): number };
    expect(af.size()).toBe(1);
    const spec = doc.context.lookup(af.get(0) as never) as PDFDict;
    expect(spec.get(PDFName.of('AFRelationship'))?.toString()).toBe('/Alternative');
    expect(spec.get(PDFName.of('F'))?.toString()).toBe(`(${NOM_DU_XML})`);
    const ef = (spec.lookup(PDFName.of('EF')) as PDFDict).lookup(PDFName.of('F')) as PDFRawStream;
    expect(new TextDecoder().decode(decodePDFRawStream(ef).decode())).toBe(XML);
    // XMP : PDF/A-3 B et Factur-X EN 16931, accordés à Info.
    const xmp = latin1((cat.lookup(PDFName.of('Metadata')) as PDFRawStream).contents);
    expect(xmp).toContain('<pdfaid:part>3</pdfaid:part><pdfaid:conformance>B</pdfaid:conformance>');
    expect(xmp).toContain('<fx:ConformanceLevel>EN 16931</fx:ConformanceLevel>');
    expect(xmp).toContain('<xmp:CreateDate>2026-11-29T10:00:00Z</xmp:CreateDate>');
    expect(doc.getTitle()).toBe('Facture 2026-014');
    expect(doc.getProducer()).toBe('vavi');
    expect(doc.getAuthor()).toBe('Atelier Exemple SAS');
    // sRGB en OutputIntent, identifiant du fichier.
    const oi = (cat.lookup(PDFName.of('OutputIntents')) as unknown as { lookup(i: number): PDFDict }).lookup(0);
    expect(oi.get(PDFName.of('S'))?.toString()).toBe('/GTS_PDFA1');
    expect(latin1(r.valeur)).toMatch(/\/ID \[ ?<[0-9A-F]{32}> ?<[0-9A-F]{32}> ?\]/);
    // Le dessin est intact ; la police listée sans être employée est ôtée.
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getPage(0).node.Resources()!.lookup(PDFName.of('Font'), PDFDict).has(PDFName.of('F9'))).toBe(false);
  });

  it('une police employée mais non embarquée refuse, nommée ; un PDF illisible refuse', async () => {
    const r = await lePdfFacturX(await unDessin({ texte: true }), XML, { numero: '1', vendeur: 'A' });
    expect(r).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/« Helvetica ».*not embedded.*addFont/) });
    expect(await lePdfFacturX(new TextEncoder().encode('pas un pdf'), XML, { numero: '1', vendeur: 'A' })).toMatchObject({ lu: false, pourquoi: expect.stringContaining('cannot be read') });
  });

  it('par le protocole : le PDF de l’agent revient hybride, au journal ; sans PDF, le XML seul comme avant', async () => {
    const b = lesBriquesReelles({ base: {} as never, schema: 's', compte: 'c', cleIA: null, modele: 'm', plafondIA: async () => ({ lu: true, valeur: true }),
      connecteurs: () => ({}) as never, proprietaire: 'c', comptesQuiOntRelie: async () => ({ lu: true, valeur: [] }), projet: 'p', pieces: {} as never,
      secret: async () => ({ lu: true, valeur: null }), plafondDEnvoi: async () => ({ lu: true, valeur: true }), manifeste: async () => ({ lu: true, valeur: APP as never }) });
    const c = nouveauxCompteurs(true);
    const pdf = Buffer.from(await unDessin()).toString('base64');
    const r = await executer('facture', { facture: FACTURE, pdf: { nom: 'facture.pdf', contenu: pdf } }, b, c);
    if (!r.lu) throw new Error(r.pourquoi);
    const h = r.valeur as { numero: string; xml: string; pdf: string };
    expect(h.numero).toBe('2026-014');
    expect(h.xml).toContain('CrossIndustryInvoice');
    expect(Buffer.from(h.pdf, 'base64').subarray(0, 8).toString('latin1')).toBe('%PDF-1.7');
    expect(c.journal[0]).toMatch(/^facture 2026-014 → Factur-X PDF\/A-3 ready \(\d+ KB, XML inside\)$/);
    const seul = await executer('facture', { facture: FACTURE }, b, nouveauxCompteurs());
    expect(seul).toMatchObject({ lu: true, valeur: { numero: '2026-014' } });
    expect((seul as { valeur: object }).valeur).not.toHaveProperty('pdf');
    expect(await executer('facture', { facture: FACTURE, pdf: { contenu: 'pas du base64 !' } }, b, nouveauxCompteurs())).toMatchObject({ lu: false, pourquoi: expect.stringContaining('facture.electronique: pdf:') });
  });
});
