/**
 * LES BRIQUES D'UN AGENT, branchées sur le réel : la base de l'app COMME un compte (`voie_neuve_pour` : la RLS de l'app
 * décide, exactement comme pour le navigateur de ce compte), et l'IA sur la clé Anthropic du PROPRIÉTAIRE, dans le
 * plafond quotidien que l'agent déclare (`ia_par_jour`, compté en base), et les connecteurs de l'app par la même porte que
 * ses pages (`appelerUnConnecteur` : clé ou compte relié renouvelé, hôte déclaré seul) ; le courriel et le SMS par le
 * fournisseur du propriétaire, à sa clé, dans un plafond par jour ; le fichier joint à une ligne, ouvert sous la RLS du
 * compte (`ouvrirUnePiece`), lu en texte (`lireUnFichier`) ou montré à l'IA s'il est une image (28/11) ; les adresses
 * publiques que l'agent déclare, par la porte de sortie (29/11). Aucune autre porte.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { FonctionDuRelais } from '@/lib/relais/agir-pour-un-compte';
import { appelerLeModele, laRequete, lireLaReponse, NOM_DE_L_OUTIL, SECRET_DE_L_IA, type Appel } from '@/lib/capacites/l-ia';
import { appelerUnConnecteur, type DependancesDeLAppel } from '@/lib/connecteurs/les-connecteurs';
import { parlerAUnServeurMcp } from '@/lib/connecteurs/le-client-mcp';
import { leFournisseur, EXPEDITEUR, PIECES_D_UN_COURRIEL, type Appel as AppelDuCourriel, type FichierJoint } from '@/lib/capacites/le-courriel';
import { envoyerLeSms, lOperateur, passerLAppel, SECRETS_DU_SMS } from '@/lib/capacites/le-sms';
import { joindreUnePiece, OCTETS_D_UNE_PIECE, ouvrirUnePiece, type CibleDUnePiece, type DependancesDesPieces } from '@/lib/capacites/les-pieces-jointes';
import { lireUnFichier } from '@/lib/capacites/la-lecture-de-fichiers';
import { fetchSortant, type OptionsSortie, type ReponseSortante, type SortieRefusee } from '@/lib/connecteurs/la-sortie';
import { HoteAutorise } from '@/lib/backend/app/les-agents';
import type { Manifeste } from '@/lib/backend/app/manifeste';
import { leXmlDUneFacture } from '@/lib/vente/la-facture-d-une-app';
import { lePdfFacturX } from '@/lib/vente/le-pdf-factur-x';
import { direUnTexte } from '@/lib/capacites/la-voix';
import { monterUneVideo } from '@/lib/capacites/le-montage';
import { envoyerUnCourriel, leNumeroPeutRecevoir, lOppositionSurSupabase, type LOpposition } from '@/lib/demarchage/l-envoi-garde';
import { laCleDesLiens, laLangueDe, laPlateforme } from '@/lib/demarchage/la-desinscription';
import { ranger } from '@/lib/demarchage/la-file-a-valider';
import type { Briques, Issue } from './le-protocole';
import { AGENT_DU_ROBOT, laPageLue, lesReglesDuRobot, PAUSE_PAR_SITE_MS } from './la-page-lue';

/** Les images que le modèle lit (`lib/capacites/l-ia.ts`). */
const IMAGE = /^image\/(png|jpeg|gif|webp)$/;
const natureDeLImage = (type: string | null, octets: Uint8Array): string | null => {
  if (type && IMAGE.test(type)) return type;
  const o = octets;
  if (o[0] === 0x89 && o[1] === 0x50 && o[2] === 0x4e && o[3] === 0x47) return 'image/png';
  if (o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff) return 'image/jpeg';
  if (o[0] === 0x47 && o[1] === 0x49 && o[2] === 0x46) return 'image/gif';
  if (o[0] === 0x52 && o[1] === 0x49 && o[2] === 0x46 && o[3] === 0x46 && o[8] === 0x57 && o[9] === 0x45) return 'image/webp';
  return null;
};
/** Une image au-delà de cette taille, le modèle la refuse : l'agent la reçoit dite, pas envoyée. */
const OCTETS_D_UNE_IMAGE = 5 * 1024 * 1024;
const cibleDite = (c: CibleDUnePiece): string => `${c.table} ${c.id} ${c.colonne}`;

const refus = (pourquoi: string): Issue<never> => ({ lu: false, pourquoi });

/** Ce qu'un agent fait chaque jour, compté par canal : envois chez le fournisseur du propriétaire, voix et vidéos sur le serveur. */
export type CanalCompte = 'courriel' | 'sms' | 'appel' | 'voix' | 'video' | 'page';
const NOMS_DES_CANAUX: Readonly<Record<CanalCompte, string>> = { courriel: 'emails', sms: 'SMS', appel: 'calls', voix: 'voices', video: 'videos', page: 'web pages read' };

/** PURE — les hôtes d'un agent, lus du build vert ; une entrée illisible n'ouvre rien. */
export function lesHotesDeLAgent(texte: string | null, nom: string): string[] {
  try {
    const t = JSON.parse(texte ?? '{}') as Record<string, unknown>;
    const brut = Array.isArray(t[nom]) ? t[nom] as unknown[] : [];
    return brut.flatMap((h) => { const r = HoteAutorise.safeParse(h); return r.success ? [r.data] : []; });
  } catch { return []; }
}

/** Ce que la base répond, dit sans le jargon : l'agent le lit comme une erreur. PUR. */
export function enMotsDeLaBase(geste: string, table: string, pourquoi: string): string {
  if (/row-level security|42501|permission denied/i.test(pourquoi)) return `${geste} ${table}: the rules of the app do not allow this account to do it`;
  if (/does not exist|42P01|introuvable/i.test(pourquoi)) return `${geste} ${table}: app.json declares no such table`;
  if (/not-null|23502/i.test(pourquoi)) return `${geste} ${table}: a required field is missing (${pourquoi.replace(/\s*\(SQLSTATE.*$/, '').slice(0, 160)})`;
  return `${geste} ${table}: ${pourquoi.replace(/\s*\(SQLSTATE.*$/, '').slice(0, 200)}`;
}

export function lesBriquesReelles(o: {
  readonly base: SupabaseClient; readonly schema: string; readonly compte: string;
  /** La clé du propriétaire, ouverte ; `null` : il ne l'a pas posée. */
  readonly cleIA: string | null; readonly modele: string;
  /** Compte un appel à l'IA ; `false` : le plafond du jour est atteint ; un texte : un autre plafond, dit tel quel (le mois). */
  readonly plafondIA: () => Promise<Issue<boolean | string>>;
  /** Reçoit les jetons de chaque réponse de l'IA (`usage` d'Anthropic) : la course les garde (`la-conso.ts`). */
  readonly jetons?: (usage: unknown) => void;
  readonly appel?: Appel;
  /** Les connecteurs du projet, pour un compte (`lesConnecteursDuProjet`, `qui`). */
  readonly connecteurs: (qui: { readonly compte: string; readonly proprietaire: boolean }) => DependancesDeLAppel;
  /** Le propriétaire du projet ; `null` : illisible (alors l'agent n'agit pour personne d'autre que son compte). */
  readonly proprietaire: string | null;
  /** Les comptes de l'app qui ont relié ce connecteur. */
  readonly comptesQuiOntRelie: (nom: string) => Promise<Issue<readonly string[]>>;
  /** Un secret du projet, ouvert ; `null` : le propriétaire ne l'a pas posé. */
  readonly secret: (nom: string) => Promise<Issue<string | null>>;
  /** Compte un envoi de ce canal ; `false` : le plafond du jour est atteint. */
  readonly plafondDEnvoi: (canal: CanalCompte) => Promise<Issue<boolean>>;
  /** Le dossier des voix du serveur (`VAVI_VOIX`) ; absent : une voix se refuse, dite. */
  readonly voix?: string;
  /** Les pièces jointes de l'app, le schéma étant celui où l'agent agit (une copie pendant un essai). */
  readonly pieces: DependancesDesPieces;
  readonly projet: string;
  readonly envoi?: AppelDuCourriel;
  /** Les hôtes que cet agent déclare (`agents[].internet` du build vert) ; absent ou vide : il ne sort pas. */
  readonly internet?: readonly string[];
  /** L'app.json de l'app (le vendeur d'une facture) ; absent : une facture électronique ne se fait pas. */
  readonly manifeste?: () => Promise<Issue<Pick<Manifeste, 'nom' | 'editeur' | 'vente'> & { readonly langues?: Manifeste['langues'] }>>;
  /** Le nom de l'agent : un message qu'il prépare porte son nom dans la console (29/11). */
  readonly agent?: string;
  /** La liste d'opposition de l'app (`lib/demarchage`) ; absente : celle de la base. */
  readonly opposition?: LOpposition;
  /** La clé des liens « ne plus recevoir » ; absente : celle de vavi (`laCleDesLiens`). */
  readonly cleDesLiens?: Buffer | null;
  /** La porte de sortie (`fetchSortant`) ; injectable pour les essais. */
  readonly sortir?: (url: string, o: OptionsSortie) => Promise<ReponseSortante | SortieRefusee>;
  /** L'attente entre deux pages d'un même site ; injectable pour les essais. */
  readonly attendre?: (ms: number) => Promise<void>;
}): Briques {
  const ouvrir = async (c: CibleDUnePiece) => {
    const r = await ouvrirUnePiece(o.projet, o.compte, c, o.pieces);
    return r.lu ? r : refus(`fichier ${cibleDite(c)}: ${r.pourquoi}`);
  };
  const plafond = async (canal: CanalCompte): Promise<string | null> => {
    const p = await o.plafondDEnvoi(canal);
    if (!p.lu) return `the database did not answer (${p.pourquoi})`;
    return p.valeur ? null : `the daily cap of ${NOMS_DES_CANAUX[canal]} of this agent is reached: it ${canal === 'page' ? 'reads more' : canal === 'voix' || canal === 'video' ? 'makes more' : 'sends again'} tomorrow`;
  };
  const dire = async (d: Parameters<Briques['voix']>[0]) => {
    const r = await direUnTexte(d, { modeles: o.voix });
    return r.lu ? r : refus(r.pourquoi.replace(/^voix\.dire: /, ''));
  };
  // Une page web (30/11) : le robots.txt de chaque site lu une fois par course, la dernière page de chaque site datée.
  const robots = new Map<string, Issue<(chemin: string) => boolean>>();
  const derniere = new Map<string, number>();
  const attendre = o.attendre ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const versLeWeb = (url: string, tailleMaxOctets?: number) => (o.sortir ?? fetchSortant)(url, { hotesAutorises: [], toutHotePublic: true, methode: 'GET',
    entetes: { accept: 'text/html, text/plain;q=0.9, */*;q=0.5', 'user-agent': `${AGENT_DU_ROBOT} (+https://www.vavi.dev)` }, ...(tailleMaxOctets ? { tailleMaxOctets } : {}) })
    .catch((e: unknown) => ({ ok: false as const, raison: 'injoignable' as const, detail: String((e as Error)?.message ?? e).slice(0, 160) }));
  const pause = async (hote: string) => {
    const reste = (derniere.get(hote) ?? 0) + PAUSE_PAR_SITE_MS - Date.now();
    if (reste > 0) await attendre(reste);
    derniere.set(hote, Date.now());
  };
  const leRobot = async (u: URL): Promise<Issue<(chemin: string) => boolean>> => {
    const deja = robots.get(u.hostname);
    if (deja) return deja;
    await pause(u.hostname);
    const r = await versLeWeb(`https://${u.hostname}/robots.txt`, 512 * 1024);
    // RFC 9309 : absent (4xx) n'interdit rien ; injoignable ou en panne (5xx), on ne lit pas le site maintenant.
    const regles: Issue<(chemin: string) => boolean> = 'raison' in r
      ? (r.raison === 'injoignable' ? refus(`web.lire: ${u.hostname} did not answer`) : refus(`web.lire: ${r.raison} (${r.detail.slice(0, 200)})`))
      : r.statut >= 500 ? refus(`web.lire: ${u.hostname} is failing (robots.txt answers ${r.statut}); try later`)
        : { lu: true, valeur: lesReglesDuRobot(r.ok ? r.corps : null) };
    robots.set(u.hostname, regles);
    return regles;
  };
  const sortie: AppelDuCourriel = o.envoi ?? ((u, i) => fetch(u, i));
  const opposition = o.opposition ?? lOppositionSurSupabase(o.base);
  const cle = (): Buffer | null => (o.cleDesLiens === undefined ? laCleDesLiens() : o.cleDesLiens);
  // Le relais COMME ce compte (`voie_neuve_pour`), marqué « par un agent » : ce qu'il crée ne réveille aucun agent
  // (`le-sql-des-agents.ts`).
  const relais = async (fonction: FonctionDuRelais, args: Record<string, unknown>): Promise<Issue<unknown>> => {
    const { data, error } = await o.base.rpc('vavi_agent_pour', { p_compte: o.compte, p_fonction: fonction, p_arguments: { p_schema: o.schema, ...args } });
    return error ? refus(error.message) : { lu: true, valeur: data };
  };
  return {
    async ia(d) {
      if (!o.cleIA) return refus(`AI is not plugged in for this app: the owner stores ${SECRET_DE_L_IA} in the vavi console (Secret keys)`);
      const p = await o.plafondIA();
      if (!p.lu) return refus(`the database did not answer (${p.pourquoi})`);
      if (typeof p.valeur === 'string') return refus(p.valeur);
      if (!p.valeur) return refus('the daily AI cap of this agent is reached (`ia_par_jour` in app.json): it runs again tomorrow');
      const images: { type: string; donnees: string }[] = [];
      for (const c of d.images) {
        const f = await ouvrir(c);
        if (!f.lu) return f;
        const type = natureDeLImage(f.valeur.type, f.valeur.octets);
        if (!type) return refus(`ia.images: the file of ${cibleDite(c)} is not a PNG, JPEG, GIF or WebP image; read a document with ctx.fichier.lire and give its text`);
        if (f.valeur.octets.byteLength > OCTETS_D_UNE_IMAGE) return refus(`ia.images: the image of ${cibleDite(c)} weighs more than 5 MB`);
        images.push({ type, donnees: Buffer.from(f.valeur.octets).toString('base64') });
      }
      const outil = d.schema ? { name: NOM_DE_L_OUTIL, description: 'La réponse, dans la forme demandée.', input_schema: d.schema as Record<string, unknown> } : null;
      const r = await appelerLeModele(o.appel ?? ((u, i) => fetch(u, i)), o.cleIA, laRequete({ prompt: d.prompt, system: d.system, maxTokens: d.maxTokens, outil, images, proposer: null }, o.modele));
      if (!r.lu) return refus(`AI: ${r.pourquoi}`);
      o.jetons?.(r.valeur.usage);
      const v = lireLaReponse(r.valeur, outil !== null);
      if (v.etat === 'texte') return { lu: true, valeur: v.texte };
      if (v.etat === 'decide') return { lu: true, valeur: v.donnee };
      if (v.etat === 'tronque') return refus('AI: the answer was cut before the end; ask for less, or raise maxTokens');
      return refus('AI: the model returned no data in the requested shape; check the schema');
    },
    async connecteur(nom, d) {
      // LA RÈGLE (28/11) : un agent agit pour le compte où il tourne ; celui du propriétaire (un réveil horaire, un évènement)
      // peut agir pour chaque compte qui a relié le sien. Un agent lancé par un membre n'atteint jamais le compte d'un autre.
      const pour = d.pour ?? o.compte;
      if (pour !== o.compte && o.compte !== o.proprietaire) return refus(`connecteur ${nom}: this agent runs for one account and may not act for another`);
      const r = await appelerUnConnecteur(nom, d, o.connecteurs({ compte: pour, proprietaire: pour === o.proprietaire }));
      if (!r.ok) return refus(`connecteur ${nom}: ${r.erreur} — ${r.detail}`);
      return { lu: true, valeur: { ok: r.repondu, statut: r.statut, corps: r.corps, ...(r.donnees !== undefined ? { donnees: r.donnees } : {}) } };
    },
    async mcp(nom, d, pourBrut) {
      // La même règle que `connecteur` : un agent agit pour le compte où il tourne, celui du propriétaire pour chacun.
      const pour = pourBrut ?? o.compte;
      if (pour !== o.compte && o.compte !== o.proprietaire) return refus(`mcp ${nom}: this agent runs for one account and may not act for another`);
      const deps = o.connecteurs({ compte: pour, proprietaire: pour === o.proprietaire });
      const r = await parlerAUnServeurMcp(d, (x) => appelerUnConnecteur(nom, x, deps));
      return r.ok ? { lu: true, valeur: r.valeur } : refus(`mcp ${nom}: ${r.raison}`);
    },
    async courriel(e, pieces, service) {
      // Les fichiers d'abord : une pièce illisible n'envoie pas un courriel à moitié.
      const joints: FichierJoint[] = [];
      for (const p of pieces) {
        if ('fichier' in p) { joints.push(p.fichier); continue; }
        const f = await ouvrir(p.ligne);
        if (!f.lu) return refus(`courriel: ${f.pourquoi}`);
        joints.push({ nom: f.valeur.nom, type: f.valeur.type ?? 'application/octet-stream', contenu: Buffer.from(f.valeur.octets).toString('base64') });
      }
      if (joints.reduce((t, x) => t + x.contenu.length * 0.75, 0) > PIECES_D_UN_COURRIEL.octets) return refus(`courriel: the files weigh more than ${PIECES_D_UN_COURRIEL.octets / 1024 / 1024} MB together`);
      const f = await leFournisseur(o.secret);
      if (!f.lu) return refus(`courriel: the secret keys of the project could not be read (${f.pourquoi})`);
      if (!f.valeur) return refus(`courriel: sending emails is not set up; the owner stores, in the vavi console (Secret keys), the key of their provider (BREVO_API_KEY, MAILJET_API_KEY and MAILJET_SECRET_KEY, RESEND_API_KEY or SENDGRID_API_KEY) and ${EXPEDITEUR}, the verified sending address`);
      const p = await plafond('courriel');
      if (p) return refus(`courriel: ${p}`);
      // Le nom et la langue de l'app, dits au pied d'un message de démarchage (`lib/demarchage`).
      const m = service || !o.manifeste ? null : await o.manifeste();
      if (m && !m.lu) return refus(`courriel: ${m.pourquoi}`);
      const r = await envoyerUnCourriel(sortie, f.valeur, joints.length ? { ...e, pieces: joints } : e, {
        projet: o.projet, app: m?.lu ? m.valeur.nom : o.projet.slice(0, 8), langue: laLangueDe(m?.lu ? m.valeur.langues?.principale : undefined),
        service, opposition, cle: cle(), plateforme: laPlateforme(),
      });
      return r.lu ? { lu: true, valeur: { envoye: true, id: r.valeur.id, ...(r.valeur.opposees.length ? { opposees: r.valeur.opposees } : {}) } } : refus(`courriel: ${r.pourquoi}`);
    },
    async preparer(x) {
      const r = await ranger(o.base, o.projet, o.agent ?? 'agent', x);
      return r.lu ? r : refus(`${x.canal}.preparer: ${r.pourquoi}`);
    },
    async sms(s, service) {
      const op = await lOperateur(o.secret);
      if (!op.lu) return refus(`sms: ${op.pourquoi}`);
      if (!op.valeur) return refus(`sms: SMS are not set up; the owner stores ${SECRETS_DU_SMS.join(', ')} in the vavi console (Secret keys)`);
      const non = await leNumeroPeutRecevoir(s.a, { projet: o.projet, service, opposition });
      if (non) return refus(`sms: ${non}`);
      const p = await plafond('sms');
      if (p) return refus(`sms: ${p}`);
      const r = await envoyerLeSms(sortie, op.valeur, s);
      return r.lu ? { lu: true, valeur: { envoye: true, id: r.valeur.sid } } : refus(`sms: ${r.pourquoi}`);
    },
    async appel(v, service) {
      const op = await lOperateur(o.secret);
      if (!op.lu) return refus(`telephone: ${op.pourquoi}`);
      if (!op.valeur) return refus(`telephone: calls are not set up; the owner stores ${SECRETS_DU_SMS.join(', ')} in the vavi console (Secret keys), the number being one of their Twilio account able to call`);
      const non = await leNumeroPeutRecevoir(v.a, { projet: o.projet, service, opposition });
      if (non) return refus(`telephone: ${non}`);
      const p = await plafond('appel');
      if (p) return refus(`telephone: ${p}`);
      const r = await passerLAppel(sortie, op.valeur, v);
      return r.lu ? { lu: true, valeur: { envoye: true, id: r.valeur.sid } } : refus(`telephone: ${r.pourquoi}`);
    },
    async joindre(c, f) {
      const r = await joindreUnePiece(o.projet, o.compte, c, f, o.pieces);
      return r.lu ? { lu: true, valeur: { nom: r.valeur.nom, type: r.valeur.type, taille: r.valeur.taille } } : refus(`fichier.joindre ${cibleDite(c)}: ${r.pourquoi}`);
    },
    async fichier(c) {
      const f = await ouvrir(c);
      if (!f.lu) return f;
      const image = natureDeLImage(f.valeur.type, f.valeur.octets);
      if (image) return { lu: true, valeur: { nom: f.valeur.nom, type: image, nature: 'image', texte: null, image: true } };
      const t = await lireUnFichier(f.valeur.octets, f.valeur.nom);
      if (!t.lu) return refus(`fichier ${cibleDite(c)}: ${t.pourquoi}`);
      return { lu: true, valeur: { nom: f.valeur.nom, type: f.valeur.type, nature: t.valeur.nature, texte: t.valeur.texte, image: false } };
    },
    async facture(f, pdf) {
      const m = o.manifeste ? await o.manifeste() : refus('app.json could not be read');
      if (!m.lu) return refus(`facture.electronique: ${m.pourquoi}`);
      const x = leXmlDUneFacture(m.valeur, f);
      if (x.forme === 'manque') return refus(`facture.electronique: the invoice is not compliant yet, it lacks ${x.manques.join(' ; ')} (the owner gives the seller in app.json \`editeur\`)`);
      if (!pdf) return { lu: true, valeur: { numero: f.numero, xml: x.xml } };
      const h = await lePdfFacturX(pdf, x.xml, { numero: f.numero, vendeur: m.valeur.editeur?.nom ?? m.valeur.nom });
      if (!h.lu) return refus(`facture.electronique: ${h.pourquoi}`);
      return { lu: true, valeur: { numero: f.numero, xml: x.xml, pdf: Buffer.from(h.valeur).toString('base64') } };
    },
    async web(d) {
      // LA PORTE (29/11) : https seul, l'hôte déclaré par l'agent seul, aucune adresse interne, chaque redirection revalidée.
      const hote = new URL(d.url).hostname;
      const internet = o.internet ?? [];
      if (!internet.length) return refus(`web: this agent declares no address; add « ${hote} » to its \`internet\` in app.json (the owner sees the list in the console), then build again`);
      const r = await (o.sortir ?? fetchSortant)(d.url, { hotesAutorises: internet, methode: d.methode,
        entetes: { accept: 'application/json, text/*;q=0.9, */*;q=0.5', 'user-agent': 'vavi-agent (+https://www.vavi.dev)', ...d.entetes },
        ...(d.corps !== null ? { corps: d.corps } : {}) })
        .catch((e: unknown) => ({ ok: false as const, raison: 'injoignable' as const, detail: String((e as Error)?.message ?? e).slice(0, 160) }));
      if ('raison' in r) {
        if (r.raison === 'hote-hors-liste') return refus(`web: « ${hote} » is not in the \`internet\` of this agent in app.json (${internet.join(', ')}); add it, then build again`);
        return refus(`web: ${r.raison === 'injoignable' ? `${hote} did not answer` : r.raison} (${r.detail.slice(0, 200)})`);
      }
      let donnees: unknown;
      try { donnees = JSON.parse(r.corps); } catch { donnees = undefined; }
      return { lu: true, valeur: { ok: r.ok, statut: r.statut, corps: r.corps, ...(donnees !== undefined ? { donnees } : {}) } };
    },
    async page(url) {
      const u = new URL(url);
      const regles = await leRobot(u);
      if (!regles.lu) return regles;
      if (!regles.valeur(u.pathname + u.search)) return refus(`web.lire: the robots.txt of ${u.hostname} asks robots not to read ${u.pathname}; read another page of the site (its home page, Contact) or leave it`);
      const p = await plafond('page');
      if (p) return refus(`web.lire: ${p}`);
      await pause(u.hostname);
      const r = await versLeWeb(u.toString());
      if ('raison' in r) return refus(`web.lire: ${r.raison === 'injoignable' ? `${u.hostname} did not answer` : r.raison} (${r.detail.slice(0, 200)})`);
      // L'adresse finale (après redirections) est la source des adresses lues.
      const finale = r.hote === u.hostname ? u.toString() : new URL(u.pathname + u.search, `https://${r.hote}`).toString();
      return { lu: true, valeur: laPageLue(r.corps, finale, r.statut) };
    },
    async voix(d) {
      const p = await plafond('voix');
      if (p) return refus(`voix.dire: ${p}`);
      const r = await dire(d);
      if (!r.lu) return refus(`voix.dire: ${r.pourquoi}`);
      return { lu: true, valeur: { nom: `voix-${d.langue}.mp3`, type: 'audio/mpeg', contenu: Buffer.from(r.valeur.octets).toString('base64'), secondes: r.valeur.secondes } };
    },
    async video(d) {
      const p = await plafond('video');
      if (p) return refus(`video.monter: ${p}`);
      // Les images d'abord : une photo illisible ne fait pas une vidéo à moitié.
      const plans: { image: Uint8Array; texte: string | null; secondes: number | null }[] = [];
      for (const [i, x] of d.plans.entries()) {
        let image = x.image;
        if (!(image instanceof Uint8Array)) {
          const f = await ouvrir(image);
          if (!f.lu) return refus(`video.plans[${i}]: ${f.pourquoi}`);
          image = f.valeur.octets;
        }
        if (!natureDeLImage(null, image)) return refus(`video.plans[${i}]: the image is not a PNG, JPEG, GIF or WebP file`);
        plans.push({ image, texte: x.texte, secondes: x.secondes });
      }
      let voix: Uint8Array | null = null;
      if (d.voix instanceof Uint8Array) voix = d.voix;
      else if (d.voix) {
        const v = await dire(d.voix);
        if (!v.lu) return refus(`video.voix: ${v.pourquoi}`);
        voix = v.valeur.octets;
      }
      const r = await monterUneVideo({ format: d.format, plans, voix });
      if (!r.lu) return r;
      if (r.valeur.octets.byteLength > OCTETS_D_UNE_PIECE) return refus(`video.monter: the video weighs more than ${OCTETS_D_UNE_PIECE / 1024 / 1024} MB; fewer or shorter shots`);
      return { lu: true, valeur: { nom: d.nom, type: 'video/mp4', contenu: Buffer.from(r.valeur.octets).toString('base64'), secondes: r.valeur.secondes } };
    },
    async comptes(nom) {
      if (o.compte !== o.proprietaire) {
        // Un membre : lui seul, s'il a relié le sien.
        const r = await o.comptesQuiOntRelie(nom);
        return r.lu ? { lu: true, valeur: r.valeur.filter((x) => x === o.compte) } : refus(`connecteur.comptes ${nom}: ${r.pourquoi}`);
      }
      const r = await o.comptesQuiOntRelie(nom);
      return r.lu ? r : refus(`connecteur.comptes ${nom}: ${r.pourquoi}`);
    },
    async lire(table, egal, limite) {
      const r = await relais('voie_neuve_lire', { p_table: table, p_egal: egal, p_limite: limite });
      if (!r.lu) return refus(enMotsDeLaBase('base.lire', table, r.pourquoi));
      const lignes = (r.valeur as { lignes?: unknown } | null)?.lignes;
      return { lu: true, valeur: Array.isArray(lignes) ? lignes : [] };
    },
    async creer(table, valeurs) {
      const r = await relais('voie_neuve_creer', { p_table: table, p_valeurs: valeurs });
      if (!r.lu) return refus(enMotsDeLaBase('base.creer', table, r.pourquoi));
      const id = (r.valeur as { id?: unknown } | null)?.id;
      return typeof id === 'string' ? { lu: true, valeur: id } : refus(`base.creer ${table}: the database returned no id`);
    },
    async modifier(table, id, valeurs) {
      const r = await relais('voie_neuve_modifier', { p_table: table, p_egal: { id }, p_valeurs: valeurs });
      if (!r.lu) return refus(enMotsDeLaBase('base.modifier', table, r.pourquoi));
      const lignes = Array.isArray(r.valeur) ? r.valeur : (r.valeur as { lignes?: unknown } | null)?.lignes;
      return Array.isArray(lignes) && lignes.length === 0 ? refus(`base.modifier ${table}: no row ${id} that this account may change`) : { lu: true, valeur: null };
    },
  };
}
