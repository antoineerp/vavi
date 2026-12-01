/**
 * L'APPEL ENTRANT D'UN AUTRE LOGICIEL (Antoine, 01/12 : « intégrer intelligemment n8n », point 3 : le n8n, Make ou
 * Zapier QUE LE PROPRIÉTAIRE A DÉJÀ se branche à son app, dans les deux sens). vavi n'héberge aucun n8n.
 *
 *  · Le logiciel RÉVEILLE l'app : un agent au réveil `webhook` a son adresse, `POST /api/agents/<projet>/webhook/<agent>`,
 *    gardée par LA clé des appels entrants de l'app (créée par vavi dans l'écran « Agents », scellée comme un secret,
 *    jamais dans la conversation). Le corps reçu (JSON, ou texte) devient `ctx.declencheur.donnees` et l'agent tourne
 *    pour le propriétaire, sur la version publiée, comme ses autres réveils : il crée la ligne, envoie, appelle l'IA.
 *  · L'app APPELLE le logiciel : rien de neuf, le connecteur à clé « n8n » (`l-acces.ts`), par son nom.
 *
 * Ce qu'il remplace : rien ; une app ne recevait d'appel que de Stripe, de Twilio et de pg_cron.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/** Le secret du projet qui tient la clé (`vavi_secrets`, scellé) ; l'écran Secrets ne le montre pas. */
export const SECRET_DES_APPELS_ENTRANTS = 'WEBHOOK_CLE';
export const PREFIXE_DE_LA_CLE = 'vavi_wh_';
/** Le corps reçu, au plus : au-delà, 413 (un fichier passe par un lien, pas par le corps). */
export const OCTETS_D_UN_APPEL = 64 * 1024;
/** Appels reçus par agent et par jour : au-delà, 429 (une boucle de n8n ne vide pas la clé IA du propriétaire). */
export const APPELS_ENTRANTS_PAR_JOUR = 2000;

/** Une clé neuve : 32 octets au hasard, lisible d'un coup d'œil comme une clé de vavi. */
export const uneCleNeuve = (): string => `${PREFIXE_DE_LA_CLE}${randomBytes(32).toString('base64url')}`;

/** L'adresse que le propriétaire colle dans son logiciel. PURE. */
export const lAdresseDuWebhook = (plateforme: string, projet: string, agent: string): string =>
  `${plateforme.replace(/\/+$/, '')}/api/agents/${projet}/webhook/${agent}`;

/** PURE — la clé que porte la requête : `Authorization: Bearer <clé>` ou `X-Vavi-Cle: <clé>` ; sinon `null`. */
export function laCleRecue(entetes: Headers): string | null {
  const a = entetes.get('authorization')?.trim() ?? '';
  const porteur = /^bearer\s+(\S+)$/i.exec(a)?.[1];
  const x = entetes.get('x-vavi-cle')?.trim();
  return porteur || x || null;
}

/** PURE — la clé reçue est la bonne, comparée en temps constant ; une clé absente ou vide n'ouvre rien. */
export function laCleEstBonne(attendue: string | null, recue: string | null): boolean {
  if (!attendue || !recue) return false;
  const a = createHash('sha256').update(attendue).digest();
  const b = createHash('sha256').update(recue).digest();
  return timingSafeEqual(a, b);
}

export type Recu = { readonly lu: true; readonly donnees: unknown } | { readonly lu: false; readonly statut: 400 | 413; readonly pourquoi: string };

/**
 * PURE — le corps reçu : un JSON (objet, liste, valeur) tel quel ; un formulaire (`application/x-www-form-urlencoded`)
 * en objet ; tout autre texte en `{ texte }` ; vide : `{}`. Trop gros : 413 ; un JSON annoncé mais illisible : 400.
 */
export function lireLAppel(texte: string, type: string | null): Recu {
  if (Buffer.byteLength(texte, 'utf8') > OCTETS_D_UN_APPEL) return { lu: false, statut: 413, pourquoi: `the body is over ${OCTETS_D_UN_APPEL / 1024} KB: send a link to a file, not the file` };
  const t = (type ?? '').toLowerCase();
  if (!texte.trim()) return { lu: true, donnees: {} };
  if (t.includes('json') || (!t && /^\s*[[{]/.test(texte))) {
    try { return { lu: true, donnees: JSON.parse(texte) as unknown }; } catch { return { lu: false, statut: 400, pourquoi: 'the body is not valid JSON' }; }
  }
  if (t.includes('x-www-form-urlencoded')) return { lu: true, donnees: Object.fromEntries(new URLSearchParams(texte)) };
  return { lu: true, donnees: { texte } };
}

/**
 * PURE — ce que reçoit l'agent pendant `try_agent` : l'entrée de l'essai, lue comme le corps d'un appel (un JSON écrit
 * par Claude, ou un texte).
 */
export function leDeclencheurDEssai(entree: string, maintenant: Date): Record<string, unknown> {
  const r = lireLAppel(entree.slice(0, OCTETS_D_UN_APPEL), null);
  return { type: 'webhook', essai: true, donnees: r.lu ? r.donnees : { texte: entree }, recu_le: maintenant.toISOString() };
}

/** Le pas à pas rendu à Claude (`get_project_state`, `how_to: "n8n"`) : brancher le logiciel du propriétaire. */
export const LE_PAS_A_PAS_DE_N8N: readonly string[] = [
  'vavi does not host n8n, Make or Zapier: the owner uses THEIR OWN (n8n cloud or self-hosted, Make, Zapier, Pipedream…). The two directions are independent; build the one asked.',
  'THE TOOL WAKES THE APP (a new lead in their CRM creates a row, a form elsewhere sends a request): declare an agent with `reveil: { "type": "webhook" }` in app.json, and write `src/agents/<name>.ts`, which reads the body in `ctx.declencheur.donnees` (a JSON as sent; a plain text arrives as `{ texte }`), checks it like any outside input, and acts: `ctx.base.creer(…)`, an email, an AI call. Try it with `try_agent` and an `input` that is the JSON the tool will send. Then `publish`: only the published version receives calls.',
  'Tell the person, in the console screen Agents (`console.screens`), under that agent: copy the address, press « Créer la clé » (vavi makes it; it never goes through the conversation), then in n8n add an « HTTP Request » node: method POST, that address, Authentication « Generic → Header Auth » with name `Authorization` and value `Bearer <the key>`, body JSON. In Make: module HTTP « Make a request », same header; in Zapier: « Webhooks by Zapier → POST », same header.',
  'vavi answers at once `202 { "received": true, "run": <id> }`: the agent runs right after (a few seconds), so the tool must not wait for its result. If the tool needs an answer back, the agent calls the tool (next point). Calls are capped at 2,000 a day per agent and 100 waiting at once (429); a paused agent answers 409 and keeps nothing; a wrong key 401; the body is 64 KB at most.',
  'THE APP CALLS THE TOOL (a new order starts their n8n workflow): in n8n, a « Webhook » node, Authentication « Header Auth » (a name such as `X-N8N-Token` and a long value they choose); the person plugs it in Connectors → n8n (the address of their webhooks, e.g. `https://team.app.n8n.cloud/webhook`, the header name and value). Then a page calls `capacites.connecteur.appeler(\'n8n\', { chemin: \'/<path of the webhook>\', methode: \'POST\', corps })` and an agent `ctx.connecteur.appeler(\'n8n\', { chemin, methode: \'POST\', requete })` (during `try_agent`, only GET requests go out: say the real call happens once published).',
  'Never ask for the key or the n8n token in the conversation; never write an n8n address in the code. Tell the person before personal data leaves to their tool.',
];
