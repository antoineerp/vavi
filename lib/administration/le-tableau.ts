/**
 * LA PAGE D'ADMINISTRATION — qui l'ouvre, et ce qu'elle montre, calculé de ce que la base a agrégé. PUR.
 *   · `estAdministrateur` — le compte connecté est-il dans la liste que l'hébergeur pose (`VAVI_ADMINS` : des adresses ou
 *     des identifiants de compte, séparés par des virgules) ? Liste vide : personne ;
 *   · `leTableau` — comptes, abonnements et revenus du mois, projets et leurs visites, ventes par boutique, services.
 * Une mesure qui manque vaut `null` (« — »), jamais 0.
 *
 * Neuf dans vavi (lot 8, demande d'Antoine du 24/11).
 */
import { lEtat, lEtatAvecLOffert, estUneOffre, type EtatDeLAbonnement, type Grille, type Offert, laGrille } from '@/lib/abonnements/les-offres';

// Les administrateurs vivent avec les abonnements (un administrateur publie sans offre, 02/12) ; dits ici aussi.
import { estAdministrateur, VARIABLE_DES_ADMINISTRATEURS } from '@/lib/abonnements/les-administrateurs';
export { estAdministrateur, VARIABLE_DES_ADMINISTRATEURS };

export interface UnCompte { readonly id: string; readonly courriel: string | null; readonly creeLe: string; readonly derniereConnexion: string | null }

/**
 * PURE — la dernière connexion VRAIE d'un compte, ou `null` s'il n'est jamais entré (13/12 : un inscrit venu de Facebook,
 * compté « connecté à la console », n'avait jamais tapé son code). Supabase, qui confirme d'office l'adresse
 * (`mailer_autoconfirm`), crée le compte À LA DEMANDE du code et y note une connexion (« immediate_login_after_signup »),
 * quelques millisecondes AVANT d'envoyer le code. Cette connexion-là n'est pas une entrée : personne n'a encore lu le
 * courriel. Un compte créé par Google (aucun code envoyé) ou revenu plus tard garde sa date. Ce qu'il remplace :
 * `last_sign_in_at` lu tel quel.
 */
export function laVraieConnexion(u: { readonly creeLe: string; readonly derniereConnexion: string | null; readonly codeEnvoyeLe: string | null }): string | null {
  if (!u.derniereConnexion) return null;
  const derniere = Date.parse(u.derniereConnexion), cree = Date.parse(u.creeLe), code = u.codeEnvoyeLe ? Date.parse(u.codeEnvoyeLe) : NaN;
  const aLaCreation = Number.isFinite(cree) && Math.abs(derniere - cree) < 5_000;
  return aLaCreation && Number.isFinite(code) && code >= derniere ? null : u.derniereConnexion;
}

/** Ce que `vavi_admin_le_tableau` rend (champs de la base, tels quels). */
export interface LeTableauBrut {
  readonly projets: readonly { id: string; proprietaire: string; nom: string; cree_le: string; en_ligne: boolean; en_ligne_le: string | null; modifie_le: string; nature: string | null; visites: number }[];
  readonly abonnements: readonly { compte: string; offre: string; projets_en_plus: number; statut: string; fin_de_periode: string | null; impaye_depuis: string | null;
    resilie_a_la_fin: boolean; montant_centimes: number | null; cree_le: string; modifie_le: string; abonnement_stripe: string | null }[];
  readonly offerts: readonly { compte: string; offre: string; projets_en_plus: number; jusqu_au: string; motif: string | null }[];
  readonly reductions: readonly { id: string; compte: string | null; pourcent: number; mois: number; coupon: string; valable_jusqu_au: string; retiree_le: string | null; cree_le: string }[];
  readonly tarifs: Readonly<Record<string, unknown>>;
  readonly ventes: readonly { schema: string; devise: string; nombre: number; centimes: number; recentes: number }[];
  readonly builds_en_echec: readonly { projet: string; le: string; ecarts: number; premiere?: unknown }[];
  readonly gestes: readonly { geste: string; cible: string | null; detail: Record<string, unknown>; le: string }[];
}

export interface LigneDeCompte extends UnCompte {
  readonly projets: number; readonly enLigne: number;
  readonly etat: EtatDeLAbonnement;
  /** Ce que Stripe facture au compte par mois (avant réduction) ; `null` : offert, aucun, ou pas dit. */
  readonly montant: number | null;
}

export interface LeTableau {
  readonly comptes: readonly LigneDeCompte[];
  readonly grille: Grille;
  readonly revenus: {
    /** Revenu mensuel récurrent : la somme de ce que facturent les abonnements actifs ou en grâce, avant réductions. */
    readonly mensuel: number; readonly sansMontant: number;
    readonly abonnes: number; readonly offerts: number; readonly enGrace: number; readonly suspendus: number;
    readonly nouveauxCeMois: number; readonly resiliesCeMois: number;
  };
  readonly projets: readonly (LeTableauBrut['projets'][number] & { readonly courriel: string | null; readonly ventes: { readonly nombre: number; readonly recentes: number; readonly montants: string } | null })[];
  /** Ce que les gens construisent : par nature (site, boutique, app…), créés, en ligne, dont le propriétaire paie, avec des visites. */
  readonly parNature: readonly { readonly nature: string; readonly crees: number; readonly enLigne: number; readonly payants: number; readonly visites: number; readonly ventes: number }[];
  readonly visites: { readonly total: number; readonly parSite: readonly { readonly nom: string; readonly visites: number }[] };
  readonly reductions: LeTableauBrut['reductions'];
  /** Chaque build en échec, avec sa première erreur en clair (`null` : la base ne la dit pas). */
  readonly buildsEnEchec: readonly { readonly projet: string; readonly le: string; readonly ecarts: number; readonly erreur: string | null }[];
  readonly gestes: LeTableauBrut['gestes'];
}

/** PURE — le tableau sans les projets des administrateurs (leurs essais) ni leurs builds en échec : sans ce second
 * filtre, un essai d'Antoine se lisait « Projet supprimé » dans les builds en échec (incident du 01/12). */
export function sansLesAdministrateurs(b: LeTableauBrut, admins: ReadonlySet<string>): LeTableauBrut {
  const leurs = new Set(b.projets.filter((p) => admins.has(p.proprietaire)).map((p) => p.id));
  return { ...b, projets: b.projets.filter((p) => !leurs.has(p.id)), builds_en_echec: b.builds_en_echec.filter((x) => !leurs.has(x.projet)) };
}

/** PURE — la première erreur d'un build en échec (`{ fichier, fait }`, `construire.ts`), en une ligne : « fichier — fait ». */
export function laPremiereErreur(e: unknown): string | null {
  if (!e || typeof e !== 'object') return null;
  const { fichier, fait } = e as { fichier?: unknown; fait?: unknown };
  if (typeof fait !== 'string' || !fait.trim()) return null;
  const ligne = `${typeof fichier === 'string' && fichier ? `${fichier} — ` : ''}${fait.replace(/\s+/g, ' ').trim()}`;
  return ligne.length > 300 ? `${ligne.slice(0, 299)}…` : ligne;
}

/** PURE — le tableau, de la base agrégée et des comptes de Supabase. `schemaDe` : le schéma de la base d'un projet. */
export function leTableau(b: LeTableauBrut, comptes: readonly UnCompte[], maintenant: number, schemaDe: (projet: string) => string | null): LeTableau {
  const debutDuMois = (() => { const d = new Date(maintenant); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); })();
  const abonnement = new Map(b.abonnements.map((a) => [a.compte, a]));
  const offert = new Map(b.offerts.flatMap((o): [string, Offert][] => (estUneOffre(o.offre) ? [[o.compte, { offre: o.offre, projetsEnPlus: o.projets_en_plus, jusquAu: o.jusqu_au }]] : [])));
  const courriel = new Map(comptes.map((c) => [c.id, c.courriel]));
  const lignes = comptes.map((c): LigneDeCompte => {
    const a = abonnement.get(c.id);
    const paye = lEtat(a && estUneOffre(a.offre) ? { offre: a.offre, projetsEnPlus: a.projets_en_plus, statut: a.statut, finDePeriode: a.fin_de_periode,
      impayeDepuis: a.impaye_depuis, resilieALaFin: a.resilie_a_la_fin } : null, maintenant);
    const etat = lEtatAvecLOffert(paye, offert.get(c.id) ?? null, maintenant);
    const siens = b.projets.filter((p) => p.proprietaire === c.id);
    const facture = (paye.etat === 'actif' || paye.etat === 'grace') && !(etat.etat === 'actif' && etat.offert);
    return { ...c, projets: siens.length, enLigne: siens.filter((p) => p.en_ligne).length, etat, montant: facture ? a?.montant_centimes ?? null : null };
  }).sort((x, y) => y.creeLe.localeCompare(x.creeLe));
  const factures = lignes.filter((l) => (l.etat.etat === 'actif' && !l.etat.offert) || l.etat.etat === 'grace');
  const ventes = new Map<string, LeTableauBrut['ventes'][number][]>();
  for (const v of b.ventes) ventes.set(v.schema, [...(ventes.get(v.schema) ?? []), v]);
  const projets = b.projets.map((p) => {
    const s = ventes.get(schemaDe(p.id) ?? '') ?? [];
    return { ...p, courriel: courriel.get(p.proprietaire) ?? null, ventes: s.length ? { nombre: s.reduce((n, v) => n + Number(v.nombre), 0), recentes: s.reduce((n, v) => n + Number(v.recentes), 0),
      montants: s.map((v) => `${(Number(v.centimes) / 100).toFixed(2)} ${v.devise.toUpperCase()}`).join(' + ') } : null };
  });
  const payeur = new Set(factures.map((l) => l.id));
  const natures = new Map<string, { crees: number; enLigne: number; payants: number; visites: number; ventes: number }>();
  for (const p of projets) {
    const n = natures.get(p.nature ?? 'inconnue') ?? { crees: 0, enLigne: 0, payants: 0, visites: 0, ventes: 0 };
    n.crees += 1; if (p.en_ligne) n.enLigne += 1; if (payeur.has(p.proprietaire)) n.payants += 1;
    n.visites += Number(p.visites); n.ventes += p.ventes?.nombre ?? 0;
    natures.set(p.nature ?? 'inconnue', n);
  }
  return {
    comptes: lignes,
    parNature: [...natures].map(([nature, n]) => ({ nature, ...n })).sort((x, y) => y.crees - x.crees),
    grille: laGrille(b.tarifs),
    revenus: {
      mensuel: factures.reduce((n, l) => n + (l.montant ?? 0), 0), sansMontant: factures.filter((l) => l.montant === null).length,
      abonnes: factures.length, offerts: lignes.filter((l) => l.etat.etat === 'actif' && l.etat.offert).length,
      enGrace: lignes.filter((l) => l.etat.etat === 'grace').length, suspendus: lignes.filter((l) => l.etat.etat === 'suspendu').length,
      nouveauxCeMois: b.abonnements.filter((a) => Date.parse(a.cree_le) >= debutDuMois).length,
      resiliesCeMois: b.abonnements.filter((a) => a.statut === 'canceled' && Date.parse(a.modifie_le) >= debutDuMois).length,
    },
    projets,
    visites: { total: b.projets.reduce((n, p) => n + Number(p.visites), 0),
      parSite: b.projets.filter((p) => Number(p.visites) > 0).map((p) => ({ nom: p.nom, visites: Number(p.visites) })).sort((x, y) => y.visites - x.visites) },
    reductions: b.reductions, buildsEnEchec: b.builds_en_echec.map((x) => ({ projet: x.projet, le: x.le, ecarts: x.ecarts, erreur: laPremiereErreur(x.premiere) })), gestes: b.gestes,
  };
}

/** Les secrets dont vavi a besoin, par service : leur NOM seul, jamais leur valeur. */
export const LES_SERVICES: readonly { readonly service: string; readonly secrets: readonly string[] }[] = [
  { service: 'Supabase', secrets: ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'] },
  // « A|B » : l'un ou l'autre ; le second est le nom que Fly pose en attachant un stockage Tigris.
  { service: 'Stockage des sites (S3)', secrets: ['S3_ENDPOINT|AWS_ENDPOINT_URL_S3', 'S3_BUCKET|BUCKET_NAME', 'S3_ACCESS_KEY|AWS_ACCESS_KEY_ID', 'S3_SECRET_KEY|AWS_SECRET_ACCESS_KEY'] },
  { service: 'Stripe (ventes des apps)', secrets: ['VAVI_STRIPE_SECRET_KEY', 'VAVI_STRIPE_WEBHOOK_SECRET'] },
  { service: 'Stripe (paiement intégré au site des boutiques)', secrets: ['VAVI_STRIPE_PUBLISHABLE_KEY'] },
  { service: 'Stripe (abonnements à vavi)', secrets: ['VAVI_STRIPE_SECRET_KEY', 'VAVI_STRIPE_WEBHOOK_ABONNEMENTS'] },
  { service: 'Courriel (Resend)', secrets: ['RESEND_API_KEY', 'VAVI_EXPEDITEUR'] },
  { service: 'Connecteur Claude (jetons)', secrets: ['VAVI_CLE_DES_JETONS'] },
  { service: 'Administration', secrets: [VARIABLE_DES_ADMINISTRATEURS] },
];

/**
 * PURE — les tableaux de bord de l'hébergement, tirés de la configuration du serveur : le projet Supabase (de son
 * adresse), l'app Fly (`FLY_APP_NAME`, que Fly pose), Stripe (test ou réel selon la clé). Aucun secret n'en sort.
 */
export function lesTableauxDeBord(env: Readonly<Record<string, string | undefined>>): readonly { readonly service: string; readonly liens: readonly { readonly libelle: string; readonly url: string }[]; readonly detail?: string }[] {
  const ref = /^https:\/\/([a-z0-9]{10,40})\.supabase\.co\/?$/.exec(env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '')?.[1];
  const fly = /^[a-z0-9-]{1,63}$/.exec(env.FLY_APP_NAME?.trim() ?? '')?.[0];
  const cle = env.VAVI_STRIPE_SECRET_KEY?.trim() ?? '';
  const stripe = cle ? `https://dashboard.stripe.com/${cle.startsWith('sk_test_') || cle.startsWith('rk_test_') ? 'test/' : ''}` : null;
  return [
    ...(ref ? [{ service: 'Supabase', detail: `projet ${ref}`, liens: [
      { libelle: 'Tableau de bord', url: `https://supabase.com/dashboard/project/${ref}` },
      { libelle: 'Comptes', url: `https://supabase.com/dashboard/project/${ref}/auth/users` },
      { libelle: 'Éditeur SQL', url: `https://supabase.com/dashboard/project/${ref}/sql/new` },
      { libelle: 'Tables', url: `https://supabase.com/dashboard/project/${ref}/editor` },
      { libelle: 'Journaux', url: `https://supabase.com/dashboard/project/${ref}/logs/explorer` },
    ] }] : []),
    ...(fly ? [{ service: 'Fly.io', detail: `app ${fly}${env.FLY_REGION ? `, région ${env.FLY_REGION}` : ''}${env.FLY_IMAGE_REF ? `, image ${env.FLY_IMAGE_REF.split(':').pop()}` : ''}`, liens: [
      { libelle: 'Tableau de bord', url: `https://fly.io/apps/${fly}` },
      { libelle: 'Journaux', url: `https://fly.io/apps/${fly}/monitoring` },
      { libelle: 'Secrets', url: `https://fly.io/apps/${fly}/secrets` },
      { libelle: 'Certificats', url: `https://fly.io/apps/${fly}/certificates` },
    ] }] : []),
    ...(stripe ? [{ service: 'Stripe', detail: stripe.endsWith('test/') ? 'mode test' : 'mode réel', liens: [
      { libelle: 'Paiements', url: `${stripe}payments` },
      { libelle: 'Abonnements', url: `${stripe}subscriptions` },
      { libelle: 'Clients', url: `${stripe}customers` },
      { libelle: 'Comptes connectés', url: `${stripe}connect/accounts/overview` },
    ] }] : []),
  ];
}

/** PURE — chaque service et les secrets qui lui manquent. */
export const lEtatDesServices = (env: Readonly<Record<string, string | undefined>>) =>
  LES_SERVICES.map((s) => ({ service: s.service, manquent: s.secrets.filter((n) => !n.split('|').some((u) => env[u]?.trim())).map((n) => n.split('|')[0]!),
    malFormes: s.secrets.flatMap((n) => n.split('|')).filter((u) => env[u]?.trim() && FORMES[u] && !FORMES[u]!.forme.test(env[u]!.trim())).map((u) => `${u} (${FORMES[u]!.attendu})`) }));

/**
 * La forme qu'un secret doit avoir : posé, mais d'une autre forme, il ne marche pas. INCIDENT 26/11 : la clé publiable de
 * Stripe (`pk_…`) posée à la place de la secrète ; chaque geste Stripe de l'administration était refusé.
 */
const FORMES: Readonly<Record<string, { readonly forme: RegExp; readonly attendu: string }>> = {
  VAVI_STRIPE_SECRET_KEY: { forme: /^(sk|rk)_(test|live)_/, attendu: 'la clé secrète de Stripe, sk_test_… ou sk_live_…, pas la publiable pk_…' },
  VAVI_STRIPE_PUBLISHABLE_KEY: { forme: /^pk_(test|live)_/, attendu: 'la clé publiable de Stripe, pk_test_… ou pk_live_…, du même mode que la clé secrète' },
  VAVI_STRIPE_WEBHOOK_SECRET: { forme: /^whsec_/, attendu: 'le secret de signature du webhook, whsec_…' },
  VAVI_STRIPE_WEBHOOK_ABONNEMENTS: { forme: /^whsec_/, attendu: 'le secret de signature du webhook, whsec_…' },
  RESEND_API_KEY: { forme: /^re_/, attendu: 'une clé Resend, re_…' },
};
