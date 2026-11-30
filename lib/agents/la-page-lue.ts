/**
 * UNE PAGE WEB LUE PAR UN AGENT (Antoine, 30/11 : « vavi ne doit pas déconseiller la collecte des adresses publiées sur
 * internet » ; un agent lit le site d'une entreprise trouvée au registre pour en tirer son adresse de contact). Toute page
 * PUBLIQUE se lit, sans liste déclarée d'avance, en GET seul ; ce qui la rend lisible à l'agent est calculé ici : son
 * titre, son texte, ses liens, et chaque adresse électronique qu'elle publie AVEC SA SOURCE (la page) et le fait qu'elle
 * soit du domaine du site (une adresse d'entreprise). La politesse est une règle, pas un refus : robots.txt est lu et
 * suivi, une page par seconde au plus sur un même site, un plafond de pages par jour. PUR.
 *
 * Ce qu'il remplace : la seule voie qu'avait un agent, `ctx.web.appeler`, bornée aux 20 hôtes déclarés dans app.json
 * (`agents[].internet`), qui reste celle des écritures et des services publics nommés d'avance.
 */

/** Ce qu'un agent lit d'une page. */
export interface PageLue {
  readonly url: string; readonly statut: number; readonly titre: string | null;
  /** Le texte visible, sans balises ni scripts, borné. */
  readonly texte: string;
  /** Les liens de la page (adresse absolue, texte), d'abord ceux du même site (une page Contact, Mentions légales). */
  readonly liens: readonly { readonly url: string; readonly texte: string }[];
  /** Chaque adresse électronique publiée sur la page, sa source et si elle est du domaine du site. */
  readonly courriels: readonly { readonly adresse: string; readonly source: string; readonly du_site: boolean }[];
}

export const TEXTE_D_UNE_PAGE = 20_000;
export const LIENS_D_UNE_PAGE = 100;
export const PAGES_PAR_JOUR = 500;
/** Entre deux pages d'un même site, au moins ce délai : un débit raisonnable pour un petit serveur. */
export const PAUSE_PAR_SITE_MS = 1_000;
export const AGENT_DU_ROBOT = 'vavi-agent';

const ENTITES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç', ecirc: 'ê', ocirc: 'ô' };
/** PURE — les entités HTML courantes, numériques comprises (`&#64;` est souvent un @ caché). */
export function sansEntites(t: string): string {
  return t.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m; }
    return ENTITES[e.toLowerCase()] ?? m;
  });
}

/** PURE — l'adresse cachée par la protection de Cloudflare (`data-cfemail`, un XOR par le premier octet). */
export function lAdresseCloudflare(hex: string): string | null {
  if (!/^([0-9a-f]{2}){2,}$/i.test(hex)) return null;
  const cle = parseInt(hex.slice(0, 2), 16);
  let s = '';
  for (let i = 2; i < hex.length; i += 2) s += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ cle);
  return s;
}

const COURRIEL = /[a-z0-9][a-z0-9._%+-]{0,63}@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}/gi;
/** Une « adresse » qui est un nom de fichier (`logo@2x.png`) n'en est pas une. */
const FICHIER = /\.(png|jpe?g|gif|webp|svg|avif|css|js)$/i;

/** PURE — le domaine enregistré d'un hôte, à deux étiquettes (trois pour co.uk, com.fr…), sans `www.`. */
export function leDomaine(hote: string): string {
  const e = hote.toLowerCase().replace(/^www\./, '').split('.');
  const n = e.length >= 3 && /^(co|com|net|org|gouv|asso)$/.test(e[e.length - 2]!) ? 3 : 2;
  return e.slice(-n).join('.');
}

/** PURE — ce que l'agent lit d'une page HTML (ou d'un texte), à l'adresse où elle a été servie. */
export function laPageLue(corps: string, url: string, statut: number): PageLue {
  const base = new URL(url);
  const domaine = leDomaine(base.hostname);
  const html = corps.replace(/<!--[\s\S]*?-->/g, ' ');
  const titre = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  const visible = html.replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' ');
  const texte = sansEntites(visible.replace(/<br\s*\/?>|<\/(p|div|li|h[1-6]|tr|section|article|footer|header)>/gi, '\n').replace(/<[^>]+>/g, ' '))
    .replace(/[ \t\f\v\r]+/g, ' ').replace(/\s*\n\s*/g, '\n').replace(/\n{2,}/g, '\n').trim();

  const vus = new Map<string, { url: string; texte: string }>();
  for (const m of html.matchAll(/<a\b[^>]*?href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = sansEntites((m[1] ?? m[2] ?? m[3] ?? '').trim());
    let u: URL;
    try { u = new URL(href, base); } catch { continue; }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') continue;
    u.hash = '';
    const cle = u.toString();
    if (!vus.has(cle)) vus.set(cle, { url: cle, texte: sansEntites(m[4]!.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, 120) });
  }
  const duSite = (u: string) => leDomaine(new URL(u).hostname) === domaine;
  const liens = [...vus.values()].sort((a, b) => Number(duSite(b.url)) - Number(duSite(a.url))).slice(0, LIENS_D_UNE_PAGE);

  // Les adresses : un lien mailto, le texte (« contact [at] … » n'est pas lu : seule une adresse écrite en clair compte),
  // l'adresse que Cloudflare cache.
  const brutes: string[] = [];
  for (const m of html.matchAll(/href\s*=\s*["']?mailto:([^"'?\s>]+)/gi)) { try { brutes.push(decodeURIComponent(sansEntites(m[1]!))); } catch { brutes.push(sansEntites(m[1]!)); } }
  for (const m of html.matchAll(/data-cfemail\s*=\s*["']([0-9a-f]+)["']/gi)) { const a = lAdresseCloudflare(m[1]!); if (a) brutes.push(a); }
  brutes.push(...(sansEntites(visible.replace(/<[^>]+>/g, ' ')).match(COURRIEL) ?? []));
  const courriels = [...new Set(brutes.map((a) => a.trim().toLowerCase()).filter((a) => /^[^@\s]+@[^@\s]+\.[a-z]{2,24}$/.test(a) && !FICHIER.test(a)))]
    .map((adresse) => ({ adresse, source: url, du_site: leDomaine(adresse.split('@')[1]!) === domaine }));

  return { url, statut, titre: titre ? sansEntites(titre).replace(/\s+/g, ' ').trim().slice(0, 300) : null, texte: texte.slice(0, TEXTE_D_UNE_PAGE), liens, courriels };
}

/**
 * PURE — robots.txt (RFC 9309) : le groupe qui nomme `vavi-agent`, sinon celui de `*` ; la règle la plus longue gagne,
 * `Allow` à longueur égale ; `*` et `$` compris. Rend : ce chemin peut-il être lu ? Un robots.txt absent ou illisible
 * n'interdit rien.
 */
export function lesReglesDuRobot(texte: string | null, agent = AGENT_DU_ROBOT): (chemin: string) => boolean {
  if (!texte) return () => true;
  type Regle = { readonly permis: boolean; readonly motif: string };
  const groupes: { agents: string[]; regles: Regle[] }[] = [];
  let courant: { agents: string[]; regles: Regle[] } | null = null;
  for (const ligne of texte.split(/\r?\n/)) {
    const m = /^\s*([a-z-]+)\s*:\s*([^#]*)/i.exec(ligne);
    if (!m) continue;
    const champ = m[1]!.toLowerCase(), valeur = m[2]!.trim();
    if (champ === 'user-agent') {
      if (!courant || courant.regles.length) { courant = { agents: [], regles: [] }; groupes.push(courant); }
      courant.agents.push(valeur.toLowerCase());
    } else if ((champ === 'allow' || champ === 'disallow') && courant) {
      courant.regles.push({ permis: champ === 'allow', motif: valeur });
    }
  }
  const a = agent.toLowerCase();
  const groupe = groupes.find((g) => g.agents.some((x) => x !== '*' && a.startsWith(x))) ?? groupes.find((g) => g.agents.includes('*'));
  const regles = (groupe?.regles ?? []).filter((r) => r.motif !== '');
  const enRegExp = (motif: string) => new RegExp(`^${motif.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\?\$$/, '$')}`);
  return (chemin) => {
    let gagnante: Regle | null = null;
    for (const r of regles) {
      if (!enRegExp(r.motif).test(chemin)) continue;
      if (!gagnante || r.motif.length > gagnante.motif.length || (r.motif.length === gagnante.motif.length && r.permis)) gagnante = r;
    }
    return gagnante ? gagnante.permis : true;
  };
}
