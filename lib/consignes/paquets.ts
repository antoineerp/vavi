/**
 * LES PAQUETS PERMIS — tirés du `package.json` du gabarit verrouillé, jamais recopiés à la main.
 *
 * Deux usages : la ressource `vavi://capacites` (ce que Claude a le droit d'importer) et le refus `paquet_inconnu`
 * d'`apply_changes`, rendu dans le tour au lieu d'un build rouge. Une seule source : le gabarit
 * (`squelette/gabarit/package.json`, une donnée), lue par le serveur et passée ici en texte.
 */
import { refuser, type Refus } from './refus';

export function lesPaquetsDuGabarit(packageJson: string): readonly string[] {
  const p = JSON.parse(packageJson) as { dependencies?: Record<string, string> };
  return Object.keys(p.dependencies ?? {}).sort();
}

/** Le paquet que désigne un import : `@scope/nom/sous` → `@scope/nom`, `nom/sous` → `nom` ; un chemin local → null. */
export function paquetDeLImport(spec: string): string | null {
  if (spec.startsWith('.') || spec.startsWith('/') || spec.startsWith('@/') || spec.startsWith('node:')) return null;
  const parts = spec.split('/');
  return spec.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]!;
}

const IMPORT = /(?:^|[^\w.])(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|^\s*import\s*['"]([^'"]+)['"]/gm;

/** Le premier import d'un paquet hors du gabarit, avec sa ligne ; null si tout est permis. */
export function paquetInconnu(fichier: string, texte: string, permis: readonly string[]): Refus | null {
  for (const m of texte.matchAll(IMPORT)) {
    const spec = m[1] ?? m[2] ?? m[3];
    const paquet = spec ? paquetDeLImport(spec) : null;
    if (!paquet || permis.includes(paquet)) continue;
    const ligne = texte.slice(0, m.index).split('\n').length + (m[0].startsWith('\n') ? 1 : 0);
    return refuser('paquet_inconnu', `The package "${paquet}" is neither in the vavi template nor added to this app.`, { fichier, ligne, geste: `Add it first with \`add_packages\` ({ name: "${paquet}" }), then send this change again.` });
  }
  return null;
}

/**
 * `pasEncore` : les fonctions qu'app.json sait déclarer mais que vavi ne sert pas encore (`squelette`), avec ce que Claude
 * en fait lui-même dans la page (`dansLaPage`), ou null quand elles demandent une clé secrète et attendent vavi.
 */
export function laRessourceDesCapacites(permis: readonly string[], pasEncore: readonly { nom: string; dansLaPage: string | null }[] = []): string {
  const seul = pasEncore.filter((f) => f.dansLaPage);
  const attend = pasEncore.filter((f) => !f.dansLaPage);
  return [
    '# What you can use in a vavi app',
    '',
    'Packages of the locked template (exact versions are fixed by vavi):',
    ...permis.map((p) => `- ${p}`),
    '',
    'Any other npm package: add it first with `add_packages` (checked on the npm registry: exact version, not deprecated, no install script, 30 MB at most), then import it. You know the npm ecosystem: pick a maintained, pure JavaScript package rather than writing a hard calculation yourself.',
    '',
    'Capabilities that vavi provides (declared in app.json `fonctions`) are typed in `src/lib/capacites.ts`: read it with `read_files` before calling one.',
    'Outside software (`fonctions.connecteur`): the person plugs it in the vavi console (project → Connectors: n8n, Algolia, Cloudinary, Cal.com, another Supabase project, Brevo `brevo` (contacts who agreed, campaign statistics), Dropcontact `dropcontact` (professional email from a name and company; personal data leaves to them, say it), or any API or MCP server with a key (`get_project_state` `how_to: "key_connector"`: a link that fills in everything but the key, which the person pastes there); or a connected account: Gmail `gmail`, Google Calendar `agenda`, Google Sheets `sheets`, Google Search Console `search_console` (read only), Google business profile `fiche_google` (reviews and updates; Google opens this API only on request, say it), whose access vavi renews by itself; Facebook pages `facebook`, Instagram `instagram`, LinkedIn `linkedin`, to post promotions and news, whose access lasts 60 days and is then reconnected by the owner (`console.how_to.meta_client`, `linkedin_client`); a post goes out only from an agent the person asked for, and a try never publishes). The page calls it by its name, `capacites.connecteur.appeler(\'<name>\', { chemin, methode, corps })`, never by an address; an agent calls it with `ctx.connecteur.appeler(\'<name>\', { chemin, methode, requete })` (the path is relative to the API base, e.g. Gmail `/messages?q=is:unread`; during `try_agent` only GET requests go out). An account (gmail, agenda, sheets) belongs to ONE person: the owner\'s serves only the owner; each user of the app connects their own from a page, `capacites.connecteur.relier(\'gmail\')` (back with `?vavi_relie=ok|annule|refuse|echec`), `relies()`, `retirer(nom)`, and a page call then uses theirs (409 `compte à relier` until they do). An agent of the owner (schedule, event) goes through each with `ctx.connecteur.comptes(\'gmail\')` and `appeler(nom, { …, pour: compte })`. The owner first pastes the app\'s Google client in Connectors (`console.how_to.google_client`); to open it beyond 100 test users, the owner gets it verified by Google in their own Google Cloud, guided step by step (`console.how_to.google_verification`), and you write the app\'s Google data page and prepare the scope justifications and the demo video script. The plugged-in names are in `get_project_state` (`connectors`). An MCP server (a 3D render service, an accounting software that offers one) is plugged in the same way (Connectors → another software: the server\'s MCP address and its key); an agent lists its tools with `ctx.connecteur.outils(\'<name>\')` and calls one with `ctx.connecteur.outil(\'<name>\', \'<tool>\', args)` (during `try_agent`, only a tool the server marks read-only is called). If none is plugged in yet, build anyway and tell the person where to plug it in (for an account: Connectors → Connect Gmail).',
    'An agent has no direct network: a public web service WITHOUT a key (open data, weather, a public page or feed) it calls with `ctx.web.appeler(\'https://…\', { methode, entetes, requete })`, only on the hosts it declares in its app.json `internet` (e.g. `["api.open-meteo.com"]`; the owner sees them in the console); a service with a key is a connector, never an address. To READ any public page (a company\'s site found in a register, its Contact page) it needs no declaration: `ctx.web.lire(url)` gives its text, links and the email addresses it publishes, each with its source.',
    'An agent phones someone with `ctx.telephone.appeler({ a: \'+33…\', texte })`: the owner\'s Twilio number calls and reads the text aloud (the same TWILIO keys as SMS, 20 calls a day). To ANSWER calls (a voicemail, a booking by phone), declare an agent with reveil { type: \'appel\', accueil } : vavi picks up on the owner\'s number, transcribes the message and wakes the agent with ctx.declencheur.numero and .transcription.',
    'The person\'s OWN automation tool (n8n, Make, Zapier; vavi hosts none) connects both ways: it WAKES the app through an agent with reveil { type: \'webhook\' } (it POSTs to the agent\'s address with the app\'s incoming key, both in the console screen Agents; the body is ctx.declencheur.donnees), and the app CALLS it through the connector `n8n`. The steps for the person: `get_project_state` `how_to: "n8n"`.',
    ...(seul.length ? ['', 'Not served by vavi as capabilities, so build them yourself in the app\'s code when the person asks:', ...seul.map((f) => `- ${f.nom}: ${f.dansLaPage}`)] : []),
    ...(attend.length ? ['', `Waiting for vavi, because they need a secret key that never goes into the page: ${attend.map((f) => f.nom).join(', ')}. Build everything around them, leave a clearly marked place, and tell the person this part arrives with vavi.`] : []),
    '',
    'Tables and columns are typed from app.json in `src/donnees/types.ts`: a column that is not declared does not compile.',
  ].join('\n');
}
