/**
 * LA FACTURE HYBRIDE (Antoine, 29/11 : « enchaîne ») — le PDF que l'agent a dessiné (jsPDF…) devient une facture Factur-X :
 * un PDF/A-3 (niveau B) qui porte son XML CII `factur-x.xml` (AFRelationship « Alternative », profil EN 16931). La
 * plateforme n'en change pas le dessin : elle y attache le XML, pose ce que PDF/A-3 exige autour (métadonnées XMP
 * accordées au dictionnaire Info, profil de couleur sRGB en OutputIntent, identifiant du fichier, en-tête 1.7) et refuse
 * ce qu'elle ne peut pas rendre conforme sans redessiner : une police non embarquée (dite par son nom), un PDF chiffré.
 * CE QU'IL REMPLACE (interdit 9) : la facture d'un agent ne partait qu'en XML seul (`ctx.facture.electronique`).
 */
import { createHash, randomBytes } from 'node:crypto';
import { AFRelationship, decodePDFRawStream, PDFArray, PDFHeader, PDFDict, PDFRawStream, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFRef, PDFString, type PDFObject } from 'pdf-lib';

type Issue<T> = { readonly lu: true; readonly valeur: T } | { readonly lu: false; readonly pourquoi: string };

export const NOM_DU_XML = 'factur-x.xml';
const ESPACE_FX = 'urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#';

/* ---------- Le profil sRGB (ICC v2, matrice et courbe), écrit ici plutôt que copié : aucun fichier sous licence. ---------- */

const s15 = (x: number): number[] => { const v = Math.round(x * 65536) | 0; return [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]; };
const u32 = (v: number): number[] => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
const ascii = (t: string): number[] => [...t].map((c) => c.charCodeAt(0));
const aligne = (b: number[]): number[] => (b.length % 4 ? [...b, ...new Array(4 - (b.length % 4)).fill(0)] : b);

/** PUR — un profil ICC v2 sRGB IEC 61966-2.1 (primaires adaptées D50, Bradford ; courbe sRGB en 1 024 points). */
export function leProfilSRGB(): Uint8Array {
  const nom = 'sRGB IEC61966-2.1';
  const desc = aligne([...ascii('desc'), 0, 0, 0, 0, ...u32(nom.length + 1), ...ascii(nom), 0, ...u32(0), ...u32(0), 0, 0, 0, ...new Array(67).fill(0)]);
  const cprt = aligne([...ascii('text'), 0, 0, 0, 0, ...ascii('No copyright, use freely'), 0]);
  const xyz = (x: number, y: number, z: number) => [...ascii('XYZ '), 0, 0, 0, 0, ...s15(x), ...s15(y), ...s15(z)];
  const points = Array.from({ length: 1024 }, (_, i) => { const c = i / 1023; const l = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; return Math.round(l * 65535); });
  const trc = aligne([...ascii('curv'), 0, 0, 0, 0, ...u32(points.length), ...points.flatMap((p) => [(p >>> 8) & 255, p & 255])]);
  const tags: [string, number[]][] = [['desc', desc], ['cprt', cprt], ['wtpt', xyz(0.9642, 1, 0.8249)],
    ['rXYZ', xyz(0.4361, 0.2225, 0.0139)], ['gXYZ', xyz(0.3851, 0.7169, 0.0971)], ['bXYZ', xyz(0.1431, 0.0606, 0.7141)], ['rTRC', trc]];
  const table = 4 + 12 * (tags.length + 2);
  let pos = 128 + table;
  const entrees: number[] = [];
  const corps: number[] = [];
  let posTrc = 0;
  for (const [sig, d] of tags) {
    entrees.push(...ascii(sig), ...u32(pos), ...u32(d.length));
    if (sig === 'rTRC') posTrc = pos;
    corps.push(...d); pos += d.length;
  }
  // gTRC et bTRC pointent la même courbe que rTRC (permis par ICC : des balises partagent leurs données).
  for (const sig of ['gTRC', 'bTRC']) entrees.push(...ascii(sig), ...u32(posTrc), ...u32(trc.length));
  const taille = pos;
  // L'en-tête (128 octets) : taille, CMM, version 2.1, classe écran, RGB vers XYZ, date (2026-01-01), « acsp », plateforme,
  // drapeaux, fabricant, modèle, attributs (8), intention, illuminant D50, créateur, identifiant (16), réservé (28).
  const tete = [...u32(taille), ...u32(0), 2, 0x10, 0, 0, ...ascii('mntr'), ...ascii('RGB '), ...ascii('XYZ '),
    0x07, 0xea, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, ...ascii('acsp'), ...u32(0), ...u32(0), ...u32(0), ...u32(0), ...u32(0), ...u32(0),
    ...u32(0), ...s15(0.9642), ...s15(1), ...s15(0.8249), ...u32(0), ...new Array(16).fill(0), ...new Array(28).fill(0)];
  if (tete.length !== 128) throw new Error(`en-tête ICC de ${tete.length} octets`);
  return Uint8Array.from([...tete, ...u32(tags.length + 2), ...entrees, ...corps]);
}

/* ---------- Les polices : PDF/A exige chacune embarquée. ---------- */

const PROGRAMMES = ['FontFile', 'FontFile2', 'FontFile3'].map((n) => PDFName.of(n));

/** Les noms de police qu'un flux de contenu emploie (« /F1 12 Tf »). */
const POLICE_EMPLOYEE = /\/([^\s/[\]()<>{}%]+)\s+-?[\d.]+\s+Tf\b/g;
function lesNomsEmployes(flux: readonly PDFObject[], ctx: PDFDocument['context']): Set<string> {
  const noms = new Set<string>();
  for (const f of flux) {
    const s = f instanceof PDFRef ? ctx.lookup(f) : f;
    if (!(s instanceof PDFRawStream)) continue;
    let texte: string;
    try { texte = new TextDecoder('latin1').decode(decodePDFRawStream(s).decode()); } catch { texte = new TextDecoder('latin1').decode(s.contents); }
    for (const m of texte.matchAll(POLICE_EMPLOYEE)) noms.add(m[1]!);
  }
  return noms;
}

/**
 * Les polices que le texte EMPLOIE sans qu'elles soient embarquées (leur nom), pages et formes comprises. Une police
 * listée mais jamais employée (jsPDF en déclare quatorze sur chaque page) est ôtée de la liste : le dessin n'en dépend pas.
 */
function lesPolicesNonEmbarquees(doc: PDFDocument): string[] {
  const ctx = doc.context;
  const manque = new Set<string>();
  const dict = (o: PDFObject | undefined): PDFDict | undefined => { const v = o instanceof PDFRef ? ctx.lookup(o) : o; return v instanceof PDFDict ? v : undefined; };
  const embarquee = (f: PDFDict): boolean => {
    const sous = f.get(PDFName.of('Subtype'))?.toString();
    if (sous === '/Type3') return true;
    const cible = sous === '/Type0' ? dict((f.lookup(PDFName.of('DescendantFonts')) as PDFArray | undefined)?.get(0)) : f;
    const d = cible ? dict(cible.get(PDFName.of('FontDescriptor'))) : undefined;
    return Boolean(d && PROGRAMMES.some((p) => d.has(p)));
  };
  // Chaque dictionnaire de ressources, avec les flux qui le lisent (une page partage souvent le sien avec les autres).
  const lecteurs = new Map<PDFDict, PDFObject[]>();
  const formes = (r: PDFDict, vu: Set<PDFDict>) => {
    if (vu.has(r)) return;
    vu.add(r);
    for (const [, v] of dict(r.get(PDFName.of('XObject')))?.entries() ?? []) {
      const x = v instanceof PDFRef ? ctx.lookup(v) : v;
      if (!(x instanceof PDFRawStream) || x.dict.get(PDFName.of('Subtype'))?.toString() !== '/Form') continue;
      const sa = dict(x.dict.get(PDFName.of('Resources'))) ?? r;
      lecteurs.set(sa, [...(lecteurs.get(sa) ?? []), x]);
      formes(sa, vu);
    }
  };
  const vu = new Set<PDFDict>();
  for (const p of doc.getPages()) {
    const r = p.node.Resources();
    if (!r) continue;
    const c = p.node.Contents();
    const flux = c instanceof PDFArray ? c.asArray() : c ? [c] : [];
    lecteurs.set(r, [...(lecteurs.get(r) ?? []), ...flux]);
    formes(r, vu);
  }
  for (const [r, flux] of lecteurs) {
    const polices = dict(r.get(PDFName.of('Font')));
    if (!polices) continue;
    const employes = lesNomsEmployes(flux, ctx);
    for (const [nom, v] of polices.entries()) {
      const n = nom.toString().slice(1);
      if (!employes.has(n)) { polices.delete(nom); continue; }
      const f = dict(v);
      if (f && !embarquee(f)) manque.add((f.get(PDFName.of('BaseFont'))?.toString() ?? `/${n}`).slice(1));
    }
  }
  return [...manque];
}

/* ---------- Les métadonnées : XMP et Info disent la même chose. ---------- */

const enXml = (t: string): string => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const isoUtc = (d: Date): string => `${d.toISOString().slice(0, 19)}Z`;

export function leXmp(o: { readonly titre: string; readonly auteur: string; readonly sujet: string; readonly date: Date }): string {
  const prop = (nom: string, desc: string) => `<rdf:li rdf:parseType="Resource"><pdfaProperty:name>${nom}</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>${desc}</pdfaProperty:description></rdf:li>`;
  return `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/"><pdfaid:part>3</pdfaid:part><pdfaid:conformance>B</pdfaid:conformance></rdf:Description>
<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:format>application/pdf</dc:format><dc:title><rdf:Alt><rdf:li xml:lang="x-default">${enXml(o.titre)}</rdf:li></rdf:Alt></dc:title><dc:creator><rdf:Seq><rdf:li>${enXml(o.auteur)}</rdf:li></rdf:Seq></dc:creator><dc:description><rdf:Alt><rdf:li xml:lang="x-default">${enXml(o.sujet)}</rdf:li></rdf:Alt></dc:description></rdf:Description>
<rdf:Description rdf:about="" xmlns:pdf="http://ns.adobe.com/pdf/1.3/"><pdf:Producer>vavi</pdf:Producer></rdf:Description>
<rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/"><xmp:CreatorTool>vavi</xmp:CreatorTool><xmp:CreateDate>${isoUtc(o.date)}</xmp:CreateDate><xmp:ModifyDate>${isoUtc(o.date)}</xmp:ModifyDate></rdf:Description>
<rdf:Description rdf:about="" xmlns:pdfaExtension="http://www.aiim.org/pdfa/ns/extension/" xmlns:pdfaSchema="http://www.aiim.org/pdfa/ns/schema#" xmlns:pdfaProperty="http://www.aiim.org/pdfa/ns/property#"><pdfaExtension:schemas><rdf:Bag><rdf:li rdf:parseType="Resource"><pdfaSchema:schema>Factur-X PDFA Extension Schema</pdfaSchema:schema><pdfaSchema:namespaceURI>${ESPACE_FX}</pdfaSchema:namespaceURI><pdfaSchema:prefix>fx</pdfaSchema:prefix><pdfaSchema:property><rdf:Seq>${prop('DocumentFileName', 'The name of the embedded XML document')}${prop('DocumentType', 'The type of the hybrid document in capital letters, e.g. INVOICE or ORDER')}${prop('Version', 'The actual version of the standard applying to the embedded XML document')}${prop('ConformanceLevel', 'The conformance level of the embedded XML document')}</rdf:Seq></pdfaSchema:property></rdf:li></rdf:Bag></pdfaExtension:schemas></rdf:Description>
<rdf:Description rdf:about="" xmlns:fx="${ESPACE_FX}"><fx:DocumentType>INVOICE</fx:DocumentType><fx:DocumentFileName>${NOM_DU_XML}</fx:DocumentFileName><fx:Version>1.0</fx:Version><fx:ConformanceLevel>EN 16931</fx:ConformanceLevel></rdf:Description>
</rdf:RDF></x:xmpmeta>
<?xpacket end="w"?>`;
}

/** Ce que PDF/A interdit et qu'on ôte sans toucher au dessin : du JavaScript, une ouverture qui lance une action. */
function oterLesActions(doc: PDFDocument): void {
  const cat = doc.catalog;
  const noms = cat.lookupMaybe(PDFName.of('Names'), PDFDict);
  noms?.delete(PDFName.of('JavaScript'));
  const ouvre = cat.get(PDFName.of('OpenAction'));
  const o = ouvre instanceof PDFRef ? doc.context.lookup(ouvre) : ouvre;
  if (o instanceof PDFDict) cat.delete(PDFName.of('OpenAction'));
  cat.delete(PDFName.of('AA'));
  // Une annotation s'imprime telle qu'elle se voit (PDF/A : drapeau Print levé, jamais Hidden ni Invisible).
  for (const p of doc.getPages()) {
    const annots = p.node.Annots();
    for (let i = 0; i < (annots?.size() ?? 0); i++) {
      const a = annots!.lookup(i);
      if (!(a instanceof PDFDict)) continue;
      const f = (a.get(PDFName.of('F')) as PDFNumber | undefined)?.asNumber() ?? 0;
      a.set(PDFName.of('F'), PDFNumber.of((f | 4) & ~3 & ~32));
    }
  }
}

/**
 * Le PDF de l'agent et le XML de sa facture → la facture hybride. Refus nommé si le PDF ne se lit pas, s'il est chiffré, ou
 * si une police n'y est pas embarquée (PDF/A l'exige ; la plateforme ne redessine pas un texte).
 */
export async function lePdfFacturX(pdf: Uint8Array, xml: string, o: { readonly numero: string; readonly vendeur: string; readonly date?: Date }): Promise<Issue<Uint8Array>> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(pdf, { updateMetadata: false });
  } catch (x) {
    const m = String((x as Error)?.message ?? x);
    return { lu: false, pourquoi: /encrypt/i.test(m) ? 'the PDF is encrypted: give it without a password' : `the PDF cannot be read (${m.slice(0, 120)})` };
  }
  if (doc.isEncrypted) return { lu: false, pourquoi: 'the PDF is encrypted: give it without a password' };
  const nues = lesPolicesNonEmbarquees(doc);
  if (nues.length) {
    return { lu: false, pourquoi: `the font${nues.length > 1 ? 's' : ''} ${nues.map((n) => `« ${n} »`).join(', ')} ${nues.length > 1 ? 'are' : 'is'} not embedded in the PDF, and an e-invoice (PDF/A-3) embeds every font: with jsPDF, load a .ttf font (doc.addFileToVFS, doc.addFont, doc.setFont) and use it everywhere, autoTable included (styles: { font }) with its bold variant too (doc.addFont(file, name, 'bold')): the table headers are bold; a package of .ttf files: dejavu-fonts-ttf` };
  }
  const date = o.date ?? new Date();
  const ctx = doc.context;
  const titre = `Facture ${o.numero}`, sujet = `Facture ${o.numero} (Factur-X EN 16931)`;

  oterLesActions(doc);
  await doc.attach(new TextEncoder().encode(xml), NOM_DU_XML, { mimeType: 'text/xml', description: 'Factur-X', creationDate: date, modificationDate: date, afRelationship: AFRelationship.Alternative });

  // Info, refait : seulement ce que le XMP dit aussi (PDF/A : les deux concordent).
  const info = ctx.obj({}) as PDFDict;
  const quand = PDFString.fromDate(date);
  info.set(PDFName.of('Title'), PDFHexString.fromText(titre));
  info.set(PDFName.of('Author'), PDFHexString.fromText(o.vendeur));
  info.set(PDFName.of('Subject'), PDFHexString.fromText(sujet));
  info.set(PDFName.of('Producer'), PDFString.of('vavi'));
  info.set(PDFName.of('Creator'), PDFString.of('vavi'));
  info.set(PDFName.of('CreationDate'), quand);
  info.set(PDFName.of('ModDate'), quand);
  const ancien = ctx.trailerInfo.Info;
  if (ancien instanceof PDFRef) ctx.delete(ancien);
  ctx.trailerInfo.Info = ctx.register(info);

  const xmp = ctx.stream(new TextEncoder().encode(leXmp({ titre, auteur: o.vendeur, sujet, date })), { Type: 'Metadata', Subtype: 'XML' });
  doc.catalog.set(PDFName.of('Metadata'), ctx.register(xmp));

  const icc = ctx.flateStream(leProfilSRGB(), { N: 3 });
  const intention = ctx.obj({ Type: 'OutputIntent', S: 'GTS_PDFA1', OutputConditionIdentifier: PDFString.of('sRGB IEC61966-2.1'), Info: PDFString.of('sRGB IEC61966-2.1'), RegistryName: PDFString.of('http://www.color.org'), DestOutputProfile: ctx.register(icc) });
  doc.catalog.set(PDFName.of('OutputIntents'), ctx.obj([intention]));

  const id = createHash('md5').update(xml).update(randomBytes(16)).digest('hex').toUpperCase();
  ctx.trailerInfo.ID = ctx.obj([PDFHexString.of(id), PDFHexString.of(id)]);

  // pdf-lib récrit l'en-tête du PDF lu (jsPDF : 1.3) ; un fichier joint en AF est du PDF 1.7.
  ctx.header = PDFHeader.forVersion(1, 7);
  return { lu: true, valeur: await doc.save({ useObjectStreams: false, updateFieldAppearances: false }) };
}
