/**
 * LE CAHIER DE RECETTE (Antoine, 27/11 : « des tests sur un parcours utilisateur complet […] avec un cahier de recette » ;
 * choix « automatique + bouton »). Il remplace les parcours de `try_journey`, joués une fois puis perdus : le cahier se lit
 * (réparé quand la forme est voisine, refusé en nommant le parcours sinon), se rejoue sans modèle sur le build vert, et
 * son passage (vert, rouge, l'étape, la capture) se garde et se rend à Claude.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lesPaquetsDuGabarit, type Refus } from '@/lib/consignes';
import { schemaDuProjet } from '@/lib/relais/le-schema-d-une-app';
import { appelerUnOutil } from '@/lib/mcp/les-outils';
import type { Contexte } from '@/lib/mcp/les-gestes';
import { EXEMPLE_D_APP_JSON } from '@/lib/backend/app/l-exemple-d-app-json';
import { lArbreLu } from '@/lib/projets/le-gabarit-du-projet';
import { CHEMIN_DU_CAHIER, leBilan, lireLeCahier } from '@/lib/parcours/le-cahier';
import { cleDuPassage, jouerLaRecette, leDernierPassage, lePassageDe } from '@/lib/mcp/la-recette';
import { leFilet, leFiletTient } from '@/lib/parcours/le-filet';
import { lEchecDeLArrivee, type Parcours } from '@/lib/parcours/le-parcours';
import { laRecetteDeBase } from '@/lib/parcours/la-recette-de-base';
import { laCouverture, leGesteDeLaRequete, lesGestesDeclares } from '@/lib/parcours/la-couverture';
import { desProjetsEnMemoire } from '../aides/des-projets-en-memoire';
import { unMagasinEnMemoire } from '../aides/un-magasin-en-memoire';

const ROLES = ['proprietaire', 'membre'];
const UN = { name: 'Écrire un message', steps: [{ action: 'open', path: '/contact' }, { action: 'fill', target: 'Message', value: 'Bonjour' }, { action: 'click', target: 'Envoyer' }, { action: 'expect', text: 'Merci' }] };
const DEUX = { name: 'Voir les évènements', as_role: 'membre', steps: [{ action: 'open', path: '/evenements' }, { action: 'expect', text: 'Évènements' }] };

describe('lire le cahier', () => {
  it('sans fichier : absent ; bien formé : chaque parcours, joué sur une copie dès qu’il a un rôle', () => {
    expect(lireLeCahier(undefined, ROLES)).toEqual({ lu: false, absent: true });
    const r = lireLeCahier(JSON.stringify({ journeys: [UN, DEUX] }), ROLES);
    if (!r.lu) throw new Error('illisible');
    expect(r.parcours.map((p) => [p.nom, p.role, p.copie, p.etapes.length])).toEqual([['Écrire un message', null, false, 4], ['Voir les évènements', 'membre', true, 2]]);
    expect(r.repare).toEqual([]);
  });
  it('répare une forme voisine sans perte et le dit : un tableau seul, des clés françaises', () => {
    const r = lireLeCahier(JSON.stringify([{ nom: 'Entrer', role: 'membre', etapes: [{ action: 'open', path: '/' }] }]), ROLES);
    if (!r.lu) throw new Error('illisible');
    expect(r.parcours[0]).toMatchObject({ nom: 'Entrer', role: 'membre', copie: true });
    expect(r.repare.length).toBe(4);
  });
  it('refuse en nommant le parcours : rôle inconnu, étape mal formée, deux noms pareils, JSON cassé, trop de parcours', () => {
    const e = (x: unknown) => { const r = lireLeCahier(typeof x === 'string' ? x : JSON.stringify(x), ROLES); if (r.lu || r.absent) throw new Error('lu'); return r.erreurs.join(' | '); };
    expect(e({ journeys: [{ ...DEUX, as_role: 'admin' }] })).toMatch(/journey 1 « Voir les évènements ».*no role « admin ».*proprietaire, membre/);
    expect(e({ journeys: [{ name: 'X', steps: [{ action: 'open', path: 'contact' }] }] })).toMatch(/journey 1 « X »: steps\.0/);
    expect(e({ journeys: [UN, UN] })).toMatch(/two journeys are named « Écrire un message »/);
    expect(e('{ pas du json')).toMatch(/is not JSON/);
    expect(e({ journeys: Array.from({ length: 13 }, (_, i) => ({ ...UN, name: `P${i}` })) })).toMatch(/1 to 12 journeys/);
    expect(e({ autre: [] })).toMatch(/must be \{ "journeys"/);
  });
});

describe('jouer la recette', () => {
  const GABARIT = readFileSync(join(__dirname, '../../squelette/gabarit/package.json'), 'utf8');
  const monter = async (cahier: unknown, jouer: Contexte['jouer'], pages: Record<string, string> = {}) => {
    const projets = desProjetsEnMemoire();
    const magasin = unMagasinEnMemoire();
    const c = {
      compte: 'aaaaaaaa-0000-4000-8000-00000000000a', projets, magasin, permis: lesPaquetsDuGabarit(GABARIT),
      adresse: 'https://vavi.test', refusPrecedents: new Map<string, Refus>(), scellerUnSecret: () => 'scelle',
      base: { rpc: async (f: string, a: Record<string, unknown>) => (f === 'create_app_schema' ? { data: schemaDuProjet(String(a.project_id)), error: null } : { data: null, error: null }) },
      construire: async () => { throw new Error('pas de build ici'); }, preRendre: async () => null, jouer,
    } as unknown as Contexte;
    const cree = await appelerUnOutil(c, 'create_project', { app_json: JSON.parse(JSON.stringify(EXEMPLE_D_APP_JSON)) });
    if (!cree.connu || 'invalide' in cree || 'refuse' in cree.rendu) throw new Error('projet non créé');
    const id = [...projets.etats.keys()][0]!;
    if (cahier !== undefined) projets.etats.get(id)!.fichiers.set(CHEMIN_DU_CAHIER, JSON.stringify(cahier));
    else projets.etats.get(id)!.fichiers.delete(CHEMIN_DU_CAHIER);
    for (const [chemin, source] of Object.entries(pages)) projets.etats.get(id)!.fichiers.set(chemin, source);
    const f = await projets.fichiers(c.compte, id);
    if (!f.lu) throw new Error('fichiers');
    const arbre = await lArbreLu(f.valeur, magasin);
    if (!arbre.lu) throw new Error(arbre.erreurs.join(' | '));
    return { c, id, magasin, projets, empreinte: arbre.empreinte };
  };
  const vert = (n: number): Parcours => ({ etapes: Array.from({ length: n }, (_, i) => ({ n: i + 1, etape: `step ${i + 1}`, ok: true, fait: 'done', adresse: '/' })), arret: null, simule: [], erreursDeLaPage: [] });
  const rouge: Parcours = { etapes: [{ n: 1, etape: 'open /evenements', ok: true, fait: 'opened', adresse: '/evenements' }, { n: 2, etape: '', ok: false, fait: 'the text « Évènements » is not on the page', adresse: '/evenements' }],
    arret: { n: 2, capture: Buffer.from('jpeg') }, simule: [], erreursDeLaPage: [] };

  it('sans build vert : rien n’est joué, et la raison est gardée', async () => {
    let joues = 0;
    const { c, id, magasin } = await monter({ journeys: [UN] }, async () => { joues++; return vert(4); });
    const p = await jouerLaRecette(c, id, 'bouton');
    expect(p).toMatchObject({ etat: 'injoue', raison: expect.stringMatching(/no green build/) });
    expect(joues).toBe(0);
    expect(await leDernierPassage(magasin, id)).toEqual(p);
  });

  it('sur le build vert : chaque parcours joué avec son rôle, le rouge garde son étape et sa capture', async () => {
    const vus: unknown[] = [];
    const { c, id, magasin, projets, empreinte } = await monter({ journeys: [UN, DEUX] }, async (_p, e, _m, etapes, o) => { if (etapes[0]?.action !== 'arrive') vus.push([e, etapes.length, o]); return o.role ? rouge : vert(etapes.length); });
    await projets.enregistrerUnBuild(c.compte, id, { empreinte, vert: true, ecarts: [] });
    const tout = await jouerLaRecette(c, id, 'apercu');
    const p = tout && { ...tout, parcours: tout.parcours.filter((x) => !x.socle) };
    expect(vus).toEqual([[empreinte, 4, { copie: false, role: null }], [empreinte, 2, { copie: true, role: 'membre' }]]);
    expect(p).toMatchObject({ etat: 'joue', empreinte, declenche: 'apercu' });
    expect(p!.parcours[0]).toMatchObject({ ok: true, reussies: 4, total: 4, arret: null, capture: null });
    expect(p!.parcours[1]).toMatchObject({ ok: false, reussies: 1, total: 2, arret: { n: 2, etape: 'expect « Évènements »', pourquoi: expect.stringMatching(/not on the page/), adresse: '/evenements' } });
    expect((await magasin.lire(p!.parcours[1]!.capture!)) !== 'absent').toBe(true);
    expect(leBilan(p!)).toEqual({ passent: 1, total: 2, casses: ['Voir les évènements'] });
    expect(magasin.ecrits.filter((k) => k === cleDuPassage(id)).length).toBe(2); // « en cours », puis le passage
  });

  it('08/12 — le filet : ce qui passait sur la version en ligne et casse sur l’aperçu est dit à Claude, avec l’étape ; la même version ne se compare pas', async () => {
    let casse = false;
    const { c, id, magasin, projets, empreinte } = await monter({ journeys: [UN, DEUX] }, async (_p, _e, _m, etapes, o) => (casse && o.role && etapes[0]?.action !== 'arrive' ? rouge : vert(etapes.length)));
    await projets.enregistrerUnBuild(c.compte, id, { empreinte, vert: true, ecarts: [] });
    const enLigne = await jouerLaRecette(c, id, 'apercu');
    await projets.publierLApercu(c.compte, id, empreinte);
    await projets.mettreEnLigne(c.compte, id, empreinte);
    expect(await lePassageDe(magasin, id, empreinte)).toEqual(enLigne);
    const etat = async () => { const r = await appelerUnOutil(c, 'get_project_state', { project: id }); if (!r.connu || 'invalide' in r) throw new Error('état'); return (r.rendu as unknown as { acceptance: Record<string, unknown> }).acceptance; };
    expect((await etat()).since_online).toBeUndefined();
    // Une nouvelle version, où le parcours du membre casse.
    projets.etats.get(id)!.fichiers.set('src/pages/nouvelle.tsx', "export const titre = 'Nouvelle';\nexport default function P() { return <p>Nouvelle</p>; }\n");
    const f = await projets.fichiers(c.compte, id);
    const arbre = await lArbreLu(f.lu ? f.valeur : new Map(), magasin);
    if (!arbre.lu) throw new Error('arbre');
    expect(arbre.empreinte).not.toBe(empreinte);
    await projets.enregistrerUnBuild(c.compte, id, { empreinte: arbre.empreinte, vert: true, ecarts: [] });
    casse = true;
    const apercu = await jouerLaRecette(c, id, 'apercu');
    const filet = leFilet(enLigne, apercu)!;
    expect(filet.casses.map((x) => x.nom)).toEqual(['Voir les évènements']);
    expect(filet.marchentEncore).toBe(filet.marchaient - 1);
    expect(leFiletTient(filet)).toBe(false);
    const depuis = (await etat()).since_online as { passed_online: number; still_pass: number; now_broken: { journey: string; step: number; why: string }[]; next: string };
    expect(depuis.now_broken).toEqual([expect.objectContaining({ journey: 'Voir les évènements', step: 2, why: expect.stringMatching(/not on the page/) })]);
    expect(depuis.still_pass).toBe(depuis.passed_online - 1);
    expect(depuis.next).toMatch(/before the person publishes/);
    // Le passage de la version en ligne reste lisible après celui de l'aperçu.
    expect((await lePassageDe(magasin, id, empreinte))?.empreinte).toBe(empreinte);
  });

  it('un parcours que le navigateur n’a pas pu jouer ne compte pas comme un rouge de l’app', async () => {
    const { c, id, projets, empreinte } = await monter({ journeys: [UN] }, async () => ({ raison: 'no browser' }));
    await projets.enregistrerUnBuild(c.compte, id, { empreinte, vert: true, ecarts: [] });
    const p = await jouerLaRecette(c, id, 'bouton');
    expect(p!.parcours[0]).toMatchObject({ ok: false, injoue: 'no browser' });
    expect(leBilan(p!)).toEqual({ passent: 0, total: 0, casses: [] });
  });

  it('get_project_state rend le rouge à Claude : le parcours, l’étape, pourquoi', async () => {
    const { c, id, projets, empreinte } = await monter({ journeys: [UN, DEUX] }, async (_p, _e, _m, etapes, o) => (o.role ? rouge : vert(etapes.length)));
    await projets.enregistrerUnBuild(c.compte, id, { empreinte, vert: true, ecarts: [] });
    await jouerLaRecette(c, id, 'apercu');
    const r = await appelerUnOutil(c, 'get_project_state', { project: id });
    if (!r.connu || 'invalide' in r) throw new Error('appel invalide');
    const a = (r.rendu as unknown as { acceptance: { on_current_version: boolean; passed: string; broken: { journey: string; step: number; why: string }[] } }).acceptance;
    expect(a.on_current_version).toBe(true);
    expect(a.passed).toBe('1 of 2 journeys');
    expect(a.broken).toEqual([expect.objectContaining({ journey: 'Voir les évènements', step: 2, why: expect.stringMatching(/not on the page/) })]);
  });
});

/**
 * LA RECETTE DE BASE (Antoine, 08/12 : « il faut que Claude l'écrive : […] vavi me signale qu'elle manque encore »). Sans
 * cahier, vavi ne jouait rien (`jouerLaRecette` rendait `null`) : il joue maintenant, d'après les déclarations des pages,
 * que chaque page s'ouvre pour qui elle est faite ; le cahier de Claude s'y ajoute.
 */
describe('la recette de base', () => {
  const PAGES = {
    'src/pages/index.tsx': 'export default function A() { return null; }',
    'src/pages/contact.tsx': "export const acces = PUBLIC;\nexport default function B() { return null; }",
    'src/pages/evenements/index.tsx': "export const acces = reserveA('membre');\nexport default function C() { return null; }",
    'src/pages/evenements/$id.tsx': "export const acces = reserveA('membre');\nexport default function D() { return null; }",
    'src/pages/mon-compte.tsx': 'export const acces = COMPTE;\nexport default function E() { return null; }',
    'src/pages/gestion.tsx': "export const acces = reserveA('proprietaire');\nexport default function F() { return null; }",
    'src/pages/404.tsx': 'export default function G() { return null; }',
    'src/lib/outil.ts': 'export const x = 1;',
  };
  const ROLES_DECLARES = [{ nom: 'proprietaire', libelle: 'Gérant' }, { nom: 'membre', libelle: 'Membre' }];

  it('dérive des pages : le visiteur ouvre chaque page publique, chaque rôle ses écrans ; ni adresse à paramètre ni 404', () => {
    const r = laRecetteDeBase(new Map(Object.entries(PAGES)), ROLES_DECLARES);
    expect(r.map((x) => [x.nom, x.role, x.copie, x.etapes.map((e) => (e as { path: string }).path)])).toEqual([
      ['Chaque page publique s\'ouvre', null, false, ['/', '/contact']],
      ['Les écrans de « Gérant » s\'ouvrent', 'proprietaire', true, ['/gestion', '/mon-compte']],
      ['Les écrans de « Membre » s\'ouvrent', 'membre', true, ['/evenements', '/mon-compte']],
    ]);
    expect(r.every((x) => x.etapes.every((e) => e.action === 'arrive'))).toBe(true);
  });

  it('plus de 25 pages : le parcours se coupe en morceaux de 25 étapes', () => {
    const beaucoup = new Map(Array.from({ length: 30 }, (_, i) => [`src/pages/p${String(i).padStart(2, '0')}.tsx`, 'export default function P() { return null; }'] as const));
    const r = laRecetteDeBase(beaucoup, []);
    expect(r.map((x) => [x.nom, x.etapes.length])).toEqual([['Chaque page publique s\'ouvre (1/2)', 25], ['Chaque page publique s\'ouvre (2/2)', 5]]);
  });

  it('une page qui ne s’ouvre pas vraiment se voit : renvoyée ailleurs, écran d’échec, vide, erreur ; « vide » d’une liste ne compte pas', () => {
    const ok = { rendue: '/contact', chemin: '/contact', etat: null, texte: true, erreurs: 0 };
    expect(lEchecDeLArrivee('/contact', ok)).toBeNull();
    expect(lEchecDeLArrivee('/contact/', { ...ok, rendue: '/contact' })).toBeNull();
    expect(lEchecDeLArrivee('/contact', { ...ok, rendue: null })).toBeNull();
    expect(lEchecDeLArrivee('/gestion', { ...ok, rendue: '/connexion', chemin: '/connexion' })).toBe('it led to /connexion instead');
    expect(lEchecDeLArrivee('/contact', { ...ok, etat: 'panne' })).toMatch(/« panne »/);
    expect(lEchecDeLArrivee('/contact', { ...ok, etat: 'acces-refuse' })).toMatch(/« acces-refuse »/);
    expect(lEchecDeLArrivee('/contact', { ...ok, etat: 'vide' })).toBeNull();
    expect(lEchecDeLArrivee('/contact', { ...ok, texte: false })).toBe('it shows no text');
    expect(lEchecDeLArrivee('/contact', { ...ok, erreurs: 1 })).toMatch(/threw an error/);
  });

  const GABARIT = readFileSync(join(__dirname, '../../squelette/gabarit/package.json'), 'utf8');
  const monter = async (cahier: unknown, jouer: Contexte['jouer']) => {
    const projets = desProjetsEnMemoire();
    const magasin = unMagasinEnMemoire();
    const c = {
      compte: 'aaaaaaaa-0000-4000-8000-00000000000a', projets, magasin, permis: lesPaquetsDuGabarit(GABARIT),
      adresse: 'https://vavi.test', refusPrecedents: new Map<string, Refus>(), scellerUnSecret: () => 'scelle',
      base: { rpc: async (f: string, a: Record<string, unknown>) => (f === 'create_app_schema' ? { data: schemaDuProjet(String(a.project_id)), error: null } : { data: null, error: null }) },
      construire: async () => { throw new Error('pas de build ici'); }, preRendre: async () => null, jouer,
    } as unknown as Contexte;
    const cree = await appelerUnOutil(c, 'create_project', { app_json: JSON.parse(JSON.stringify(EXEMPLE_D_APP_JSON)) });
    if (!cree.connu || 'invalide' in cree || 'refuse' in cree.rendu) throw new Error('projet non créé');
    const id = [...projets.etats.keys()][0]!;
    const fichiers = projets.etats.get(id)!.fichiers;
    fichiers.delete(CHEMIN_DU_CAHIER);
    if (cahier !== undefined) fichiers.set(CHEMIN_DU_CAHIER, typeof cahier === 'string' ? cahier : JSON.stringify(cahier));
    for (const [chemin, source] of Object.entries(PAGES)) fichiers.set(chemin, source);
    const f = await projets.fichiers(c.compte, id);
    if (!f.lu) throw new Error('fichiers');
    const arbre = await lArbreLu(f.valeur, magasin);
    if (!arbre.lu) throw new Error(arbre.erreurs.join(' | '));
    await projets.enregistrerUnBuild(c.compte, id, { empreinte: arbre.empreinte, vert: true, ecarts: [] });
    return { c, id };
  };
  const vert = (n: number): Parcours => ({ etapes: Array.from({ length: n }, (_, i) => ({ n: i + 1, etape: `step ${i + 1}`, ok: true, fait: 'done', adresse: '/' })), arret: null, simule: [], erreursDeLaPage: [] });

  it('sans cahier, vavi joue quand même la recette de base, et get_project_state le rend avec ce qu’il reste à écrire', async () => {
    const roles: (string | null)[] = [];
    const { c, id } = await monter(undefined, async (_p, _e, _m, etapes, o) => { roles.push(o.role); return vert(etapes.length); });
    const p = await jouerLaRecette(c, id, 'apercu');
    expect(p).not.toBeNull();
    expect(p).toMatchObject({ etat: 'joue', cahier: { absent: true } });
    expect(p!.parcours.every((x) => x.socle && x.ok)).toBe(true);
    expect(p!.parcours[0]).toMatchObject({ nom: 'Chaque page publique s\'ouvre', role: null, total: 2 });
    expect(roles[0]).toBeNull();
    expect(roles.length).toBeGreaterThanOrEqual(1);
    const r = await appelerUnOutil(c, 'get_project_state', { project: id });
    if (!r.connu || 'invalide' in r) throw new Error('appel invalide');
    const a = (r.rendu as unknown as { acceptance: { passed: string; book: string } }).acceptance;
    expect(a.passed).toBe(`${p!.parcours.length} of ${p!.parcours.length} journeys`);
    expect(a.book).toMatch(/src\/recette\.json/);
  });

  it('un cahier illisible n’empêche pas la recette de base ; le cahier lisible s’y ajoute, après', async () => {
    const illisible = await monter('{ pas du json', async (_p, _e, _m, etapes) => vert(etapes.length));
    const p = await jouerLaRecette(illisible.c, illisible.id, 'bouton');
    expect(p).toMatchObject({ etat: 'joue', cahier: { erreurs: [expect.stringMatching(/is not JSON/)] } });
    expect(p!.parcours.length).toBeGreaterThan(0);
    const lisible = await monter({ journeys: [UN] }, async (_p, _e, _m, etapes) => vert(etapes.length));
    const q = await jouerLaRecette(lisible.c, lisible.id, 'bouton');
    expect(q!.parcours.at(-1)).toMatchObject({ nom: 'Écrire un message' });
    expect(q!.parcours.at(-1)!.socle).toBeUndefined();
    expect(q!.parcours[0]!.socle).toBe(true);
    expect(q!.cahier).toBeUndefined();
  });
});

/**
 * CE QUE LA RECETTE COUVRE (Antoine, 08/12, choix « Mesurer la couverture des gestes ») : les gestes déclarés comparés à
 * ceux qu'un parcours a vraiment faits, lus aux requêtes réussies, jamais au nom du parcours.
 */
describe('la couverture des gestes', () => {
  const m = {
    tables: [
      { nom: 'reservation', libelle: 'Réservations', ecriture: ['visiteur'], creation: undefined },
      { nom: 'note', libelle: 'Notes', ecriture: ['membre'], creation: [] as string[] },
      { nom: 'evenement', libelle: 'Évènements', ecriture: ['proprietaire'], creation: ['proprietaire'] },
    ],
    roles: [{ nom: 'proprietaire', obtenu: 'proprietaire' }, { nom: 'membre', obtenu: 'inscription' }],
    fonctions: { panier: true },
  } as unknown as Parameters<typeof lesGestesDeclares>[0];
  const siens = new Map([['src/pages/contact.tsx', "envoyerLeFormulaire({ formKey: 'contact', donnees })"], ['src/briques/X.tsx', '<Formulaire formKey="devis" />'], ['app.json', "formKey: 'pas_une_page'"]]);

  it('déclarés : chaque table que quelqu’un crée, l’inscription, le panier, chaque formulaire écrit dans les pages', () => {
    expect(lesGestesDeclares(m, siens).map((g) => [g.cle, g.qui])).toEqual([
      ['creer:reservation', ['visiteur']], ['creer:evenement', ['proprietaire']], ['inscrire', ['membre']], ['payer', []], ['envoyer:contact', []], ['envoyer:devis', []],
    ]);
  });

  it('faits : une requête lue comme un geste, sur la base comme sur la plateforme ; une lecture n’en est pas un', () => {
    const o = { site: 'http://127.0.0.1:4000/__vavi_base__/', base: 'https://abc.supabase.co' };
    expect(leGesteDeLaRequete('https://abc.supabase.co/rest/v1/rpc/voie_neuve_creer', 'POST', JSON.stringify({ p_table: 'note' }), o)).toBe('creer:note');
    expect(leGesteDeLaRequete('https://abc.supabase.co/rest/v1/rpc/voie_neuve_lire', 'POST', JSON.stringify({ p_table: 'note' }), o)).toBeNull();
    expect(leGesteDeLaRequete('http://127.0.0.1:4000/api/forms/submit', 'POST', JSON.stringify({ formKey: 'contact' }), o)).toBe('envoyer:contact');
    expect(leGesteDeLaRequete('http://127.0.0.1:4000/api/depot/p', 'POST', JSON.stringify({ table: 'reservation', ligne: {} }), o)).toBe('creer:reservation');
    expect(leGesteDeLaRequete('http://127.0.0.1:4000/api/pay/p/checkout', 'POST', '{}', o)).toBe('payer');
    expect(leGesteDeLaRequete('http://127.0.0.1:4000/api/pay/p/panier', 'POST', '{}', o)).toBeNull();
    expect(leGesteDeLaRequete('http://127.0.0.1:4000/api/comptes/p/inscrire', 'POST', '{}', o)).toBe('inscrire');
    expect(leGesteDeLaRequete('http://127.0.0.1:4000/api/comptes/p/inscrire', 'GET', null, o)).toBeNull();
    expect(leGesteDeLaRequete('https://ailleurs.test/rest/v1/rpc/voie_neuve_creer', 'POST', JSON.stringify({ p_table: 'note' }), o)).toBeNull();
  });

  it('testé dans un parcours vert, cassé seulement dans un rouge, jamais joué ailleurs', () => {
    const c = laCouverture(lesGestesDeclares(m, siens), [
      { nom: 'Réserver', ok: true, gestes: ['creer:reservation', 'envoyer:contact'] },
      { nom: 'Acheter', ok: false, gestes: ['payer', 'creer:reservation'] },
      { nom: 'Les pages', ok: true },
    ]);
    expect(Object.fromEntries(c.map((g) => [g.cle, [g.etat, g.par]]))).toEqual({
      'creer:reservation': ['teste', ['Réserver', 'Acheter']], 'creer:evenement': ['jamais', []], inscrire: ['jamais', []],
      payer: ['casse', ['Acheter']], 'envoyer:contact': ['teste', ['Réserver']], 'envoyer:devis': ['jamais', []],
    });
  });

  it('get_project_state dit à Claude chaque geste jamais testé, et le passage garde les gestes de chaque parcours', async () => {
    const GABARIT = readFileSync(join(__dirname, '../../squelette/gabarit/package.json'), 'utf8');
    const projets = desProjetsEnMemoire();
    const magasin = unMagasinEnMemoire();
    const c = {
      compte: 'aaaaaaaa-0000-4000-8000-00000000000a', projets, magasin, permis: lesPaquetsDuGabarit(GABARIT),
      adresse: 'https://vavi.test', refusPrecedents: new Map<string, Refus>(), scellerUnSecret: () => 'scelle',
      base: { rpc: async (f: string, a: Record<string, unknown>) => (f === 'create_app_schema' ? { data: schemaDuProjet(String(a.project_id)), error: null } : { data: null, error: null }) },
      construire: async () => { throw new Error('pas de build ici'); }, preRendre: async () => null,
      jouer: async (_p: string, _e: string, _m: unknown, etapes: readonly { action: string }[]): Promise<Parcours> => ({
        etapes: etapes.map((_, i) => ({ n: i + 1, etape: 's', ok: true, fait: 'done', adresse: '/' })), arret: null, simule: [], erreursDeLaPage: [],
        gestes: etapes[0]?.action === 'arrive' ? [] : ['envoyer:contact'] }),
    } as unknown as Contexte;
    const cree = await appelerUnOutil(c, 'create_project', { app_json: JSON.parse(JSON.stringify(EXEMPLE_D_APP_JSON)) });
    if (!cree.connu || 'invalide' in cree || 'refuse' in cree.rendu) throw new Error('projet non créé');
    const id = [...projets.etats.keys()][0]!;
    const fichiers = projets.etats.get(id)!.fichiers;
    fichiers.set('src/pages/contact.tsx', "export default function C() { envoyerLeFormulaire({ formKey: 'contact', donnees: {} }); return null; }");
    fichiers.set(CHEMIN_DU_CAHIER, JSON.stringify({ journeys: [UN] }));
    const f = await projets.fichiers(c.compte, id);
    if (!f.lu) throw new Error('fichiers');
    const arbre = await lArbreLu(f.valeur, magasin);
    if (!arbre.lu) throw new Error(arbre.erreurs.join(' | '));
    await projets.enregistrerUnBuild(c.compte, id, { empreinte: arbre.empreinte, vert: true, ecarts: [] });
    const p = await jouerLaRecette(c, id, 'apercu');
    expect(p!.parcours.find((x) => x.nom === UN.name)!.gestes).toEqual(['envoyer:contact']);
    const r = await appelerUnOutil(c, 'get_project_state', { project: id });
    if (!r.connu || 'invalide' in r) throw new Error('appel invalide');
    const cov = (r.rendu as unknown as { acceptance: { coverage: { tested: string[]; not_tested?: { action: string; never_played?: boolean }[]; next?: string } } }).acceptance.coverage;
    expect(cov.tested).toEqual(['envoyer:contact']);
    const declares = lesGestesDeclares(arbre.manifeste, f.valeur).map((g) => g.cle);
    expect(cov.not_tested?.map((g) => g.action)).toEqual(declares.filter((g) => g !== 'envoyer:contact'));
    if (cov.not_tested?.length) expect(cov.next).toMatch(/src\/recette\.json/);
  });
});
