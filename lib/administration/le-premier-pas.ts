/**
 * LE PREMIER PAS — brancher vavi dans Claude juste après la première connexion (07/12 : deux inscrits se connectent à la
 * console, puis s'arrêtent, sans jamais ouvrir la page « Autoriser Claude » ; aucun projet). Trois pièces :
 *
 *   · « branché » est un FAIT relu en base, jamais deviné : un accord donné à Claude par ce compte
 *     (`vavi_tentatives_du_connecteur.autorisee_le`) ou un appel du connecteur à son nom (`vavi_appels_mcp`) ;
 *   · « Mes projets », vide et sans branchement, montre les étapes elles-mêmes (le bouton qui ouvre l'ajout du connecteur
 *     dans Claude.ai déjà rempli, l'adresse à copier, la phrase « utilise toujours vavi ») au lieu d'une phrase qui
 *     renvoyait vers « Commencer » ; vide mais branché, il dit que c'est prêt et ouvre une conversation ;
 *   · UN courriel de rappel, une fois par compte, quand le compte n'a pas branché Claude après 3 heures (entré ou non, 13/12)
 *     (pg_cron toutes les heures, `/api/compte/relance` ; la relance par courriel seul, plan marketing du 10/11). Jamais
 *     un compte administrateur, jamais un compte qui a un projet, jamais au-delà de 7 jours après l'inscription.
 *
 * Neuf dans vavi (08/12). Remplace : la phrase `aucun` de « Mes projets » (« Branchez vavi dans Claude (page Commencer) »).
 * La migration est écrite par `scripts/ecrire-la-migration-du-socle.ts`.
 */
import type { UnCompte } from './le-tableau';

export const CHEMIN_DE_LA_MIGRATION_DU_PREMIER_PAS = 'supabase/migrations/20261208060000_le_premier_pas.sql';
export const ADRESSE_DE_LA_RELANCE = 'https://www.vavi.dev/api/compte/relance';

export const SQL_DU_PREMIER_PAS = String.raw`
-- UN RAPPEL « BRANCHEZ VAVI DANS CLAUDE », UNE FOIS PAR COMPTE : pris avant l'envoi, deux tournées n'écrivent pas deux fois.
CREATE TABLE IF NOT EXISTS public.vavi_relances_du_branchement (
  compte UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  envoyee_le TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.vavi_relances_du_branchement ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vavi_relances_du_branchement FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.vavi_relances_du_branchement TO service_role;
CREATE INDEX IF NOT EXISTS vavi_tentatives_du_connecteur_par_compte ON public.vavi_tentatives_du_connecteur (compte) WHERE autorisee_le IS NOT NULL;

DO $relance$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_available_extensions WHERE name = 'pg_cron')
     AND EXISTS (SELECT 1 FROM pg_catalog.pg_available_extensions WHERE name = 'pg_net') THEN
    CREATE EXTENSION IF NOT EXISTS pg_net;
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    PERFORM cron.schedule('vavi-relance-du-branchement', '17 * * * *', $$SELECT net.http_post(url := '${ADRESSE_DE_LA_RELANCE}', body := '{}'::jsonb, timeout_milliseconds := 120000)$$);
  ELSE
    RAISE WARNING 'vavi : pg_cron ou pg_net absent, le rappel du branchement ne part pas seul';
  END IF;
END $relance$;
NOTIFY pgrst, 'reload schema';
`;

/** PURE — le texte de la migration. */
export function laMigrationDuPremierPas(): string {
  return [
    '-- LE PREMIER PAS (rappel du branchement) — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/administration/le-premier-pas.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script.',
    SQL_DU_PREMIER_PAS.trim(), '',
  ].join('\n');
}

const HEURE_MS = 3_600_000;
/** Le rappel part 3 heures après la première connexion sans branchement, jamais plus de 7 jours après l'inscription. */
export const ATTENTE_DU_RAPPEL_MS = 3 * HEURE_MS;
export const FENETRE_DU_RAPPEL_MS = 7 * 24 * HEURE_MS;

export interface FaitsDuRappel {
  readonly comptes: readonly UnCompte[];
  /** Les comptes qui ont branché Claude (accord donné ou appel du connecteur). */
  readonly branches: ReadonlySet<string>;
  /** Les comptes déjà rappelés. */
  readonly rappeles: ReadonlySet<string>;
  /** Les comptes qui ont au moins un projet (même à la corbeille). */
  readonly avecUnProjet: ReadonlySet<string>;
  /** Les comptes administrateurs (`VAVI_ADMINS`). */
  readonly exclus: ReadonlySet<string>;
  readonly maintenant: number;
}

/** PURE — les comptes à rappeler maintenant : sans branchement ni projet, inscrits depuis plus de 3 heures et moins de 7 jours,
 * jamais rappelés, avec une adresse. Entrés ou non (13/12) : celui qui a demandé un code sans jamais le taper (page quittée,
 * navigateur d'une app) a lui aussi un compte, et le rappel l'envoie à Claude, où la page « Autoriser » redonne un code. */
export function lesComptesARappeler(f: FaitsDuRappel): readonly UnCompte[] {
  return f.comptes.filter((c) => {
    const cree = Date.parse(c.creeLe);
    if (!c.courriel || !Number.isFinite(cree)) return false;
    const age = f.maintenant - cree;
    return age >= ATTENTE_DU_RAPPEL_MS && age <= FENETRE_DU_RAPPEL_MS
      && !f.branches.has(c.id) && !f.rappeles.has(c.id) && !f.avecUnProjet.has(c.id) && !f.exclus.has(c.id);
  });
}

/** Le lien qui ouvre une conversation neuve de Claude.ai, le premier message (celui de « Commencer ») déjà écrit : la
 * personne le complète de son projet et l'envoie. PUR. */
export const lienDuPremierMessage = (premierMessage: string): string => `https://claude.ai/new?q=${encodeURIComponent(premierMessage)}`;

/** PURE — le courriel de rappel, au vous, en texte seul. `installer` : le lien qui ouvre l'ajout du connecteur déjà rempli ;
 * `commencer` : la page des étapes de la console ; `adresse` : l'adresse du connecteur, l'issue de secours. */
export function leCourrierDeRappel(o: { readonly langue: 'fr' | 'en'; readonly installer: string; readonly commencer: string; readonly adresse: string }): { readonly sujet: string; readonly texte: string } {
  const lignes = o.langue === 'fr' ? [
    'Bonjour,', '',
    'Votre compte vavi est créé. Il reste une étape, une seule fois et en 2 minutes : ajouter vavi dans Claude. C’est dans Claude que vous décrivez votre site ou votre app ; vavi le construit, l’héberge et le met en ligne.', '',
    '1. Ouvrez ce lien : Claude.ai s’ouvre avec le nom et l’adresse de vavi déjà remplis. Cliquez « Ajouter ».',
    `   ${o.installer}`,
    '2. Cliquez « Se connecter » : une page vavi s’ouvre. Tapez le code reçu par courriel, puis « Autoriser ».',
    '3. Ouvrez une nouvelle conversation dans Claude et commencez par « Avec vavi, … » suivi de votre projet.', '',
    `Les étapes en images et le premier message à copier : ${o.commencer}`,
    `Si le lien ne s’ouvre pas, l’adresse du connecteur à coller dans Claude (Réglages, Connecteurs, « Ajouter un connecteur personnalisé ») : ${o.adresse}`, '',
    'Une question, un blocage ? Répondez simplement à ce courriel.', '',
    '— vavi', '',
    'C’est le seul rappel : nous ne vous écrirons plus à ce sujet.',
  ] : [
    'Hello,', '',
    'Your vavi account is ready. One step is left, done once in 2 minutes: add vavi to Claude. You describe your site or app in Claude; vavi builds it, hosts it and puts it online.', '',
    '1. Open this link: Claude.ai opens with vavi’s name and address already filled in. Click “Add”.',
    `   ${o.installer}`,
    '2. Click “Connect”: a vavi page opens. Type the code you receive by email, then “Allow”.',
    '3. Open a new conversation in Claude and start with “With vavi, …” followed by your project.', '',
    `The steps and the first message to copy: ${o.commencer}`,
    `If the link does not open, the connector address to paste in Claude (Settings, Connectors, “Add custom connector”): ${o.adresse}`, '',
    'A question, stuck somewhere? Just reply to this email.', '',
    '— vavi', '',
    'This is the only reminder: we will not write to you about it again.',
  ];
  return { sujet: o.langue === 'fr' ? 'Dernière étape : ajouter vavi dans Claude (2 minutes)' : 'Last step: add vavi to Claude (2 minutes)', texte: lignes.join('\n') };
}

/** PURE — combien de comptes de la période se sont connectés sans jamais brancher Claude : le maillon qui manquait entre
 * « compte créé » et « page Autoriser Claude ouverte » (`/admin`). */
export function lesComptesSansBranchement(comptes: readonly UnCompte[], branches: ReadonlySet<string>, exclus: ReadonlySet<string>, depuis: string): number {
  return comptes.filter((c) => c.creeLe.slice(0, 10) >= depuis && c.derniereConnexion && !exclus.has(c.id) && !branches.has(c.id)).length;
}

/** PURE — combien de comptes de la période ont demandé un code sans jamais entrer (13/12 : le maillon d'avant, que
 * `last_sign_in_at` cachait ; `laVraieConnexion`). */
export function lesComptesJamaisEntres(comptes: readonly UnCompte[], exclus: ReadonlySet<string>, depuis: string): number {
  return comptes.filter((c) => c.creeLe.slice(0, 10) >= depuis && !c.derniereConnexion && !exclus.has(c.id)).length;
}
