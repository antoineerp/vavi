/**
 * L'ENTRÉE D'UN AGENT — le petit programme que la plateforme lance dans le bac à sable à côté du code de l'agent : il
 * construit le contexte (`src/lib/agent.ts` du gabarit), dont chaque geste devient une ligne JSON sur la sortie, et la
 * réponse revient sur l'entrée. `console.*` de l'agent va au journal : la sortie ne porte que le protocole.
 */
export const MARQUE = 'vavi-agent';

export const ENTREE_DE_L_AGENT = String.raw`'use strict';
const MARQUE = ${JSON.stringify(MARQUE)};
const ecrire = (o) => process.stdout.write(JSON.stringify(Object.assign({ [MARQUE]: 1 }, o)) + '\n');
let suivant = 1;
const attendus = new Map();
const demander = (op, args) => new Promise((ok, non) => {
  const id = suivant++;
  attendus.set(id, { ok, non });
  ecrire({ id, op, args });
});
const enBase64 = (x) => typeof x === 'string' ? x : x instanceof ArrayBuffer ? Buffer.from(x).toString('base64') : ArrayBuffer.isView(x) ? Buffer.from(x.buffer, x.byteOffset, x.byteLength).toString('base64') : '';
const unFichier = (f) => f && typeof f === 'object' && !('table' in f) ? { nom: f.nom, type: f.type, champ: f.champ, contenu: enBase64(f.contenu) } : f;
const unMedia = (x) => typeof x === 'string' || x instanceof ArrayBuffer || ArrayBuffer.isView(x) ? { contenu: enBase64(x) } : unFichier(x);
const unFichierRendu = (r) => r && typeof r.contenu === 'string' ? Object.assign({}, r, { contenu: new Uint8Array(Buffer.from(r.contenu, 'base64')) }) : r;
const enTexte = (x) => { try { return typeof x === 'string' ? x : JSON.stringify(x); } catch { return String(x); } };
const journal = (texte) => { demander('journal', { texte: String(texte) }).catch(() => {}); };
for (const n of ['log', 'info', 'warn', 'error', 'debug']) console[n] = (...xs) => journal(xs.map(enTexte).join(' '));
let tampon = '';
let debut = null;
const finir = (o) => { ecrire(o); setTimeout(() => process.exit(0), 20); };
process.stdin.setEncoding('utf8');
process.stdin.on('data', (morceau) => {
  tampon += morceau;
  if (!morceau.includes('\n')) return;
  let i;
  while ((i = tampon.indexOf('\n')) >= 0) {
    const ligne = tampon.slice(0, i); tampon = tampon.slice(i + 1);
    let m; try { m = JSON.parse(ligne); } catch { continue; }
    if (m.debut && !debut) { debut = m.debut; lancer(); continue; }
    const a = attendus.get(m.id); if (!a) continue;
    attendus.delete(m.id);
    if (m.ok) a.ok(m.valeur); else a.non(new Error(m.pourquoi));
  }
});
async function lancer() {
  let agent;
  try {
    const mod = require(process.argv[2]);
    agent = typeof mod === 'function' ? mod : mod && typeof mod.default === 'function' ? mod.default : null;
  } catch (e) { return finir({ erreur: 'the agent file could not be loaded: ' + (e && e.message), pile: String(e && e.stack || '') }); }
  if (!agent) return finir({ erreur: 'src/agents file has no default export function: export default an async function (ctx) => …' });
  const ctx = Object.freeze({
    declencheur: debut.declencheur,
    maintenant: debut.maintenant,
    ia: Object.freeze({
      texte: (prompt, o) => demander('ia', { prompt, system: o && o.system, maxTokens: o && o.maxTokens, images: o && o.images }).then((v) => String(v)),
      donnee: (prompt, schema, o) => demander('ia', { prompt, schema, system: o && o.system, maxTokens: o && o.maxTokens, images: o && o.images }),
    }),
    base: Object.freeze({
      lire: (table, o) => demander('lire', { table, egal: o && o.egal, limite: o && o.limite }),
      creer: (table, valeurs) => demander('creer', { table, valeurs }),
      modifier: (table, id, valeurs) => demander('modifier', { table, id, valeurs }).then(() => undefined),
    }),
    connecteur: Object.freeze({
      appeler: (nom, o) => demander('connecteur', { nom, chemin: o && o.chemin, methode: o && o.methode, requete: o && o.requete, pour: o && o.pour, type: o && o.type, fichier: o && o.fichier ? unFichier(o.fichier) : null }),
      comptes: (nom) => demander('comptes', { nom }),
      outils: (nom, o) => demander('mcp', { nom, pour: o && o.pour }),
      outil: (nom, outil, args, o) => demander('mcp', { nom, outil, arguments: args, pour: o && o.pour }),
    }),
    courriel: Object.freeze({
      envoyer: (e) => demander('courriel', { a: e && e.a, sujet: e && e.sujet, texte: e && e.texte, service: e && e.service, pieces: e && Array.isArray(e.pieces) ? e.pieces.map(unFichier) : e && e.pieces }),
      preparer: (e) => demander('preparer_courriel', { a: e && e.a, sujet: e && e.sujet, texte: e && e.texte, apres: e && e.apres }),
    }),
    sms: Object.freeze({
      envoyer: (e) => demander('sms', { a: e && e.a, texte: e && e.texte, service: e && e.service }),
      preparer: (e) => demander('preparer_sms', { a: e && e.a, texte: e && e.texte, apres: e && e.apres }),
    }),
    telephone: Object.freeze({ appeler: (e) => demander('appel', { a: e && e.a, texte: e && e.texte, langue: e && e.langue, service: e && e.service }) }),
    fichier: Object.freeze({
      lire: (table, id, colonne) => demander('fichier', { table, id, colonne }),
      joindre: (table, id, colonne, f) => demander('joindre', { table, id, colonne, fichier: unFichier(f) }),
    }),
    facture: Object.freeze({ electronique: (f, o) => demander('facture', { facture: f, pdf: o && o.pdf ? unFichier({ nom: 'facture.pdf', contenu: o.pdf }) : null }).then((r) => r && typeof r.pdf === 'string' ? { ...r, pdf: new Uint8Array(Buffer.from(r.pdf, 'base64')) } : r) }),
    voix: Object.freeze({ dire: (o) => demander('voix', { texte: o && o.texte, langue: o && o.langue, voix: o && o.voix, vitesse: o && o.vitesse }).then(unFichierRendu) }),
    video: Object.freeze({ monter: (o) => demander('video', { format: o && o.format, nom: o && o.nom,
      plans: o && Array.isArray(o.plans) ? o.plans.map((p) => p && typeof p === 'object' ? { image: unMedia(p.image), texte: p.texte, secondes: p.secondes } : p) : o && o.plans,
      voix: o && o.voix && typeof o.voix === 'object' && typeof o.voix.texte === 'string' ? { texte: o.voix.texte, langue: o.voix.langue, voix: o.voix.voix, vitesse: o.voix.vitesse } : o && o.voix ? unMedia(o.voix) : null }).then(unFichierRendu) }),
    web: Object.freeze({ appeler: (url, o) => demander('web', { url, methode: o && o.methode, entetes: o && o.entetes, requete: o && o.requete }), lire: (url) => demander('page', { url }) }),
    journal,
  });
  try {
    const r = await agent(ctx);
    finir({ fin: true, resultat: r === undefined || r === null ? null : String(r) });
  } catch (e) {
    finir({ erreur: String(e && e.message || e), pile: String(e && e.stack || '') });
  }
}
`;
