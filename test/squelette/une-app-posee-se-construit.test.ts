/**
 * Une app posée par vavi se construit : le figé dérivé d'app.json, plus ce que Claude écrit (le chrome et une page),
 * passe `tsc` et `vite build` dans l'atelier, et le build rend la page et ses faits. Sans cet essai, le gabarit copié
 * pourrait ne plus construire sans qu'aucun test le voie. Il tourne quand `VAVI_BATIR=oui` (la CI le pose).
 */
import { describe, expect, it } from 'vitest';
import { construireLApp } from '@/lib/atelier/construire';
import { lancerUnAgent } from '@/lib/agents/le-moteur';
import { ceQueLAppTire, poserLeFige } from '@/squelette/poser';
import { unManifeste } from '../aides/un-manifeste';

const CHROME = "import type { ChromeProps } from '@/briques/chrome';\nexport default function Chrome({ children }: ChromeProps) {\n  return <><header>Essai</header><main>{children}</main></>;\n}\n";
const ACCUEIL = "import { PUBLIC } from '@/lib/acces';\nexport const acces = PUBLIC;\nexport default function Accueil() {\n  return <section><h1>Bienvenue</h1><p>Une page posée par Claude.</p></section>;\n}\n";

describe.runIf(process.env.VAVI_BATIR === 'oui')('une app posée se construit', () => {
  it('l’arbre que l’app tire passe tsc puis vite build, et le build rend la page et ses faits', async () => {
    const m = unManifeste({ nature: 'site', nom: 'Essai de build' });
    const arbre = poserLeFige(m);
    arbre.set('src/Chrome.tsx', CHROME);
    arbre.set('src/pages/index.tsx', ACCUEIL);
    const c = await construireLApp(ceQueLAppTire(arbre, m));
    if (!c.construite) throw new Error(JSON.stringify(c.ecarts));
    expect(c.dist.get('index.html')!.toString()).toContain('<title>Essai de build</title>');
    expect(c.faits).not.toBeNull();
  }, 600_000);

  // 08/12 (Antoine, variantes de sections) : le réglage posé par la console dans `src/sections.json` arrive dans le build.
  it('une section nommée lit sa mise en page dans src/sections.json', async () => {
    const m = unManifeste({ nature: 'site', nom: 'Essai sections' });
    const arbre = poserLeFige(m);
    arbre.set('src/Chrome.tsx', CHROME);
    arbre.set('src/pages/index.tsx', "import { PUBLIC } from '@/lib/acces';\nimport { SectionIllustree } from '@/briques/vitrine';\nexport const acces = PUBLIC;\nexport default function Accueil() {\n  return <SectionIllustree section=\"chambres\" titre=\"Nos chambres\" texte=\"Une phrase.\" visuel={<div />} />;\n}\n");
    arbre.set('src/sections.json', JSON.stringify({ chambres: { visuel: 'gauche', espacement: 'ample' } }));
    const c = await construireLApp(ceQueLAppTire(arbre, m));
    if (!c.construite) throw new Error(JSON.stringify(c.ecarts));
    const code = [...c.dist.entries()].filter(([f]) => f.endsWith('.js')).map(([, v]) => v.toString()).join('\n');
    expect(code.includes('data-section'), 'data-section').toBe(true);
    expect(code.includes('visuel:"gauche",espacement:"ample"'), 'le réglage de chambres').toBe(true);
  }, 600_000);

  // 08/12 (Antoine, « une vraie gestion de planning ») : le sélecteur de créneaux du visiteur et le calendrier semaine/mois
  // se construisent dans une app qui réserve.
  it('<Disponibilites> et <Calendrier vue="semaine"> se construisent', async () => {
    const m = unManifeste({ nature: 'site', nom: 'Essai planning',
      roles: [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }],
      tables: [{ nom: 'rdv', libelle: 'Rendez-vous', appartenance: 'personnelle', lecture: ['gerant'], ecriture: ['gerant', 'visiteur'],
        champs: [{ nom: 'nom', libelle: 'Nom', type: 'texte', obligatoire: true }, { nom: 'debut', libelle: 'Début', type: 'date_heure', obligatoire: true },
          { nom: 'fin', libelle: 'Fin', type: 'date_heure', obligatoire: true }],
        periode: { debut: 'debut', fin: 'fin', libelle: 'nom', exclusive: true, disponibilites: { horaires: { lun: [['09:00', '18:00']] }, creneau: 30 } } }] });
    const arbre = poserLeFige(m);
    arbre.set('src/Chrome.tsx', CHROME);
    arbre.set('src/pages/index.tsx', "import { PUBLIC } from '@/lib/acces';\nimport { Disponibilites } from '@/briques/Disponibilites';\nimport { Calendrier } from '@/briques/Calendrier';\nexport const acces = PUBLIC;\nexport default function Accueil() {\n  return <section><h1>Réserver</h1><Disponibilites table=\"rdv\" onChoisir={(p) => console.log(p.debut, p.fin)} /><Disponibilites table=\"rdv\" vue=\"jours\" nuits onChoisir={() => undefined} /><Calendrier table=\"rdv\" lignes={[]} date=\"debut\" fin=\"fin\" vue=\"semaine\" /></section>;\n}\n");
    const c = await construireLApp(ceQueLAppTire(arbre, m));
    if (!c.construite) throw new Error(JSON.stringify(c.ecarts));
    const code = [...c.dist.entries()].filter(([f]) => f.endsWith('.js')).map(([, v]) => v.toString()).join('\n');
    for (const t of ['data-disponibilites', 'Semaine précédente']) expect(code.includes(t), t).toBe(true);
  }, 600_000);

  // INCIDENT 04/12 (Antoine, OneBotBike repris dans vavi : « une vieille icône de panier », « on ne voit pas le bouton de
  // connexion ») : le chrome d'une boutique dessine son panier et son compte à l'allure du site (`icone`, `forme`), et une
  // boutique au seul rôle du propriétaire montre « Se connecter » à ses acheteurs.
  it('le chrome d’une boutique donne son icône et sa forme au panier et au compte, et montre « Se connecter »', async () => {
    const m = unManifeste({ nature: 'boutique', nom: 'Essai boutique', fonctions: { panier: true },
      roles: [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }],
      tables: [{ nom: 'velo', libelle: 'Vélos', appartenance: 'publique', lecture: ['visiteur', 'gerant'], ecriture: ['gerant'],
        champs: [{ nom: 'nom', libelle: 'Nom', type: 'texte', obligatoire: true }, { nom: 'prix', libelle: 'Prix', type: 'montant', obligatoire: true }],
        vente: { prix: 'prix', libelle: 'nom' } }],
      vente: { pays: 'FR', devise: 'EUR', livraison: { pays: ['FR'], prix: 0 } } });
    const arbre = poserLeFige(m);
    arbre.set('src/Chrome.tsx', `import { ShoppingCart, CircleUserRound } from 'lucide-react';
import { CommandeDuCompte, LienDuPanier, type ChromeProps } from '@/briques/chrome';
export default function Chrome({ children }: ChromeProps) {
  return <><header><CommandeDuCompte icone={<CircleUserRound aria-hidden data-essai="compte" />} forme="essai-forme-du-compte" /><LienDuPanier icone={<ShoppingCart aria-hidden data-essai="chariot" />} forme="essai-forme-du-panier" /></header><main>{children}</main></>;
}
`);
    arbre.set('src/pages/index.tsx', ACCUEIL);
    const c = await construireLApp(ceQueLAppTire(arbre, m));
    if (!c.construite) throw new Error(JSON.stringify(c.ecarts));
    expect(c.dist.get('index.html')!.toString()).toContain('<title>Essai boutique</title>');
    // INCIDENT 07/12 (Antoine, le panier de OneBotBike : « c'est fade ») : le panier servi dit les étapes de la commande,
    // montre la quantité en − / + et rassure sous le total.
    const code = [...c.dist.entries()].filter(([f]) => f.endsWith('.js')).map(([, v]) => v.toString()).join('\n');
    for (const t of ['Étapes de la commande', 'Un de plus', 'vavi-commande', 'si je ne termine pas ma commande', 'pay/<projet>/reprendre', 'donner-mon-avis']) expect(code.includes(t), t).toBe(true);
  }, 600_000);

  // 09/12 (Antoine, OneBotBike : « je dois créer un article par couleur ? ») : un article à variantes (une table vendue
  // rattachée à la sienne) se construit ; <AjouterAuPanier> lit ses variantes, leur photo, et rend la choisie à la page.
  it('un article à variantes se met au panier par sa variante', async () => {
    const m = unManifeste({ nature: 'boutique', nom: 'Essai variantes', fonctions: { panier: true },
      roles: [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }],
      tables: [{ nom: 'velo', libelle: 'Vélos', appartenance: 'publique', lecture: ['visiteur', 'gerant'], ecriture: ['gerant'],
        champs: [{ nom: 'nom', libelle: 'Nom', type: 'texte', obligatoire: true }, { nom: 'prix', libelle: 'Prix', type: 'montant', obligatoire: true }],
        vente: { prix: 'prix', libelle: 'nom' } },
      { nom: 'couleur', libelle: 'Couleur', appartenance: 'rattachee', parent: 'velo', lecture: ['visiteur', 'gerant'], ecriture: ['gerant'],
        champs: [{ nom: 'nom', libelle: 'Couleur', type: 'texte', obligatoire: true }, { nom: 'prix', libelle: 'Prix', type: 'montant' },
          { nom: 'stock', libelle: 'Stock', type: 'entier' }, { nom: 'photo', libelle: 'Photo', type: 'image' }],
        vente: { prix: 'prix', libelle: 'nom', stock: 'stock' } }],
      vente: { pays: 'FR', devise: 'EUR', livraison: { pays: ['FR'], prix: 0 }, avis: true } });
    const arbre = poserLeFige(m);
    arbre.set('src/Chrome.tsx', CHROME);
    arbre.set('src/pages/index.tsx', "import { useState } from 'react';\nimport { PUBLIC } from '@/lib/acces';\nimport { AjouterAuPanier } from '@/briques/AjouterAuPanier';\nimport { LesAvis } from '@/briques/LesAvis';\nexport const acces = PUBLIC;\nexport default function Accueil() {\n  const [v, choisir] = useState<string>('');\n  return <section><h1>Vélo</h1><p>{v}</p><AjouterAuPanier table=\"velo\" id=\"x\" surChoix={(l) => choisir(String(l?.nom ?? ''))} /><LesAvis table=\"velo\" id=\"x\" /></section>;\n}\n");
    const c = await construireLApp(ceQueLAppTire(arbre, m));
    if (!c.construite) throw new Error(JSON.stringify(c.ecarts));
    const code = [...c.dist.entries()].filter(([f]) => f.endsWith('.js')).map(([, v]) => v.toString()).join('\n');
    for (const t of ['data-variantes-de', 'épuisé', 'Avis d’acheteurs vérifiés', 'pay/<projet>/avis']) expect(code.includes(t), t).toBe(true);
  }, 600_000);

  // 26/11 : un agent (Antoine, « Quatre briques, Claude écrit l'agent ») : son code est typé contre les tables d'app.json,
  // assemblé pour node dans `dist/_agents/`, et tourne ; son erreur dit la ligne de `src/agents/<nom>.ts`.
  it('un agent se construit dans dist/_agents, tourne, et son erreur nomme sa ligne', async () => {
    const m = unManifeste({ nature: 'app', nom: 'Essai agent',
      roles: [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }],
      tables: [{ nom: 'demande', libelle: 'Demandes', appartenance: 'publique', lecture: ['gerant'], ecriture: ['gerant'],
        champs: [{ nom: 'texte', libelle: 'Texte', type: 'texte', obligatoire: true }, { nom: 'urgence', libelle: 'Urgence', type: 'texte' }] }],
      agents: [{ nom: 'tri', libelle: 'Tri', dit: 'Classe les demandes nouvelles.', reveil: { type: 'bouton', par: ['gerant'] } }] });
    const arbre = poserLeFige(m);
    arbre.set('src/Chrome.tsx', CHROME);
    arbre.set('src/pages/index.tsx', "import { PUBLIC } from '@/lib/acces';\nimport { Agent } from '@/briques/Agent';\nexport const acces = PUBLIC;\nexport default function Accueil() {\n  return <section><h1>Tri</h1><Agent nom=\"tri\" /></section>;\n}\n");
    arbre.set('src/agents/tri.ts', [
      "import type { Agent } from '@/lib/agent';",
      'const agent: Agent = async (ctx) => {',
      "  const ds = await ctx.base.lire('demande');",
      "  for (const d of ds) await ctx.base.modifier('demande', d.id, { urgence: (await ctx.ia.texte(d.texte)).slice(0, 10) });",
      "  if (ds.length === 0) throw new Error('rien à classer');",
      '  return `${ds.length} classées`;',
      '};',
      'export default agent;',
      '',
    ].join('\n'));
    const c = await construireLApp(ceQueLAppTire(arbre, m));
    if (!c.construite) throw new Error(JSON.stringify(c.ecarts));
    const code = c.dist.get('_agents/tri.cjs');
    expect(code).toBeDefined();
    const briques = (lignes: unknown[]) => ({ ia: async () => ({ lu: true as const, valeur: 'haute' }), lire: async () => ({ lu: true as const, valeur: lignes }),
      creer: async () => ({ lu: true as const, valeur: 'x' }), modifier: async () => ({ lu: true as const, valeur: null }),
      connecteur: async () => ({ lu: true as const, valeur: { ok: true, statut: 200, corps: '{}' } }),
      courriel: async () => ({ lu: true as const, valeur: { envoye: true, id: null } }), sms: async () => ({ lu: true as const, valeur: { envoye: true, id: null } }), preparer: async () => ({ lu: true as const, valeur: 'v' }), appel: async () => ({ lu: true as const, valeur: { envoye: true, id: null } }),
      fichier: async () => ({ lu: false as const, pourquoi: 'aucun fichier' }),
      comptes: async () => ({ lu: true as const, valeur: [] }), mcp: async () => ({ lu: false as const, pourquoi: '' }),
      web: async () => ({ lu: true as const, valeur: { ok: true, statut: 200, corps: '{}' } }),
      joindre: async () => ({ lu: true as const, valeur: { nom: 'f.pdf', type: 'application/pdf', taille: 1 } }),
      facture: async () => ({ lu: false as const, pourquoi: '' }), voix: async () => ({ lu: false as const, pourquoi: '' }), video: async () => ({ lu: false as const, pourquoi: '' }), page: async () => ({ lu: false as const, pourquoi: "" }) });
    expect(await lancerUnAgent({ code: code!, briques: briques([{ id: 'd1', texte: 'fuite' }]), declencheur: { type: 'essai', entree: '' } })).toMatchObject({ ok: true, resultat: '1 classées' });
    const r = await lancerUnAgent({ code: code!, briques: briques([]), declencheur: { type: 'essai', entree: '' } });
    expect(r).toMatchObject({ ok: false, etape: 'agent', erreur: 'rien à classer' });
    expect(r.ok ? '' : r.pile).toMatch(/src\/agents\/tri\.ts:5/);
  }, 600_000);
  // 29/11 : un agent fait un vrai PDF avec jsPDF du gabarit, le range dans sa ligne et l'envoie ; ses adresses partent avec
  // le build (`dist/_agents/internet.json`).
  it('un agent fabrique un PDF avec jsPDF, le range et le joint ; ses adresses partent avec le build', async () => {
    const m = unManifeste({ nature: 'app', nom: 'Essai devis',
      roles: [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }],
      tables: [{ nom: 'devis', libelle: 'Devis', appartenance: 'publique', lecture: ['gerant'], ecriture: ['gerant'],
        champs: [{ nom: 'numero', libelle: 'Numéro', type: 'texte', obligatoire: true }, { nom: 'pdf', libelle: 'PDF', type: 'fichier' }] }],
      agents: [{ nom: 'devis_pdf', libelle: 'Devis en PDF', dit: 'Fait le PDF de chaque devis et l’envoie.', reveil: { type: 'bouton', par: ['gerant'] }, internet: ['https://api.open-meteo.com/v1'] }] });
    const arbre = poserLeFige(m);
    arbre.set('src/Chrome.tsx', CHROME);
    arbre.set('src/pages/index.tsx', ACCUEIL);
    arbre.set('src/agents/devis_pdf.ts', [
      "import { jsPDF } from 'jspdf';",
      "import { autoTable } from 'jspdf-autotable';",
      "import type { Agent } from '@/lib/agent';",
      'const agent: Agent = async (ctx) => {',
      '  const doc = new jsPDF();',
      "  doc.text('Devis n° 014 — 120,00 €', 14, 20);",
      "  autoTable(doc, { head: [['Article', 'Prix']], body: [['Pose', '120,00 €']], startY: 30 });",
      "  const r = await ctx.fichier.joindre('devis', 'd1', 'pdf', { nom: 'devis-014.pdf', contenu: doc.output('arraybuffer') });",
      "  await ctx.courriel.envoyer({ a: 'client@exemple.fr', sujet: 'Votre devis', texte: 'Ci-joint.', pieces: [{ table: 'devis', id: 'd1', colonne: 'pdf' }] });",
      '  return `${r.type} ${r.taille}`;',
      '};',
      'export default agent;',
      '',
    ].join('\n'));
    const c = await construireLApp(ceQueLAppTire(arbre, m));
    if (!c.construite) throw new Error(JSON.stringify(c.ecarts));
    expect(JSON.parse(c.dist.get('_agents/internet.json')!.toString())).toEqual({ devis_pdf: ['api.open-meteo.com'] });
    const ranges: { nom: string; octets: Uint8Array }[] = [];
    const envoyes: unknown[] = [];
    const r = await lancerUnAgent({ code: c.dist.get('_agents/devis_pdf.cjs')!, declencheur: { type: 'bouton', entree: '' }, briques: {
      ia: async () => ({ lu: false as const, pourquoi: '' }), lire: async () => ({ lu: true as const, valeur: [] }), creer: async () => ({ lu: true as const, valeur: 'x' }),
      modifier: async () => ({ lu: true as const, valeur: null }), connecteur: async () => ({ lu: false as const, pourquoi: '' }), sms: async () => ({ lu: false as const, pourquoi: '' }), preparer: async () => ({ lu: false as const, pourquoi: '' }), appel: async () => ({ lu: false as const, pourquoi: '' }),
      fichier: async () => ({ lu: false as const, pourquoi: '' }), comptes: async () => ({ lu: true as const, valeur: [] }), mcp: async () => ({ lu: false as const, pourquoi: '' }), web: async () => ({ lu: false as const, pourquoi: '' }),
      facture: async () => ({ lu: false as const, pourquoi: '' }), voix: async () => ({ lu: false as const, pourquoi: '' }), video: async () => ({ lu: false as const, pourquoi: '' }), page: async () => ({ lu: false as const, pourquoi: "" }),
      courriel: async (_e, pieces) => { envoyes.push(pieces); return { lu: true as const, valeur: { envoye: true, id: 'e1' } }; },
      joindre: async (_c, f) => { ranges.push(f); return { lu: true as const, valeur: { nom: f.nom, type: f.type, taille: f.octets.byteLength } }; },
    } });
    expect(r).toMatchObject({ ok: true, resultat: expect.stringMatching(/^application\/pdf \d{4,}$/) });
    expect(Buffer.from(ranges[0]!.octets).subarray(0, 5).toString()).toBe('%PDF-');
    expect(envoyes).toEqual([[{ ligne: { table: 'devis', id: 'd1', colonne: 'pdf' } }]]);
  }, 600_000);
  // 25/11 : l'IA servie par vavi, et ce que Claude fait lui-même dans la page (un PDF), compilent dans une app posée.
  it('une page qui appelle l’IA et compose un PDF dans la page se construit', async () => {
    const m = unManifeste({ nature: 'site', nom: 'Essai IA', fonctions: { ia: true } });
    const arbre = poserLeFige(m);
    arbre.set('src/Chrome.tsx', CHROME);
    arbre.set('src/pages/index.tsx', [
      "import { jsPDF } from 'jspdf';",
      "import { capacites } from '@/lib/capacites';",
      "import { PUBLIC } from '@/lib/acces';",
      'export const acces = PUBLIC;',
      'export default function Accueil() {',
      "  const resumer = async () => { const r = await capacites.ia.completer({ prompt: 'Résume' }); if (r.forme === 'donnee') new jsPDF().text(r.donnee, 10, 10).save('resume.pdf'); };",
      '  return <section><h1>Bienvenue</h1><button onClick={() => void resumer()}>Résumer</button></section>;',
      '}',
      '',
    ].join('\n'));
    const c = await construireLApp(ceQueLAppTire(arbre, m));
    if (!c.construite) throw new Error(JSON.stringify(c.ecarts));
  }, 600_000);
  // 26/11 : les sections prêtes (galerie, tarifs et avis lus en base, plan, contact, questions) se montent et se construisent.
  it('une page qui monte toutes les sections prêtes se construit', async () => {
    const m = unManifeste({ nature: 'site', nom: 'Essai sections',
      roles: [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }],
      tables: [
        { nom: 'formule', libelle: 'Formules', appartenance: 'publique', lecture: ['visiteur', 'gerant'], ecriture: ['gerant'],
          champs: [{ nom: 'nom', libelle: 'Nom', type: 'texte', obligatoire: true }, { nom: 'prix', libelle: 'Prix', type: 'montant', obligatoire: true }] },
        { nom: 'temoignage', libelle: 'Avis', appartenance: 'publique', lecture: ['visiteur', 'gerant'], ecriture: ['gerant'],
          champs: [{ nom: 'texte', libelle: 'Texte', type: 'texte_long', obligatoire: true }, { nom: 'signature', libelle: 'Signature', type: 'texte', obligatoire: true }, { nom: 'note', libelle: 'Note', type: 'entier' }] },
      ] });
    const arbre = poserLeFige(m);
    arbre.set('src/Chrome.tsx', CHROME);
    arbre.set('src/pages/index.tsx', [
      "import { PUBLIC } from '@/lib/acces';",
      "import { Avis, Contact, Galerie, Plan, QuestionsFrequentes, Tarifs } from '@/briques/sections';",
      'export const acces = PUBLIC;',
      'export default function Accueil() {',
      '  return (<>',
      '    <h1>Bienvenue</h1>',
      "    <Galerie titre=\"L’atelier\" photos={[{ photo: <img src=\"/a.jpg\" alt=\"a\" />, legende: 'Un' }]} />",
      "    <Tarifs table=\"formule\" titre=\"Tarifs\" formule={(l) => ({ nom: l.nom, prix: l.prix, points: ['Un'] })} />",
      "    <Avis table=\"temoignage\" titre=\"Ils en parlent\" avis={(l) => ({ texte: l.texte, auteur: l.signature, note: l.note })} />",
      "    <Plan adresse=\"1 rue de la Paix, Paris\" horaires={['Lundi : 9 h – 18 h']} />",
      "    <Contact formKey=\"contact\" titre=\"Écrivez-nous\" telephone coordonnees={{ courriel: 'a@b.fr' }} />",
      "    <QuestionsFrequentes titre=\"Questions\" questions={[{ question: 'Où ?', reponse: 'Ici.' }]} />",
      '  </>);',
      '}',
      '',
    ].join('\n'));
    const c = await construireLApp(ceQueLAppTire(arbre, m));
    if (!c.construite) throw new Error(JSON.stringify(c.ecarts));
  }, 600_000);
  // 28/11 : les ornements d'éditeur (Antoine : « je trouve le site pauvre ») se montent dans une page et se construisent.
  it('une page qui monte tous les ornements se construit', async () => {
    const m = unManifeste({ nature: 'site', nom: 'Essai ornements' });
    const arbre = poserLeFige(m);
    arbre.set('src/Chrome.tsx', CHROME);
    arbre.set('src/pages/index.tsx', [
      "import { PUBLIC } from '@/lib/acces';",
      "import { Star } from 'lucide-react';",
      "import { BoutonRempli, CadreDecale, EtiquetteVerticale, Lettrine, ListeAApercu, MotSouligne, RegleGraduee, ReperesDeCoupe, Tampon, TimbreTournant, Trame, VignetteEnLigne } from '@/briques/ornements';",
      'export const acces = PUBLIC;',
      'export default function Accueil() {',
      '  return (<section className="relative">',
      '    <EtiquetteVerticale>Édition d’hiver</EtiquetteVerticale>',
      '    <h1>Un <MotSouligne forme="cercle">lieu</MotSouligne> <VignetteEnLigne><img src="/a.jpg" alt="" /></VignetteEnLigne> à soi</h1>',
      '    <TimbreTournant centre={<Star />}>Ouvert toute l’année · </TimbreTournant>',
      '    <Lettrine cadre>Il était une fois une maison.</Lettrine>',
      '    <Trame motif="grille"><ReperesDeCoupe croix><CadreDecale plein><img src="/b.jpg" alt="b" /></CadreDecale></ReperesDeCoupe></Trame>',
      '    <Tampon>Depuis toujours</Tampon>',
      "    <RegleGraduee reperes={['Hier', 'Demain']} />",
      "    <ListeAApercu elements={[{ titre: 'Le salon', photo: <img src=\"/c.jpg\" alt=\"c\" />, vers: '/' }, { titre: 'La chambre', photo: <img src=\"/d.jpg\" alt=\"d\" /> }]} />",
      '    <BoutonRempli vers="/">Réserver</BoutonRempli>',
      '  </section>);',
      '}',
      '',
    ].join('\n'));
    const c = await construireLApp(ceQueLAppTire(arbre, m));
    if (!c.construite) throw new Error(JSON.stringify(c.ecarts));
  }, 600_000);
  // 08/12 : les effets de studio (Antoine : « des blocs qui se superposent lors du scroll, des animations à la main ») se
  // montent dans une page et se construisent.
  it('une page qui monte tous les effets de studio se construit', async () => {
    const m = unManifeste({ nature: 'site', nom: 'Essai effets' });
    const arbre = poserLeFige(m);
    arbre.set('src/Chrome.tsx', CHROME);
    arbre.set('src/pages/index.tsx', EFFETS);
    const c = await construireLApp(ceQueLAppTire(arbre, m));
    if (!c.construite) throw new Error(JSON.stringify(c.ecarts));
  }, 600_000);
  // 04/12 (Antoine : « que vavi prenne en charge le multilangue et les vidéos ») : un site en trois langues, ses textes dans
  // `contenus`, le choix de la langue, une vidéo d'ouverture avec son fichier et une autre qui l'attend, se construisent.
  it('un site en trois langues avec une vidéo d’ouverture se construit', async () => {
    const m = unManifeste({ nature: 'site', nom: 'Essai langues', langues: { principale: 'fr', autres: ['en', 'es'] } });
    const arbre = poserLeFige(m);
    // 09/12 : une vidéo que le propriétaire a mise à la place d'une photo (`fournie.video`) se lit par `<Photo>`.
    arbre.set('src/images.json', `${JSON.stringify({ velo: { alt: 'Le vélo', largeur: 1600, hauteur: 900, sources: [[1600, 'https://vavi.test/photos/p/a.jpg']], auteur: '', profil: '', banque: '', lienBanque: '' },
      hero: { alt: 'Le vélo plié', largeur: 1600, hauteur: 900, sources: [[1600, 'https://vavi.test/photos/p/b.jpg']], auteur: '', profil: '', banque: '', lienBanque: '', fournie: { source: 'https://vavi.test/videos/p/b.mp4', largeur: 1600, hauteur: 900, alt: 'Le vélo se plie', video: 'video/mp4' } } })}\n`);
    arbre.set('src/videos.json', `${JSON.stringify({ ouverture: { alt: 'Le vélo se plie', affiche: 'velo', source: 'https://vavi.test/videos/p/a.mp4', type: 'video/mp4' }, demo: { alt: 'La démonstration', affiche: 'velo' } })}\n`);
    arbre.set('src/Chrome.tsx', "import type { ChromeProps } from '@/briques/chrome';\nimport { ChoixDeLaLangue } from '@/briques/chrome';\nexport default function Chrome({ children }: ChromeProps) {\n  return <><header><ChoixDeLaLangue /></header><main>{children}</main></>;\n}\n");
    arbre.set('src/pages/index.tsx', [
      "import { PUBLIC } from '@/lib/acces';",
      "import { contenus, textes } from '@/lib/textes';",
      "import { Video } from '@/briques/Video';",
      "import { Photo } from '@/briques/Photo';",
      'export const acces = PUBLIC;',
      "export const titre = { fr: 'Accueil', en: 'Home', es: 'Inicio' };",
      "const C = contenus({ fr: { titre: 'Le vélo qui se plie' }, en: { titre: 'The bike that folds' }, es: { titre: 'La bici que se pliega' } });",
      'export default function Accueil() {',
      '  const T = textes(C);',
      '  return (<section><Photo nom="hero" prioritaire className="h-96 w-full" /><Video nom="ouverture" ouverture className="h-96 w-full" /><h1>{T.titre}</h1><Video nom="demo" /></section>);',
      '}',
      '',
    ].join('\n'));
    const c = await construireLApp(ceQueLAppTire(arbre, m));
    if (!c.construite) throw new Error(JSON.stringify(c.ecarts));
  }, 600_000);
  // 26/11 : la fiche du compte connecté (`personnes`) se lit par `useMaFiche`, et `<FicheManquante />` se monte.
  it('une page qui lit la fiche du compte se construit', async () => {
    const m = unManifeste({ nature: 'app', nom: 'Essai fiche',
      roles: [{ nom: 'chef', libelle: 'Chef', obtenu: 'proprietaire' }, { nom: 'agent', libelle: 'Agent', obtenu: 'invitation' }],
      tables: [{ nom: 'agents', libelle: 'Agents', appartenance: 'publique', lecture: ['chef', 'agent'], ecriture: ['chef'], personnes: 'agent',
        champs: [{ nom: 'nom', libelle: 'Nom', type: 'texte', obligatoire: true }] }] });
    const arbre = poserLeFige(m);
    arbre.set('src/Chrome.tsx', CHROME);
    arbre.set('src/pages/index.tsx', [
      "import { reserveA } from '@/lib/acces';",
      "import { useMaFiche, FicheManquante } from '@/lib/ma-fiche';",
      "export const acces = reserveA('agent');",
      'export default function Accueil() {',
      "  const f = useMaFiche('agents');",
      "  if (f.forme === 'aucune') return <FicheManquante />;",
      "  return <section><h1>{f.forme === 'fiche' ? f.fiche.nom : '…'}</h1>{f.forme === 'fiche' && f.fiche.compte_id ? <p>relié</p> : null}</section>;",
      '}',
      '',
    ].join('\n'));
    const c = await construireLApp(ceQueLAppTire(arbre, m));
    if (!c.construite) throw new Error(JSON.stringify(c.ecarts));
  }, 600_000);
});

/** Une page qui monte chaque effet de studio (08/12), reprise par l'essai du mouvement (`test/seo/le-mouvement.test.ts`). */
export const EFFETS = [
  "import { PUBLIC } from '@/lib/acces';",
  "import { Bandeau, CartesEmpilees, ChiffreQuiDefile, DefilementHorizontal, Parallaxe, PhotoDevoilee, SectionFixee, TexteQuiSeRevele, TraitDessine } from '@/briques/effets';",
  'export const acces = PUBLIC;',
  "const carre = (t: string) => <div className=\"grid h-[60vh] place-items-center bg-surface\"><p>{t}</p></div>;",
  'export default function Accueil() {',
  '  return (<main>',
  '    <section className="section"><h1>Effets</h1></section>',
  '    <section className="section"><CartesEmpilees>{carre(\'Un\')}{carre(\'Deux\')}{carre(\'Trois\')}</CartesEmpilees></section>',
  "    <section className=\"section\"><SectionFixee temps={[{ titre: 'Le bois', texte: 'Choisi', visuel: carre('A') }, { titre: 'La pierre', visuel: carre('B') }, { titre: 'Le temps', visuel: carre('C') }]} /></section>",
  '    <section className="section"><TraitDessine forme="vague" /><PhotoDevoilee className="h-[50vh]">{carre(\'Photo\')}</PhotoDevoilee></section>',
  '    <DefilementHorizontal titre={<h2>Réalisations</h2>}>{carre(\'1\')}{carre(\'2\')}{carre(\'3\')}{carre(\'4\')}{carre(\'5\')}</DefilementHorizontal>',
  '    <Bandeau><span>Bois</span><span>Pierre</span><span>Chaux</span></Bandeau>',
  '    <section className="section"><TexteQuiSeRevele>Une maison faite à la main, pierre après pierre, pour durer</TexteQuiSeRevele></section>',
  '    <section className="section"><Parallaxe>{carre(\'Profondeur\')}</Parallaxe><p><ChiffreQuiDefile valeur={120} suffixe=" ans" /></p></section>',
  '    <div className="h-screen" />',
  '  </main>);',
  '}',
  '',
].join('\n');
