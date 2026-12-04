/**
 * LES COMPTES QU'UNE APP DEMANDE — lus de ce qu'elle déclare (app.json) et de ce que son code APPELLE (le protocole des
 * agents `ctx.ia`, `ctx.courriel`, `ctx.sms`, `ctx.telephone`, et `connecteur.appeler('<nom>')` des pages comme des agents),
 * chacun avec son état réel d'après les secrets posés. PUR.
 *
 * Remplace la ligne « demande la clé de votre fournisseur (Secrets) » du tableau des fonctions, qui ne disait ni lequel,
 * ni où l'ouvrir, ni si la clé collée marchait (Antoine, 04/12 : trop de comptes créés à la main, sans guide).
 * Ce n'est pas une liste de mots-clés métier : ce sont les noms du protocole que vavi fournit lui-même à l'app.
 */
import type { Manifeste } from '@/lib/backend/app/manifeste';
import { MODELES_DE_CONNECTEURS } from '@/lib/connecteurs/l-acces';
import { MODELES_OAUTH, secretDuClient, type NomDeFournisseur } from '@/lib/connecteurs/l-autorisation';
import { secretDuConnecteur } from '@/lib/connecteurs/les-connecteurs';
import { COURRIEL, COURRIEL_CONSEILLE, IA, TELEPHONE, type Langue, type Service } from './les-services';
import { ORDRE, EXPEDITEUR, type Fournisseur } from '@/lib/capacites/le-courriel';

/** `pret` : tout est posé ; `incomplet` : une partie ; `a_creer` : rien ; `par_vavi` : vavi l'ouvre, la personne finit chez le service. */
export type EtatDUnCompte = 'pret' | 'incomplet' | 'a_creer' | 'par_vavi';

export interface UnCompte {
  /** `ia`, `courriel`, `twilio`, `stripe`, `oauth:<fournisseur>` ou `connecteur:<nom>`. */
  readonly id: string;
  readonly nom: string;
  /** Ce qui, dans l'app, s'en sert : la fonction déclarée, l'agent par son nom à l'écran, « une page ». */
  readonly pour: readonly string[];
  readonly etat: EtatDUnCompte;
  /** Les secrets qui manquent encore (jamais leurs valeurs). */
  readonly manquent: readonly string[];
  /** Le service guidé par cet écran (avec ses pas et ses champs) ; absent : un autre écran de la console le règle. */
  readonly service?: Service;
  /** Pour le courriel : le fournisseur posé, ou le conseillé ; les autres restent proposés. */
  readonly fournisseur?: Fournisseur;
  /** L'écran de la console qui le règle, quand ce n'est pas celui-ci. */
  readonly ecran?: 'paiements' | 'connecteurs';
}

export interface Entree {
  readonly manifeste: Manifeste;
  /** Les fichiers que Claude a écrits (chemin → texte). */
  readonly fichiers: ReadonlyMap<string, string>;
  /** Les noms des secrets posés. */
  readonly secrets: ReadonlySet<string>;
  /** Le compte Stripe relié par vavi ; `null` : inconnu. */
  readonly stripeRelie: boolean | null;
  readonly langue: Langue;
}

const MOTS = {
  fr: { fonction: (f: string) => `la fonction « ${f} »`, agent: (a: string) => `l’agent « ${a} »`, page: 'une page de l’app', vente: 'la vente en ligne' },
  en: { fonction: (f: string) => `the “${f}” function`, agent: (a: string) => `the agent “${a}”`, page: 'a page of the app', vente: 'online sales' },
} as const;

const APPEL_DE_CONNECTEUR = /connecteur\s*\.\s*(?:appeler|outils|outil|relier|comptes|pour)\s*\(\s*['"`]([a-z][a-z0-9_]{1,40})['"`]/g;
const PROTOCOLE = { ia: /\bctx\s*\.\s*ia\s*\./, courriel: /\bctx\s*\.\s*courriel\s*\./, sms: /\bctx\s*\.\s*sms\s*\./, telephone: /\bctx\s*\.\s*telephone\s*\./ } as const;
const AGENT = /^src\/agents\/([a-z][a-z0-9_]*)\.tsx?$/;
const CODE = /^src\/.+\.(?:ts|tsx|js|jsx)$/;

/** PURE — chaque compte que l'app demande, dans l'ordre où il sert le plus souvent ; vide : elle n'appelle aucun service extérieur. */
export function lesComptesDeLApp(e: Entree): readonly UnCompte[] {
  const m = e.manifeste, t = MOTS[e.langue];
  const qui = new Map<string, Set<string>>();
  const ajouter = (id: string, raison: string) => { if (!qui.has(id)) qui.set(id, new Set()); qui.get(id)!.add(raison); };
  const libelleDeLAgent = (nom: string) => m.agents.find((a) => a.nom === nom)?.libelle ?? nom;

  if (m.fonctions.ia) ajouter('ia', t.fonction('ia'));
  if (m.fonctions.courriel) ajouter('courriel', t.fonction('courriel'));
  if (m.fonctions.sms) ajouter('twilio', t.fonction('sms'));
  if (m.fonctions.telephone) ajouter('twilio', t.fonction('telephone'));
  for (const a of m.agents) if (a.reveil.type === 'appel') ajouter('twilio', t.agent(a.libelle));
  if (m.fonctions.panier || m.tables.some((x) => x.vente) || m.roles.some((r) => r.obtenu === 'paiement')) ajouter('stripe', t.vente);

  for (const [chemin, texte] of e.fichiers) {
    if (!CODE.test(chemin)) continue;
    const agent = AGENT.exec(chemin)?.[1];
    const raison = agent ? t.agent(libelleDeLAgent(agent)) : t.page;
    if (agent) {
      if (PROTOCOLE.ia.test(texte)) ajouter('ia', raison);
      if (PROTOCOLE.courriel.test(texte)) ajouter('courriel', raison);
      if (PROTOCOLE.sms.test(texte) || PROTOCOLE.telephone.test(texte)) ajouter('twilio', raison);
    }
    for (const x of texte.matchAll(APPEL_DE_CONNECTEUR)) ajouter(`connecteur:${x[1]}`, raison);
  }

  const pose = (n: string) => e.secrets.has(n);
  const etatDe = (noms: readonly string[]): EtatDUnCompte => (noms.every(pose) ? 'pret' : noms.some(pose) ? 'incomplet' : 'a_creer');
  const comptes: UnCompte[] = [];
  const pour = (id: string) => [...(qui.get(id) ?? [])];

  if (qui.has('stripe')) comptes.push({ id: 'stripe', nom: 'Stripe', pour: pour('stripe'), etat: e.stripeRelie ? 'pret' : 'par_vavi', manquent: [], ecran: 'paiements' });
  if (qui.has('courriel')) {
    // Le premier fournisseur dont une clé est posée ; sinon le conseillé (Brevo, le premier de l'ordre).
    const f = ORDRE.find((x) => COURRIEL[x].champs.some((c) => c.secret !== EXPEDITEUR && pose(c.secret))) ?? COURRIEL_CONSEILLE;
    const noms = COURRIEL[f].champs.map((c) => c.secret);
    comptes.push({ id: 'courriel', nom: COURRIEL[f].nom, pour: pour('courriel'), etat: etatDe(noms), manquent: noms.filter((n) => !pose(n)), service: COURRIEL[f], fournisseur: f });
  }
  for (const [id, s] of [['ia', IA], ['twilio', TELEPHONE]] as const) {
    if (!qui.has(id)) continue;
    const noms = s.champs.map((c) => c.secret);
    comptes.push({ id, nom: s.nom, pour: pour(id), etat: etatDe(noms), manquent: noms.filter((n) => !pose(n)), service: s });
  }

  // Les connecteurs : un compte relié par OAuth demande le client du propriétaire ; un logiciel à clé, son branchement.
  const parClient = new Map<NomDeFournisseur, Set<string>>();
  for (const id of [...qui.keys()].filter((x) => x.startsWith('connecteur:')).sort()) {
    const nom = id.slice('connecteur:'.length);
    const oauth = MODELES_OAUTH.find((x) => x.nomDansLApp === nom);
    if (oauth) {
      if (!parClient.has(oauth.fournisseur)) parClient.set(oauth.fournisseur, new Set());
      for (const r of pour(id)) parClient.get(oauth.fournisseur)!.add(`${r} (${oauth.nom})`);
      continue;
    }
    const modele = MODELES_DE_CONNECTEURS.find((x) => x.nomDansLApp === nom);
    const secret = secretDuConnecteur(nom);
    comptes.push({ id, nom: modele?.nom ?? nom, pour: pour(id), etat: pose(secret) ? 'pret' : 'a_creer', manquent: pose(secret) ? [] : [secret], ecran: 'connecteurs' });
  }
  for (const [f, raisons] of parClient) {
    const secret = secretDuClient(f);
    comptes.push({ id: `oauth:${f}`, nom: { google: 'Google', meta: 'Meta (Facebook, Instagram)', linkedin: 'LinkedIn' }[f], pour: [...raisons],
      etat: pose(secret) ? 'pret' : 'a_creer', manquent: pose(secret) ? [] : [secret], ecran: 'connecteurs' });
  }
  return comptes;
}

/** PURE — combien restent à faire (pour le menu, la vue d'ensemble et Claude). */
export const combienAFaire = (cs: readonly UnCompte[]): number => cs.filter((c) => c.etat === 'a_creer' || c.etat === 'incomplet' || c.etat === 'par_vavi').length;
