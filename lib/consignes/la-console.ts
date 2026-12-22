/**
 * LA CONSOLE DE VAVI, telle que Claude doit la connaître (Antoine, 28/11 : « Claude doit toujours connaître le
 * fonctionnement de la console vavi pour conseiller et orienter l'utilisateur », et l'aider à faire un réglage qu'il est
 * seul à pouvoir faire, comme coller le client Google de son app).
 *
 * UNE SEULE SOURCE : les écrans d'un projet (leur nom affiché, en français et en anglais, et ce que chacun permet), lus
 * par le menu de la console (`app/projets/[id]/la-navigation.ts`) ET rendus à Claude par `get_project_state`, avec
 * l'adresse de chaque écran pour ce projet. Un écran ajouté au menu sans sa ligne ici ne compile pas. PUR.
 */
export type Ecran = '' | 'gerer' | 'textes' | 'donnees' | 'utilisateurs' | 'messages' | 'visites' | 'fonctions' | 'contenu' | 'referencement' | 'versions' | 'paiements' | 'confidentialite' | 'secrets' | 'connecteurs' | 'domaine' | 'recette' | 'regles' | 'planning' | 'disponibilites' | 'calendriers' | 'agents' | 'a-valider' | 'resultats' | 'plan' | 'comptes' | 'commandes' | 'articles';

export interface EcranDeLaConsole { readonly fr: string; readonly en: string; readonly sert: string }

export const ECRANS: Readonly<Record<Ecran, EcranDeLaConsole>> = {
  '': { fr: 'Vue d’ensemble', en: 'Overview', sert: 'preview, the Publish button (only the person puts the site online), export, the address online' },
  gerer: { fr: 'Gérer le contenu', en: 'Manage content', sert: 'the person rewrites texts, images, colours and fonts without Claude' },
  articles: { fr: 'Articles', en: 'Articles', sert: 'the blog articles of src/articles-du-site.json, written, changed or removed by the person without Claude (title, introduction, section, date, photo, text); each saved article rebuilds the preview and is pre-rendered as its own page; it goes online with Publish. Shown once a page declares `contenu = \'articles\'`' },
  textes: { fr: 'Textes', en: 'Texts', sert: 'leads to Manage content' },
  contenu: { fr: 'Apparence et titres', en: 'Appearance and titles', sert: 'leads to Manage content' },
  recette: { fr: 'Recette (tests)', en: 'Acceptance tests', sert: 'each page opening for whom it is made, then the journeys of src/recette.json, replayed after each build' },
  referencement: { fr: 'Référencement (SEO)', en: 'Search (SEO)', sert: 'page titles and descriptions, Google verification, what Google and AI assistants read; the SEO agent (weekly report, proposals the owner applies or dismisses; it writes with the owner’s Anthropic key)' },
  versions: { fr: 'Versions', en: 'Versions', sert: 'every saved version; going back to one' },
  planning: { fr: 'Planning', en: 'Schedule', sert: 'the periods a table holds (bookings, appointments) on a calendar; a free slot opens a dated row' },
  disponibilites: { fr: 'Disponibilités', en: 'Availability', sert: 'for a table that takes bookings: opening hours (shared or per resource), closures (holidays, works) set by the owner without Claude; the database refuses a booking outside them' },
  calendriers: { fr: 'Synchroniser les calendriers', en: 'Calendar sync', sert: 'for a table whose periods cannot overlap (a rental, a room): the iCal address vavi serves, to paste into Airbnb, Booking, Google Calendar…, and the iCal addresses of those platforms, pasted here, read every 15 minutes and just before each payment; a period taken elsewhere can no longer be booked in the app' },
  agents: { fr: 'Agents', en: 'Agents', sert: 'each agent of the app (work done without anyone): when it wakes up, its recent runs (result, error, AI tokens), pause and resume it, run a timed agent now; the AI tokens of this month per agent with an estimated cost, and a monthly token cap for the whole app, set by the owner' },
  resultats: { fr: 'Résultats', en: 'Results', sert: 'what the marketing and sales actions bring, over 7, 30 or 90 days vs the period before: visits → messages received → sales confirmed by Stripe (conversion rates), visits per campaign (utm_campaign), the outreach of the agents (prepared, sent, set aside, unsubscribes), the AI cost of the agents this month and per sale, and the `indicateurs` app.json declares (computed by the app database, as in its pages); a campaign-link maker (utm_source, utm_medium, utm_campaign); the Monday report emailed to the owner, on by default, turned off here' },
  plan: { fr: 'Plan', en: 'Plan', sert: 'the marketing and sales plan written by Claude with the owner (src/plan.json, `how_to.marketing_plan`): the offer, the targets, each objective against this month (real figure, expected pace, ahead or behind), each action with who does it (the owner, or an agent and its last run) and the visits of its campaign; read-only, changed by asking Claude' },
  'a-valider': { fr: 'À valider', en: 'To approve', sert: 'the messages the agents PREPARED (ctx.courriel.preparer, ctx.sms.preparer): the owner reads, edits, sends or sets each aside; nothing marketing leaves without this click. Also the opt-out list (« ne plus écrire à »): addresses that used the unsubscribe link vavi adds to every marketing email, or that the owner adds by hand; they receive no marketing message from the app any more (an invoice or a confirmation sent with `service: true` still goes)' },
  donnees: { fr: 'Données', en: 'Data', sert: 'the rows of each table: search, add, change, delete, CSV import and export, planning' },
  utilisateurs: { fr: 'Utilisateurs', en: 'Users', sert: 'the accounts of the app, their roles, invitations' },
  messages: { fr: 'Messages', en: 'Messages', sert: 'what the forms of the site received' },
  visites: { fr: 'Visites', en: 'Visits', sert: 'visits of the site online, without cookies' },
  commandes: { fr: 'Commandes', en: 'Orders', sert: 'the orders of a shop (paid, to ship, delivered, cancelled): buyer, items, amount, invoice number; mark shipped (with a tracking note e-mailed to the buyer), delivered, or cancel' },
  paiements: { fr: 'Paiements', en: 'Payments', sert: 'the Stripe account of the owner, orders and invoices (an app that sells)' },
  domaine: { fr: 'Domaine', en: 'Domain', sert: 'the person’s own domain name' },
  fonctions: { fr: 'Fonctions', en: 'Functions', sert: 'what the app uses from vavi (AI, email, SMS…) and what is still missing; each agent, with the internet addresses it may reach' },
  regles: { fr: 'Règles', en: 'Rules', sert: 'the business rules the database holds on rows' },
  confidentialite: { fr: 'Confidentialité', en: 'Privacy', sert: 'the record of processing (GDPR) derived from app.json' },
  connecteurs: { fr: 'Connecteurs', en: 'Connectors', sert: 'software the app and its agents call by name: one with a key (n8n, Algolia, Cloudinary, Cal.com, Supabase, or any API or MCP server: the form « N’importe quel logiciel avec une clé », first under « Brancher un logiciel »; `how_to: "key_connector"` gives a link that fills it in except the key), or an account connected by OAuth (Gmail, Google Calendar, Google Sheets) through the OAuth client of the owner, pasted here; how many users of the app connected their own account' },
  comptes: { fr: 'Services extérieurs', en: 'Outside services', sert: 'the accounts the app needs at other services, read from app.json and from what its code calls (AI: Anthropic; e-mails: Brevo, Mailjet, Resend or SendGrid; SMS and phone: Twilio; Stripe; plugged-in software): for each, what uses it, the link to create the account, where to find the key, the form to paste it, and an immediate read-only TRY of the key (accepted, refused, or the step left at the service: sender address not verified, number not in the account). vavi creates no account for the person: send them here, never ask for a key in the conversation' },
  secrets: { fr: 'Clés secrètes', en: 'Secret keys', sert: 'secret keys of the app (ANTHROPIC_API_KEY for AI, email or SMS provider keys), never shown again' },
};

/** Ce que Claude dit, pas à pas, pour un réglage que la personne fait elle-même dans la console. */
export const REGLAGES = {
  client_google: [
    'Why: Google shows the consent page with the name of the person’s application, and the person (not vavi) gets the access verified by Google. Gmail is a restricted scope: beyond 100 test users, Google requires its verification and a yearly third-party security assessment; in test mode, access expires after 7 days.',
    '1. console.cloud.google.com: create a project (or pick one).',
    '2. APIs & Services → Library: enable the API the app uses (Gmail API, Google Calendar API, Google Sheets API, Google Search Console API, My Business Business Information API + Google My Business API for the business profile, which Google opens only on request).',
    '3. OAuth consent screen: app name, support email, the scopes (gmail.modify, calendar.events or spreadsheets); in test mode, add the test users’ addresses.',
    '4. Credentials → Create credentials → OAuth client ID → Web application; authorised redirect URI: {retour}.',
    '5. In the vavi console, Connectors → “Your Google client”: paste the Client ID and Client secret, then “Connect Gmail” (or Calendar, Sheets) and accept on Google’s page.',
    '6. Each user of the app then connects their own mailbox from the app (the page that calls `capacites.connecteur.relier`); in test mode, only the test users added in step 3 can.',
    '7. To open it beyond the test users and remove the “unverified app” warning: `google_verification`.',
  ],
  // 29/11 : publier sur Facebook, Instagram, LinkedIn (Antoine : des agents de promotions et de nouvelles).
  client_meta: [
    'Why: Meta shows the consent page with the name of the person’s own Meta app; the access lasts 60 days, then the owner clicks “Reconnect” in Connectors (Meta gives no renewal).',
    '1. developers.facebook.com/apps: Create app → type “Business” (or “Other” then Business).',
    '2. Add the product “Facebook Login for Business” (or “Facebook Login”); in its Settings, Valid OAuth Redirect URIs: {retour}.',
    '3. For Instagram: the Instagram account must be a professional account linked to a Facebook page the owner manages.',
    '4. App settings → Basic: copy the App ID and the App Secret; in the vavi console, Connectors → “Your Meta (Facebook, Instagram) client”: paste them as Client ID and Client secret, then “Connect Pages Facebook” or “Connect Instagram”.',
    '5. In development mode, only people with a role on the Meta app (the owner) can connect: enough to post on the owner’s own page. For other people’s pages, Meta requires App Review of pages_manage_posts / instagram_content_publish and business verification.',
    'In the agent: `ctx.connecteur.appeler(\'facebook\', { chemin: \'/me/accounts\' })` gives the pages and each page’s access_token; post with POST `/<page-id>/feed` and requete `{ message, access_token: <page token> }`. Instagram: GET `/me/accounts?fields=instagram_business_account`, then POST `/<ig-id>/media` `{ image_url, caption }` (a public image URL) and POST `/<ig-id>/media_publish` `{ creation_id }`.',
    'Ads (connector `meta_ads`, 29/11): add the product “Marketing API” to the same Meta app, then “Connect Publicités Meta”. In development mode it reaches the owner’s own ad accounts (enough for their own campaigns); managing other people’s ads needs Advanced Access to ads_management (App Review). It spends the owner’s money: say so before preparing a campaign.',
    'In the agent: GET `/me/adaccounts?fields=name,currency` gives `act_<id>`; POST `/act_<id>/campaigns` `{ name, objective: \'OUTCOME_TRAFFIC\', special_ad_categories: [], status: \'PAUSED\' }`; POST `/act_<id>/adsets` `{ name, campaign_id, daily_budget (in cents of the account currency), billing_event: \'IMPRESSIONS\', optimization_goal: \'LINK_CLICKS\', targeting: { geo_locations: { countries: [\'FR\'] }, age_min, interests: [{ id, name }] }, status: \'PAUSED\' }` (interest ids from GET `/search?type=adinterest&q=<word>`); POST `/act_<id>/ads` with a creative and `status: \'PAUSED\'`; GET `/<campaign>/insights?fields=clicks,reach,spend` for the results. vavi REFUSES any write that sets a status to ACTIVE and any creation without `status: \'PAUSED\'`: the owner activates it in Meta Ads Manager. Meta offers no targeting by membership of a Facebook group: never promise it.',
  ],
  client_linkedin: [
    'Why: LinkedIn shows the consent page with the name of the person’s own LinkedIn app; the access lasts 60 days, then the owner clicks “Reconnect” in Connectors (LinkedIn renews only for approved partners).',
    '1. linkedin.com/developers/apps: Create app (it is linked to a LinkedIn company page the owner administers).',
    '2. Products: add “Sign In with LinkedIn using OpenID Connect” and “Share on LinkedIn”.',
    '3. Auth: Authorized redirect URLs: {retour}; copy the Client ID and the Primary Client Secret.',
    '4. In the vavi console, Connectors → “Your LinkedIn client”: paste them, then “Connect LinkedIn”.',
    '5. This posts in the person’s own name. Posting as a company page needs LinkedIn’s Community Management API, granted on request: say so, never promise it.',
    'In the agent: `ctx.connecteur.appeler(\'linkedin\', { chemin: \'/v2/userinfo\' })` gives `sub`; post with POST `/rest/posts` and requete `{ author: \'urn:li:person:<sub>\', commentary, visibility: \'PUBLIC\', distribution: { feedDistribution: \'MAIN_FEED\', targetEntities: [], thirdPartyDistributionChannels: [] }, lifecycleState: \'PUBLISHED\', isReshareDisabledByAuthor: false }` (vavi adds the LinkedIn version headers).',
  ],
} as const;

/**
 * SORTIR LE CLIENT GOOGLE DU MODE TEST, LE FAIRE VALIDER (Antoine, 28/11 : vavi guide pas à pas, Claude prépare les textes ;
 * vavi ne fournit aucun client). Google n'a aucune API pour publier ni demander la validation : c'est le propriétaire qui
 * clique, dans SON Google Cloud. UNE SEULE SOURCE : l'écran Connecteurs l'affiche (fr, en), `get_project_state` la rend
 * à Claude (`console.how_to.google_verification`). `{domaine}` : le domaine à soi de l'app ; `{retour}` : le chemin du
 * retour d'accord. PUR.
 */
export interface EtapeDeValidation { readonly fr: string; readonly en: string; readonly lien?: string }

export const LA_VALIDATION_GOOGLE: readonly EtapeDeValidation[] = [
  { fr: 'Branchez le domaine à vous de l’app (écran Domaine). Google ne valide que des domaines qui sont à vous : une adresse en sites.vavi.dev ne peut pas l’être.',
    en: 'Connect the app’s own domain (Domain screen). Google only verifies domains you own: a sites.vavi.dev address cannot be.' },
  { fr: 'Prouvez à Google que ce domaine est à vous, dans Search Console, avec le même compte Google que Google Cloud. La balise de vérification se colle dans l’écran Référencement.',
    en: 'Prove to Google that this domain is yours, in Search Console, with the same Google account as Google Cloud. The verification tag goes in the Search (SEO) screen.', lien: 'https://search.google.com/search-console' },
  { fr: 'Dans Clients, ouvrez votre client et ajoutez l’URI de redirection https://{domaine}{retour}, et retirez celle de vavi (Google veut que chaque domaine soit à vous). Puis, ici, collez à nouveau le client en choisissant « sur votre domaine ».',
    en: 'In Clients, open your client and add the redirect URI https://{domaine}{retour}, and remove vavi’s (Google wants every domain to be yours). Then, here, paste the client again and choose “on your domain”.', lien: 'https://console.cloud.google.com/auth/clients' },
  { fr: 'Dans Branding : nom et logo de l’app, courriel d’assistance, page d’accueil https://{domaine}/, lien vers la page de confidentialité des données Google (Claude l’écrit dans l’app), domaine autorisé {domaine}.',
    en: 'In Branding: the app’s name and logo, support email, home page https://{domaine}/, link to the Google data privacy page (Claude writes it in the app), authorised domain {domaine}.', lien: 'https://console.cloud.google.com/auth/branding' },
  { fr: 'Dans Accès aux données : gardez seulement les accès que l’app utilise, et collez pour chacun la justification que Claude a préparée.',
    en: 'In Data access: keep only the scopes the app uses, and paste for each the justification Claude prepared.', lien: 'https://console.cloud.google.com/auth/scopes' },
  { fr: 'Dans Audience : « Publier l’app » (En production). Les accès ne s’arrêtent plus au bout de 7 jours, mais tant que Google n’a pas validé, 100 personnes au plus, avec l’avertissement « Google n’a pas validé cette application ».',
    en: 'In Audience: “Publish app” (In production). Access no longer stops after 7 days, but until Google verifies it, 100 people at most, with the “Google hasn’t verified this app” warning.', lien: 'https://console.cloud.google.com/auth/audience' },
  { fr: 'Dans le Centre de validation : demandez la validation, avec la vidéo de démonstration (sur YouTube, non répertoriée) tournée en suivant le déroulé de Claude. Comptez quelques jours à quelques semaines.',
    en: 'In the Verification centre: request verification, with the demo video (on YouTube, unlisted) recorded from Claude’s script. Expect a few days to a few weeks.', lien: 'https://console.cloud.google.com/auth/verification' },
  { fr: 'Gmail seulement (accès « restreint ») : Google exige en plus une évaluation de sécurité (CASA) par un évaluateur agréé, payante, à refaire tous les 12 mois. Agenda et Sheets (accès « sensibles ») n’en demandent pas.',
    en: 'Gmail only (a “restricted” scope): Google also requires a security assessment (CASA) by an authorised assessor, paid, renewed every 12 months. Calendar and Sheets (“sensitive” scopes) do not.', lien: 'https://appdefensealliance.dev/casa' },
];

/** Ce que Claude prépare pour la validation : ce que Google demande d'écrire, jamais inventé. */
const CE_QUE_CLAUDE_PREPARE = [
  'Claude prepares, from what the app really does (never invented): (a) a public page of the app on Google data, linked from Branding: which Google data each scope reads or changes and for what feature, kept encrypted in the EU by vavi, never sold, never used for ads or to train AI models, how to remove access (in the app, and at https://myaccount.google.com/permissions), how to have data deleted, the contact; it says word for word “The app’s use and transfer of information received from Google APIs will adhere to the Google API Services User Data Policy, including the Limited Use requirements.” and links /confidentialite;',
  '(b) for each scope, a justification to paste in Data access: the feature, the user action that triggers it, why a narrower scope is not enough;',
  '(c) the demo video script, in English: the home page showing the app name, the button that connects the account, Google’s consent page with the client ID visible in the address bar, then each feature using each scope.',
  'Say the limit plainly: without Google’s verification, at most 100 people and a warning on the consent page; for Gmail, verification also needs the paid yearly security assessment. vavi provides no Google client: the owner clicks in their own Google Cloud.',
] as const;

/** Le pas à pas de la validation, pour Claude (anglais), son domaine posé. PUR. */
export const laValidationGoogle = (domaine: string | null, retour: string): readonly string[] => [
  ...LA_VALIDATION_GOOGLE.map((e, i) => `${i + 1}. ${uneEtape(e.en, domaine, retour)}${e.lien ? ` (${e.lien})` : ''}`), ...CE_QUE_CLAUDE_PREPARE,
];

/** Une étape, son domaine et son retour posés (le domaine absent : `sans`). PUR. */
export const uneEtape = (texte: string, domaine: string | null, retour: string, sans = 'your-domain'): string =>
  texte.replaceAll('{domaine}', domaine ?? sans).replaceAll('{retour}', retour);

/** Les écrans d'un projet, avec leur adresse, pour Claude (`get_project_state`). PUR. */
export function laConsoleDuProjet(adresse: string, projet: string) {
  return Object.entries(ECRANS).filter(([e]) => e !== 'textes' && e !== 'contenu').map(([e, x]) => ({
    screen: { fr: x.fr, en: x.en }, url: `${adresse}/projets/${projet}${e ? `/${e}` : ''}`, for: x.sert,
  }));
}

/** Un réglage, pas à pas, son adresse de retour posée. PUR. */
export const unReglage = (nom: keyof typeof REGLAGES, retour: string): readonly string[] => REGLAGES[nom].map((l) => l.replace('{retour}', retour));
