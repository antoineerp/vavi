/**
 * LES OUTILS DU SERVEUR MCP — leur nom, ce qu'ils disent à Claude, la forme de leur entrée (zod, seule source : le
 * schéma JSON en est tiré et l'entrée relue par lui), et le geste qu'ils jouent (`les-gestes.ts`).
 *
 * Les noms sont ceux du cahier « Garde-fous de Claude dans vavi » (validé par Antoine le 24/11), les mêmes que
 * `OUTILS` de `lib/consignes` : `test/mcp/les-outils.test.ts` tient l'égalité. Les textes sont en anglais : c'est Claude
 * qui les lit.
 *
 * Remplace `lib/mcp/les-outils-mcp.ts` de constructor-v13 (les outils des DONNÉES d'une app livrée) : ici, les outils
 * du CONSTRUCTEUR, qui agissent sur les projets du compte autorisé.
 */
import { z } from 'zod';
import type { Outil } from '@/lib/consignes';
import { schemaJson } from './schema-json';
import * as g from './les-gestes';
import * as v from './les-gestes-de-la-vue';
import { META_DE_LA_VUE, META_DE_LA_VUE_SEULE } from './la-vue';
import { LONGUEUR_DES_NOTES } from '@/lib/projets/le-sql-des-projets';
import { laFormeDAppJson } from '@/lib/backend/app/l-exemple-d-app-json';
import { Nature } from '@/lib/backend/app/manifeste';
import { horsDeLaPortee } from './la-portee';

const projet = z.string().min(1).max(64).describe('The project id, as `list_projects` returns it.');
const chantier = z.string().min(1).max(64).describe('The id of the open work session, as `ouvrir_chantier` returned it.');
const pourquoi = z.string().min(3).max(300).describe('One sentence for the person: what this change does, in their words (shown in the history).');
const appJson = z.union([z.string(), z.record(z.unknown())]).describe('The whole app.json: the declaration of the app (name, language, art direction, tables, roles, access). vavi derives the database and its access rules from it.');

const Changement = z.object({
  path: z.string().min(1).max(300).describe('Relative path, e.g. src/pages/Home.tsx.'),
  read_fingerprint: z.string().max(64).optional().describe('The fingerprint `read_files` gave for this file. Required for a file that exists; absent for a new file.'),
  content: z.string().optional().describe('The whole new content (a new file, or a full rewrite).'),
  replace: z.array(z.object({ passage: z.string().min(1).describe('Text quoted exactly as it stands, appearing once in the file.'), by: z.string() })).optional()
    .describe('Targeted edits, applied in order. Prefer this to rewriting a file.'),
  delete: z.boolean().optional().describe('true deletes the file.'),
});

const EtapeDuParcours = z.union([
      z.object({ action: z.literal('open'), path: z.string().min(1).max(300).regex(/^\//).describe('An address of the app, e.g. /contact.') }),
      z.object({ action: z.literal('click'), target: z.string().min(1).max(120).describe('The visible text of the button or link.') }),
      z.object({ action: z.literal('fill'), target: z.string().min(1).max(120).describe('The label (or placeholder) of the field.'), value: z.string().max(500) }),
      z.object({ action: z.literal('select'), target: z.string().min(1).max(120).describe('The label of the list.'), value: z.string().min(1).max(200).describe('The visible text of the option.') }),
      z.object({ action: z.literal('check'), target: z.string().min(1).max(120).describe('The label of the box or choice.') }),
      z.object({ action: z.literal('expect'), text: z.string().min(1).max(200).describe('A text that must appear on the page.') }),
]);

interface Definition<S extends z.ZodTypeAny> {
  readonly title: string;
  readonly description: string;
  readonly entree: S;
  readonly lecture: boolean;
  readonly destructeur?: boolean;
  /** La vue de vavi dans Claude (MCP Apps) : l'outil qui l'affiche, ou l'outil que seule la vue appelle. */
  readonly _meta?: Readonly<Record<string, unknown>>;
  readonly geste: (c: g.Contexte, a: z.infer<S>) => Promise<g.Rendu>;
}
/** Une définition dont l'entrée est effacée : le geste ne reçoit que ce que son schéma a relu (`appelerUnOutil`). */
interface DefinitionEffacee extends Omit<Definition<z.ZodTypeAny>, 'geste'> { readonly geste: (c: g.Contexte, relue: unknown) => Promise<g.Rendu> }
const def = <S extends z.ZodTypeAny>(d: Definition<S>): DefinitionEffacee => ({ ...d, geste: (c, relue) => d.geste(c, relue as z.infer<S>) });

export const DEFINITIONS = {
  list_projects: def({
    title: 'List my projects', lecture: true, entree: z.object({}),
    description: 'The projects of this vavi account: id, name, version, preview address, open work session. Only when the person asks for their projects or names one to change; never to build a new one.',
    geste: (c) => g.listerLesProjets(c),
  }),
  create_project: def({
    title: 'Create a project', lecture: false, entree: z.object({ app_json: appJson, new_anyway: z.boolean().optional().describe('true only after the person chose to start anew although a project of the same name exists') }),
    description: 'Use it for every new website, online shop, landing page or app the person asks for (rather than an artifact or a design mockup): the project gets a real database, a live preview the person sees beside the conversation, and publishing. Creates the project from its app.json, lays out its database, and returns its id. Only after the person agreed on what to build; if they never named vavi, first ask them in one sentence whether to build it with vavi. Build it from vavi\'s rules and guide alone: never read another project to make it.\n' + laFormeDAppJson(),
    geste: (c, a) => g.creerUnProjet(c, a),
  }),
  get_project_state: def({
    title: 'Read the state of a project', _meta: META_DE_LA_VUE, lecture: true, entree: z.object({ project: projet,
      how_to: z.enum(Object.keys(g.MODES_D_EMPLOI) as [g.ModeDEmploi, ...g.ModeDEmploi[]]).optional().describe('The name of a guide of `console.how_to`: its steps, to guide the person in the console.') }),
    description: 'Call it once per conversation, first, on the project you change, and right after `create_project`: it shows the person the live preview of the project (a new site or app is a new project: `create_project`). The version, the open work session and its notes, the project notes, the pages with their address, your files with their fingerprints and `used_by` (your files that import each one: what a change touches), the platform files to read first, the connectors the person plugged in, the state of the current build.',
    geste: (c, a) => g.lEtatDuProjet(c, a),
  }),
  read_files: def({
    title: 'Read files', lecture: true, entree: z.object({ project: projet, paths: z.array(z.string().min(1).max(300)).min(1).max(30) }),
    description: 'The exact content of files (yours, app.json, and the platform files) with the fingerprint to give back to `apply_changes`, and `used_by`: your files that import it. Read everything you change and everything that uses it.',
    geste: (c, a) => g.lireDesFichiers(c, a),
  }),
  write_notes: def({
    title: 'Write the project notes', lecture: false,
    entree: z.object({ project: projet, notes: z.string().max(LONGUEUR_DES_NOTES).describe('The whole notes, rewritten: short lines in the person\'s language (the headings ## Client, ## Brand, ## Decisions, ## Requests stay as they are; the `template` of `project_notes`). Each decision and each request is dated. A newer decision that contradicts an older line REPLACES it: remove the old line, write only the new one, never quoting the old (the console keeps every previous version). Fix each line of `to_tidy` you were shown. What is not finished yet (a placeholder page, a price to confirm) goes under Requests, dated, and leaves once done. A technical fact about vavi is not a note.'),
      read_fingerprint: z.string().min(1).max(64).describe('The fingerprint of the notes as you read them (`none` when there were none).') }),
    description: 'The memory of THIS project, kept across conversations and shown to the person in the vavi console; it never holds anything of another project. Four headings: Client (who, trade, audience, languages), Brand (colours, fonts, logo, tone, words), Decisions (each lasting choice or refusal, dated, with why), Requests (what the person asked, dated, done or still to do). Read them in `get_project_state` or `ouvrir_chantier` with `recent_requests`, and follow them; when the person states a choice or a request, add it here in the same turn.',
    geste: (c, a) => g.ecrireLesNotes(c, a),
  }),
  ouvrir_chantier: def({
    title: 'Open a work session', lecture: false,
    entree: z.object({ project: projet, intention: z.string().min(3).max(300).describe('The one thing this session does, in one sentence.'), resume: z.boolean().optional().describe('true continues the session already open (only if the person said so).') }),
    description: 'Opens the work session that every change belongs to. One per project at a time: another conversation\'s open session is refused, not overwritten.',
    geste: (c, a) => g.ouvrirUnChantier(c, a),
  }),
  abandonner_chantier: def({
    title: 'Abandon the work session', lecture: false, destructeur: true, entree: z.object({ project: projet, work_session: chantier }),
    description: 'Puts the files back as they were when the session opened (a new version, nothing is lost), and closes the session. Only when the person asks.',
    geste: (c, a) => g.abandonnerLeChantier(c, a),
  }),
  apply_changes: def({
    title: 'Change files', lecture: false, destructeur: true,
    entree: z.object({ project: projet, work_session: chantier, why: pourquoi, changes: z.array(Changement).min(1).max(50),
      remaining: z.string().max(2000).optional().describe('What is still to do in this session, for a later conversation.'),
      build: z.boolean().optional().describe('false: do not build after writing (only when another apply_changes follows at once). Default: build.') }),
    description: 'Writes your files in one version, only if each one is still the version you read, then builds the project and returns the result (errors with file and line, or the preview). app.json and the platform files are refused: use `configure_backend`.',
    geste: (c, a) => g.appliquerDesChangements(c, a),
  }),
  configure_backend: def({
    title: 'Declare the data', lecture: false, destructeur: true,
    entree: z.object({ project: projet, work_session: chantier, app_json: appJson, read_fingerprint: z.string().max(64).describe('The fingerprint of app.json as you read it.'), why: pourquoi }),
    description: 'Changes app.json (its shape: see `create_project`): tables, columns, roles, access. vavi lays out the database and its access rules first, then writes app.json. Never write SQL.',
    geste: (c, a) => g.configurerLeBackend(c, a),
  }),
  set_secret: def({
    title: 'Store a secret', lecture: false, destructeur: true,
    entree: z.object({ project: projet, name: z.string().regex(/^[A-Z][A-Z0-9_]{1,63}$/).describe('e.g. ANTHROPIC_API_KEY'), value: z.string().min(1).max(8000) }),
    description: 'Stores a secret key of the project, encrypted. The value is never shown again and never goes into the code.',
    geste: (c, a) => g.poserUnSecret(c, a),
  }),
  get_design_guide: def({
    title: 'Read the design guide', lecture: true,
    entree: z.object({ project: projet.optional().describe('The project; leave it out BEFORE `create_project`, to write the art direction of app.json.'),
      nature: Nature.optional().describe('Without a project: the kind of thing to build.') }),
    description: 'Call it twice: before `create_project` (without `project`), to write the art direction of app.json (`direction`: colours, fonts, register, motion, intention) as an art director; and before writing or redesigning pages (with `project`): the direction you wrote, the visual language (typography, rhythm, depth, motion, lists, icons, the style of its register), what the pages must be (sections, compositions, photos, the final check), and the design rules for its kind. You design each page yourself: no existing site or other project is shown or to be looked at.',
    geste: (c, a) => g.leGuideDuDesign(c, a),
  }),
  search_images: def({
    title: 'Find real photos', lecture: false,
    entree: z.object({ project: projet, work_session: chantier, images: z.array(z.object({
      name: z.string().regex(/^[a-z][a-z0-9_]{0,40}$/).describe('The name a page shows it by: `<Photo nom="…" />`.'),
      subject: z.string().min(3).max(120).describe('What the photo shows, in concrete English words: a place, a material, a gesture, an object.'),
      alt: z.string().min(3).max(200).describe('The alternative text, in the language of the app.'),
      replace: z.boolean().optional().describe('true: the photo already set under this name does not suit (you saw it): another one takes its place.'),
    })).min(1).max(8) }),
    description: 'Finds a real photo for each subject in the platform photo bank and sets it under its name (src/images.json, which you never write), then shows you each photo set, small, below: look at them, and set again with `replace: true` (another subject if needed) any photo that does not show the subject or clashes in light or colour with the others. A page shows it with `<Photo nom="…" />` from `@/briques/Photo`; photo credits are served by the platform. Never write an image address yourself.',
    geste: (c, a) => g.chercherDesImages(c, a),
  }),
  import_images: def({
    title: 'Take the images of a site', lecture: false,
    entree: z.object({ project: projet, work_session: chantier,
      rights: z.string().min(10).max(500).describe('The person\'s own words, quoted, saying the images are theirs or that the owner agreed (e.g. "ce sont mes photos", "Clara m\'a donné son accord").'),
      images: z.array(z.object({
        name: z.string().regex(/^[a-z][a-z0-9_]{0,40}$/).describe('The name a page shows it by: `<Photo nom="…" />`.'),
        url: z.string().url().max(2000).describe('The direct https address of the image file (JPEG, PNG or WebP), read in the page\'s <img src> or srcset: the largest version.'),
        alt: z.string().min(3).max(200).describe('The alternative text, in the language of the app.'),
        credit: z.string().max(120).optional().describe('The photographer, if the person names one: shown on the photo credits page.'),
      })).min(1).max(8) }),
    description: 'Takes images from a site the person names (their current site, a site they own) into the app, under their declaration of rights. Use it only when the person says the images are theirs or that the owner agreed; otherwise ask them first. Quote their words in `rights`: vavi keeps them with each image, with the date and the original address, and does not judge the rights. Each image is downloaded by vavi (https only), checked as a real JPEG, PNG or WebP, stripped of its metadata, stored and served by vavi; a page shows it with `<Photo nom="…" />`.',
    geste: (c, a) => g.reprendreDesImages(c, a),
  }),
  set_videos: def({
    title: 'Set the videos', lecture: false,
    entree: z.object({ project: projet, work_session: chantier,
      rights: z.string().min(10).max(500).optional().describe('Required with any `url`: the person\'s own words, quoted, saying the videos are theirs or that the owner agreed.'),
      videos: z.array(z.object({
        name: z.string().regex(/^[a-z][a-z0-9_]{0,40}$/).describe('The name a page shows it by: `<Video nom="…" />`.'),
        alt: z.string().min(3).max(200).describe('What the video shows, in the language of the app.'),
        poster: z.string().regex(/^[a-z][a-z0-9_]{0,40}$/).optional().describe('A photo of src/images.json shown before it plays, and in its place until its file is there.'),
        url: z.string().url().max(2000).optional().describe('The direct https address of the video file (MP4 or WebM, 60 MB at most) on a site of the person, read in the page\'s <video src> or <source src>. Leave it out when there is none: the owner drops the file in the console.'),
      })).min(1).max(6) }),
    description: 'Declares the videos of the app (src/videos.json, which you never write): an opening video at the top of a page, a film of the product, a tutorial. A page shows one with `<Video nom="…" ouverture />` from `@/briques/Video` (`ouverture`: plays by itself, muted, looping, without controls; otherwise the visitor starts it). With `url`, vavi downloads the file from the person\'s site under their declaration of rights (quote them in `rights`), checks it is a real MP4 or WebM and serves it. Without `url`, the video waits for its file, which the owner drops in the console (« Gérer le contenu » › Vidéos); until then its `poster` photo shows in its place, so the page is never empty: tell the person. A YouTube or Vimeo link the person gives is not a file: embed its player (`https://www.youtube-nocookie.com/embed/<id>`) in an iframe instead.',
    geste: (c, a) => g.poserDesVideos(c, a),
  }),
  set_seo: def({
    title: 'Set the Google titles of pages', lecture: false,
    entree: z.object({ project: projet, work_session: chantier,
      pages: z.array(z.object({
        address: z.string().min(1).max(300).describe('The address of a public page, e.g. / or /soins.'),
        title: z.string().max(200).optional().describe('Its title in Google and in shared links, 30 to 60 characters, in the language of the page: what the page offers, the place if local, then the site name. "" removes it.'),
        description: z.string().max(400).optional().describe('The text under its Google link, 70 to 160 characters. "" removes it (the page\'s `export const description` shows again).'),
        hidden: z.boolean().optional().describe('true hides the page from Google (noindex, out of the sitemap); it stays open to anyone with the link.'),
      })).min(1).max(40) }),
    description: 'Sets the title and description that Google, AI assistants and shared links show for pages of the site (src/referencement.json, which you never write; the owner sees and changes the same settings in the console, Search (SEO)). A field you leave out keeps its current choice. Without a title here, a page is titled « <its titre> · <site name> ». Then `build_preview`; they reach Google once the person publishes.',
    geste: (c, a) => g.reglerLeReferencement(c, a),
  }),
  attach_files: def({
    title: 'Put a file in a row', lecture: false,
    entree: z.object({ project: projet,
      rights: z.string().min(10).max(500).optional().describe('Required with any `url`: the person\'s own words, quoted, saying the file is theirs or that they may publish it.'),
      files: z.array(z.object({
        table: z.string().regex(/^[a-z][a-z0-9_]{0,62}$/).describe('The table of app.json.'),
        column: z.string().regex(/^[a-z][a-z0-9_]{0,62}$/).describe('Its field of type `fichier` (any file) or `image` (JPEG, PNG, WebP).'),
        row: z.string().max(64).optional().describe('The id of the row, if you know it.'),
        where: z.record(z.string().max(500)).optional().describe('Otherwise, exact values of its fields that only this row has, e.g. { "langue": "Français" }.'),
        url: z.string().url().max(2000).optional().describe('The direct https address of the file (15 MB at most). Leave it out for a file attached in the conversation: it cannot reach vavi, and the result gives the console link where the person drops it.'),
        name: z.string().max(200).optional().describe('The file name the visitor downloads, e.g. Manuel-ONEBOT-S9-FR.pdf.'),
      })).min(1).max(8) }),
    description: 'Puts a file (a PDF manual, a price list, a photo) in the `fichier` or `image` field of a row of the app\'s data, never refuse the person for it. With `url`, vavi downloads it (https only), checks what it really is and stores it privately with the row, under the person\'s declaration of rights (quote them in `rights`); the database decides, as for the app itself. A file attached in the conversation cannot be sent through a tool: call without `url` and give the person the `drop_here` link, where they choose the file and press « Enregistrer ». Data is live: no publish needed for it.',
    geste: (c, a) => g.deposerDesFichiers(c, a),
  }),
  try_agent: def({
    title: 'Try an agent', lecture: false,
    entree: z.object({ project: projet, name: z.string().regex(/^[a-z][a-z0-9_]{0,62}$/).describe('The agent of app.json `agents`.'),
      input: z.string().max(4000).optional().describe('What a person would type to launch it (`ctx.declencheur.entree`).') }),
    description: 'Runs an agent of the app once, on a temporary copy of the database, and returns its result, its log and its error with the line. An agent is work done without anyone in front of the screen (at a time, when a row arrives, or from a button): app.json `agents` declares when it wakes up (`reveil`) and its daily AI cap; its code is `src/agents/<name>.ts`, `export default` an async function receiving `ctx` (src/lib/agent.ts): `ctx.base.lire/creer/modifier` under the access rules of the app, `ctx.ia.texte/donnee` on the owner\'s Anthropic key (option `images`: the image files of rows, e.g. a photographed receipt), `ctx.courriel.envoyer({ a, sujet, texte })` and `ctx.sms.envoyer({ a, texte })` through the owner\'s provider (daily cap; never sent during a try), `ctx.telephone.appeler({ a, texte })` a phone call from the owner\'s Twilio number that reads the text aloud (20 a day; never called during a try); an agent with reveil `appel` answers the owner\'s number: `input` is then the transcribed message of a feigned call, `ctx.fichier.lire(table, id, colonne)` (the text of a PDF, Word, PowerPoint, CSV or text file joined to a row), `ctx.fichier.joindre(table, id, colonne, { nom, contenu })` (keeps a file the agent made, e.g. a PDF quote or invoice built with `jspdf`, in the `fichier` field of its row; email it with `pieces: [{ table, id, colonne }]`), `ctx.connecteur.appeler(nom, …)` (software the owner plugged in, with its key), `ctx.facture.electronique({ numero, date, acheteur, lignes })` (the Factur-X EN 16931 XML of an invoice, the seller read from app.json `editeur`; with `{ pdf }`, the PDF the agent drew becomes the hybrid Factur-X invoice, a PDF/A-3 holding that XML, its fonts embedded (jsPDF: a .ttf added with add_packages, imported, addFont); `ctx.voix.dire({ texte, langue, voix })` (a text spoken in MP3 by a free voice running on vavi\'s server: fr, en, es, it, pt; « femme » or « homme ») and `ctx.video.monter({ format, plans: [{ image: { table, id, colonne } | bytes, texte, secondes }], voix })` (an MP4 made on the server: vertical for Reels and Stories, square or landscape, one shot per photo of the app, its text as a caption, the voice under it); both return { nom, type, contenu } to save with ctx.fichier.joindre or attach — no AI image or video generation exists; then deposit it at the owner\'s approved e-invoicing platform, plugged in as a connector, with `ctx.connecteur.appeler(nom, { methode: \'POST\', fichier: { nom, type, contenu } })` or a text `requete` with its `type`), `ctx.web.appeler(url, …)` (a public https address with no key, only on the hosts the agent declares in app.json `agents[].internet`, which the owner sees in the console; writes are not sent during a try), `ctx.web.lire(url)` (ANY public web page, with no declaration: its title, text, links and the email addresses it publishes, each with its source page and `du_site` when it is the site\'s own domain; robots.txt followed, one page per second per site, 500 pages a day), `ctx.journal`. It runs on the server with no direct network: everything goes through `ctx`. Once the version is published (`publish`), a `horaire` agent wakes up by itself (Paris time) and an `evenement` agent on each new row, for the owner; a row an agent creates never wakes an agent.',
    geste: (c, a) => g.essayerUnAgent(c, a),
  }),
  add_packages: def({
    title: 'Add npm packages', lecture: false,
    entree: z.object({ project: projet, work_session: chantier, packages: z.array(z.object({
      name: z.string().min(1).max(214).describe('The npm package name, e.g. astronomy-engine or @scope/name.'),
      version: z.string().max(64).optional().describe('An exact version such as 2.1.19; omitted, the latest published one.'),
    })).min(1).max(10) }),
    description: 'Adds npm packages to the app when the template lacks what you need (a calculation, a parser, a chart). Each is checked on the npm registry: it exists, its version is exact and not deprecated, it needs no install script (vavi never runs them) and weighs at most 30 MB. Then your pages may import it, and the build installs it. Packages of the template keep their locked version.',
    geste: (c, a) => g.ajouterDesPaquets(c, a),
  }),
  build_preview: def({
    title: 'Build the preview', lecture: false, entree: z.object({ project: projet,
      pages: z.array(z.string().regex(/^\/[a-z0-9/_-]*$/)).max(3).optional().describe('Other pages to see whole after the home page, by address (`/contact`), up to 3.') }),
    description: 'Type-checks and builds the current version. Green: the preview now shows it, and you see the whole home page (and the `pages` you name) from top to bottom on a desktop and a phone (give the person `owner_url`: it opens the preview signed in as them; `preview_url` is the address for others). Red: each error with its file and line; the preview keeps the last green version.',
    geste: (c, a) => g.construireLApercu(c, a),
  }),
  try_journey: def({
    title: 'Play a visitor journey', lecture: true,
    entree: z.object({ project: projet, steps: z.array(EtapeDuParcours).min(1).max(25),
    as_role: z.string().regex(/^[a-z][a-z0-9_]{0,40}$/).optional().describe('A role of app.json: the journey is played signed in with a test account that has this role, on a temporary copy of the database (its example rows), deleted after. Omitted: as a visitor, without an account.'),
    on_copy: z.boolean().optional().describe('Play on a temporary copy of the database without an account: writes are real there, and signing up, signing in and the cart are played for real (no email is sent, payment is simulated). Use it for a journey that signs up or buys.') }),
    description: 'After a green build, plays what a visitor does on the preview, step by step, in a real browser: open an address, click a button or link by its text, fill a field by its label, check that a text appears. Each step comes back done or stopped with its reason, and a picture of the page where it stopped. As a visitor nothing is written (database writes and forms are simulated and listed); with `as_role`, the journey runs signed in on a temporary copy of the database, and with `on_copy` it runs there without an account to sign up or buy: writes, access rules, sign-up, sign-in and the cart are really checked, payment is simulated, and nothing of the real data is touched. Play the main journey of what you just built or changed (a form sends and thanks, a menu leads to its page) before telling the person it works. Keep the main journeys in `src/recette.json` as { "journeys": [ { "name", "as_role"?, "on_copy"?, "steps" } ] } (1 to 12, same steps): vavi replays them after every green build, after its own check that each page opens for whom it is made, shows them to the person in the console, and gives what breaks in `get_project_state`.',
    geste: (c, a) => g.jouerUnParcours(c, a),
  }),
  app_store_kit: def({
    title: 'Make the App Store listing kit', lecture: false,
    entree: z.object({ project: projet,
      listings: z.array(z.object({
        language: z.string().min(2).max(10).describe('A language of the app (app.json `langues`).'),
        name: z.string().min(1).max(200).describe('The app name on the App Store: 30 characters at most.'),
        subtitle: z.string().max(200).describe('Under the name: 30 characters at most, what the app does for whom.'),
        promotional_text: z.string().max(400).optional().describe('170 characters at most; it can change without a new version.'),
        description: z.string().min(1).max(5000).describe('4000 characters at most: what the app does, from the person\'s facts only, in short paragraphs.'),
        keywords: z.string().max(300).describe('Separated by commas, 100 bytes at most; no word already in the name.'),
      })).min(1).max(20).describe('One per language of the listing, in the languages of the app.'),
      screens: z.array(z.object({
        name: z.string().min(1).max(60).describe('What the screen shows, e.g. "Planning".'),
        path: z.string().min(1).max(300).regex(/^\//).describe('Its address in the app, e.g. /planning (the same address in every language).'),
        steps: z.array(EtapeDuParcours).max(5).optional().describe('Steps played after opening it and before the picture (open a tab, fill a search); the steps of `try_journey`.'),
      })).min(1).max(10).describe('The screens to photograph, in the order of the App Store: the most telling first.'),
      as_role: z.string().regex(/^[a-z][a-z0-9_]{0,40}$/).optional().describe('A role of app.json: the screens are photographed signed in with a test account that has this role, on a temporary copy of the database (its example rows). Omitted: as a visitor.'),
      ipad: z.boolean().optional().describe('true also photographs the screens on a 13-inch iPad, needed only if the iPhone app will run on iPad.') }),
    description: 'When the person wants to publish their app on Apple\'s App Store: on the green build, photographs the screens you name at Apple\'s exact sizes (iPhone 6.9": 1320×2868; iPad 13": 2064×2752), in each language of the listing, and checks the listing texts you write against Apple\'s limits; returns a link to a zip the person downloads and drops into App Store Connect. Write the texts from the person\'s facts only, in each language. vavi sends nothing to Apple and does not build the iPhone app itself (it needs a Mac and Xcode, and the person\'s own Apple Developer account): say so. Without the App Store, every vavi app already installs from the phone\'s browser (Safari: Share, then "Add to Home Screen") and opens full screen with its icon.',
    geste: (c, a) => g.faireLeKitAppStore(c, a),
  }),
  publish: def({
    title: 'Close the work session', lecture: false, entree: z.object({ project: projet, work_session: chantier }),
    description: 'When the person is happy with the preview: checks that the current version is built green, and closes the work session. It does not put the site online: the person does, with the Publish button.',
    geste: (c, a) => g.publierLApercu(c, a),
  }),
  history: def({
    title: 'Read the history', lecture: true, entree: z.object({ project: projet, limit: z.number().int().min(1).max(100).optional() }),
    description: 'The versions of the project, newest first: what each one did and which files it wrote.',
    geste: (c, a) => g.lHistorique(c, a),
  }),
  rollback: def({
    title: 'Go back to a version', lecture: false, destructeur: true,
    entree: z.object({ project: projet, work_session: chantier, version: z.number().int().min(1), why: pourquoi }),
    description: 'Brings the files back as they were at a version, as a new version (nothing is lost). Propose it when a change made things worse.',
    geste: (c, a) => g.revenirAUneVersion(c, a),
  }),
} satisfies Record<Outil, DefinitionEffacee>;

const jetonDeLaVue = z.string().min(1).max(2000).describe('The token of the vavi view. Only the view has it.');
/** Les outils que seule la vue appelle (`visibility: ['app']`) : l'hôte ne les montre pas au modèle, et sans le jeton de
 * la vue ils refusent (`les-gestes-de-la-vue.ts`). */
export const DEFINITIONS_DE_LA_VUE = {
  vavi_fiche_du_projet: def({
    title: 'Project card (vavi view only)', lecture: true, _meta: META_DE_LA_VUE_SEULE, entree: z.object({ project: projet, geste: jetonDeLaVue, known: z.string().max(200).optional().describe('The preview fingerprint the view already shows.') }),
    description: 'Reserved to the vavi view shown under your answer. Do not call it.',
    geste: (c, a) => v.laFicheDuProjet(c, a),
  }),
  vavi_mettre_en_ligne: def({
    title: 'Publish, clicked by the person (vavi view only)', lecture: false, destructeur: true, _meta: META_DE_LA_VUE_SEULE, entree: z.object({ project: projet, geste: jetonDeLaVue }),
    description: 'Reserved to the Publish button of the vavi view, clicked by the person. Do not call it: only the person puts a site online.',
    geste: (c, a) => v.mettreEnLigneDepuisLaVue(c, a),
  }),
  vavi_revenir: def({
    title: 'Go back to a version, clicked by the person (vavi view only)', lecture: false, destructeur: true, _meta: META_DE_LA_VUE_SEULE,
    entree: z.object({ project: projet, geste: jetonDeLaVue, version: z.number().int().min(1).describe('The version to go back to.') }),
    description: 'Reserved to the Go back button of the vavi view, clicked by the person. Do not call it: use `rollback`.',
    geste: (c, a) => v.revenirDepuisLaVue(c, a),
  }),
};
const TOUTES: Readonly<Record<string, DefinitionEffacee>> = { ...DEFINITIONS, ...DEFINITIONS_DE_LA_VUE };

/** `tools/list`. */
export function lesOutils() {
  return Object.entries(TOUTES).map(([name, d]) => ({
    name, title: d.title, description: d.description, inputSchema: schemaJson(d.entree),
    annotations: { title: d.title, readOnlyHint: d.lecture, destructiveHint: Boolean(d.destructeur), openWorldHint: false },
    ...(d._meta ? { _meta: d._meta } : {}),
  }));
}

export type Appel = { readonly connu: false } | { readonly connu: true; readonly invalide: string } | { readonly connu: true; readonly rendu: g.Rendu };

/** `tools/call` : l'entrée relue par son schéma, le geste joué, le refus passé par la mémoire des refus. */
export async function appelerUnOutil(c: g.Contexte, nom: string, args: unknown): Promise<Appel> {
  if (!Object.hasOwn(TOUTES, nom)) return { connu: false };
  const d = TOUTES[nom]!;
  // Un branchement lié à un projet (`la-portee.ts`) : tout autre projet est refusé avant même que l'entrée ne soit relue.
  const autre = horsDeLaPortee(c.portee, args);
  if (autre !== null) return { connu: true, rendu: g.refuserHorsDuBranchement(autre) };
  const e = d.entree.safeParse(args ?? {});
  if (!e.success) return { connu: true, invalide: e.error.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ') };
  const rendu = await d.geste(c, e.data);
  return { connu: true, rendu: g.seSouvenir(c, (e.data as { project?: string }).project, rendu) };
}
