/**
 * CE QU'UN AGENT REÇOIT — le contexte que la plateforme passe à `src/agents/<nom>.ts`. Un agent est une fonction :
 *
 *   import type { Agent } from '@/lib/agent';
 *   const agent: Agent = async (ctx) => {
 *     const demandes = await ctx.base.lire('demandes', { egal: { etat: 'nouvelle' } });
 *     for (const d of demandes) {
 *       const tri = await ctx.ia.donnee<{ urgence: 'haute' | 'basse' }>(`Classe cette demande : ${d.texte}`,
 *         { type: 'object', properties: { urgence: { type: 'string', enum: ['haute', 'basse'] } }, required: ['urgence'] });
 *       await ctx.base.modifier('demandes', d.id, { urgence: tri.urgence });
 *       ctx.journal(`Demande ${d.id} classée ${tri.urgence}.`);
 *     }
 *     return `${demandes.length} demandes classées.`;
 *   };
 *   export default agent;
 *
 * Il tourne sur le serveur, dans un bac à sable sans réseau direct : il n'agit que par ce contexte. Un logiciel branché par le
 * propriétaire dans la console (Connecteurs : une clé, ou un compte relié comme Gmail) s'appelle par son nom :
 *
 *   const r = await ctx.connecteur.appeler('gmail', { chemin: '/messages?q=is:unread&maxResults=20' });
 *   if (!r.ok) throw new Error(`Gmail a répondu ${r.statut}`);
 *
 * Un compte que chaque personne relie dans l'app (`capacites.connecteur.relier('gmail')`) se traite pour chacune :
 *
 *   for (const compte of await ctx.connecteur.comptes('gmail')) {
 *     const r = await ctx.connecteur.appeler('gmail', { chemin: '/messages?q=is:unread', pour: compte });
 *   }
 *
 * vavi sort l'appel avec la clé ou le jeton (renouvelé seul) ; l'agent ne les voit jamais. Il envoie un courriel ou un
 * SMS par le fournisseur du propriétaire (ses clés dans la console, Clés secrètes), et lit le fichier joint à une ligne :
 *
 *   const f = await ctx.fichier.lire('factures', id, 'piece');           // { texte } d'un PDF, Word, CSV… ; { image: true } d'une photo
 *   const total = await ctx.ia.donnee('Le total TTC ?', schema, { images: [{ table: 'tickets', id, colonne: 'photo' }] });
 *   await ctx.courriel.envoyer({ a: client.courriel, sujet: 'Votre facture', texte: '…' });
 *
 * Un document fait par l'agent (un devis, un bon de commande, une facture en PDF, avec `jspdf` et `jspdf-autotable` du
 * gabarit) se range dans le champ `fichier` de sa ligne, puis part joint à un courriel :
 *
 *   const doc = new jsPDF(); doc.text(`Devis ${devis.numero}`, 14, 20); autoTable(doc, { head: [['Article', 'Prix']], body: lignes });
 *   await ctx.fichier.joindre('devis', devis.id, 'pdf', { nom: `devis-${devis.numero}.pdf`, contenu: doc.output('arraybuffer') });
 *   await ctx.courriel.envoyer({ a: client.courriel, sujet: 'Votre devis', texte: '…', pieces: [{ table: 'devis', id: devis.id, colonne: 'pdf' }] });
 *
 * Une facture électronique (la réforme française : Factur-X, profil EN 16931) : l'agent la décrit, vavi rend le XML (le
 * vendeur est celui d'app.json `editeur`, jamais saisi ici), puis l'agent la dépose chez la plateforme agréée (PDP) du
 * propriétaire, branchée comme un connecteur avec sa clé (le chemin et le champ sont ceux de la documentation de sa PDP) :
 *
 *   const f = await ctx.facture.electronique({ numero: '2026-014', date: '2026-11-29', acheteur: { nom: 'Atelier Rive', siren: '…',
 *     adresse: { ligne1: '3 rue …', cp: '69000', ville: 'Lyon', pays: 'FR' } }, lignes: [{ libelle: 'Pose', quantite: 1, prix_ht: 100, taux: 20 }] });
 *   await ctx.connecteur.appeler('pdp', { chemin: '/invoices', methode: 'POST', fichier: { nom: `${f.numero}.xml`, type: 'application/xml', contenu: f.xml } });
 *
 * La facture HYBRIDE (Factur-X : un PDF/A-3 qui porte le XML) : l'agent dessine le PDF (jsPDF, une police .ttf embarquée)
 * et le donne ; il reçoit le PDF hybride, à ranger sur la ligne, à envoyer au client ou à déposer chez la PDP :
 *
 *   const h = await ctx.facture.electronique(facture, { pdf: new Uint8Array(doc.output('arraybuffer')) });
 *   await ctx.fichier.joindre('factures', id, 'pdf', { nom: `facture-${h.numero}.pdf`, contenu: h.pdf! });
 *
 * Une adresse publique SANS clé (un service ouvert, une page, un flux) : l'agent la déclare dans app.json (`internet` de
 * l'agent, le propriétaire la voit dans la console), puis l'appelle ; toute autre adresse est refusée :
 *
 *   const meteo = await ctx.web.appeler('https://api.open-meteo.com/v1/forecast?latitude=48.85&longitude=2.35&daily=precipitation_sum');
 *   if (meteo.ok) ctx.journal(`Pluie demain : ${meteo.donnees.daily.precipitation_sum[1]} mm`);
 *
 * N'importe quelle PAGE publique se LIT, sans rien déclarer (le site d'une entreprise trouvée au registre, sa page
 * Contact) : vavi rend son titre, son texte, ses liens et les adresses électroniques qu'elle publie, chacune avec sa
 * source. vavi suit le robots.txt du site, lit une page par seconde au plus sur un même site, 500 pages par jour :
 *
 *   const page = await ctx.web.lire('https://www.exemple.fr/contact');
 *   const pro = page.courriels.find((c) => c.du_site); // contact@exemple.fr, publié par le site lui-même
 *   if (pro) await ctx.base.modifier('prospects', p.id, { courriel: pro.adresse, source_du_courriel: pro.source });
 *
 * Un SERVEUR MCP (un service de rendu 3D, un logiciel de comptabilité qui en offre un) se branche comme un connecteur :
 * l'adresse du serveur et sa clé. L'agent lit ses outils, puis en appelle un :
 *   const outils = await ctx.connecteur.outils('compta');
 *   const r = await ctx.connecteur.outil('compta', 'lister_factures', { depuis: '2026-11-01' });
 *   if (r.erreur) throw new Error(r.texte);
 * Un service à clé (une API payante, une plateforme de factures, un logiciel) est un connecteur, jamais une adresse.
 *
 * Une VOIX et une VIDÉO, faites sur le serveur de vavi (aucun tiers ne reçoit rien) : un texte dit en MP3 (fr, en, es, it,
 * pt ; « femme » ou « homme »), et des photos des lignes, un texte par photo, cette voix, montés en MP4 (vertical pour
 * Reels et Stories, carré, paysage). Ce qu'elles rendent se range, se joint à un courriel, s'envoie par un connecteur :
 *
 *   const voix = await ctx.voix.dire({ texte: 'Nouveau ce mois-ci : la tarte aux figues.', langue: 'fr', voix: 'femme' });
 *   const film = await ctx.video.monter({ format: 'vertical', voix, nom: `promo-${p.id}.mp4`, plans: [
 *     { image: { table: 'produits', id: p.id, colonne: 'photo' }, texte: p.nom }, { image: { table: 'produits', id: p.id, colonne: 'photo2' } }] });
 *   await ctx.fichier.joindre('publications', pub.id, 'video', film);
 *
 * Prospecter (29/11) : un PREMIER contact se prépare, il ne part jamais seul ; le propriétaire l'envoie depuis la console :
 *
 *   await ctx.courriel.preparer({ a: p.courriel, sujet: 'Votre site', texte, apres: { table: 'prospects', id: p.id, valeurs: { etape: 'contacte' } } });
 *
 * Un courriel qui n'est pas un service rendu porte le lien « ne plus recevoir » de vavi ; une adresse qui l'a suivi ne
 * reçoit plus rien de l'app (`opposees`). Une facture, une confirmation : `service: true`.
 *
 * Chaque envoi est au journal, dans un plafond par jour (200 courriels, 50 SMS, 20 appels, 100 voix, 20 vidéos). Pendant un essai
 * (`try_agent`), seuls les GET partent : une écriture (connecteur ou web), un fichier rangé, un courriel ou un SMS rend `{ simule: true }` sans rien envoyer. La base répond sous les
 * règles d'accès de l'app (pour le propriétaire, ou pour la personne qui a lancé le bouton) ; l'IA répond sur la clé du
 * propriétaire, dans le plafond de l'agent ; chaque geste est inscrit au journal que le propriétaire lit. Une erreur
 * lancée arrête l'agent, et son message est dit.
 */
import type { TablesDeLApp } from './donnees';

type Table = keyof TablesDeLApp;
type Ligne<T extends Table> = TablesDeLApp[T]['ligne'];

/** Ce qui l'a réveillé. */
export type Declencheur =
  | { readonly type: 'horaire'; readonly a: string }
  | { readonly type: 'evenement'; readonly table: string; readonly ligne: Readonly<Record<string, unknown>> }
  | { readonly type: 'bouton'; readonly entree: string }
  /**
   * Un appel au numéro du propriétaire (réveil `appel`) : qui appelle (« +33… », ou « anonymous »), le message transcrit
   * (vide si la personne n'a rien dit), la confiance de la transcription (0 à 1) ; pendant `try_agent`, `essai` vaut true.
   */
  | { readonly type: 'appel'; readonly numero: string; readonly transcription: string; readonly confiance: number | null; readonly recu_le: string; readonly essai?: true }
  /**
   * Un appel d'un logiciel du propriétaire (réveil `webhook` : son n8n, Make, Zapier) : le corps reçu, un JSON tel
   * qu'envoyé (un texte arrive en `{ texte }`), à vérifier comme toute entrée venue d'ailleurs ; pendant `try_agent`,
   * `essai` vaut true et `donnees` est l'entrée de l'essai.
   */
  | { readonly type: 'webhook'; readonly donnees: unknown; readonly recu_le: string; readonly essai?: true }
  | { readonly type: 'essai'; readonly entree: string };

export interface ContexteDAgent {
  readonly declencheur: Declencheur;
  /** L'heure du réveil, ISO 8601. */
  readonly maintenant: string;
  readonly ia: {
    /** Une réponse en texte. */
    texte(prompt: string, o?: OptionsDeLIA): Promise<string>;
    /** Une donnée à la forme d'un JSON Schema d'objet. */
    donnee<T = Record<string, unknown>>(prompt: string, schema: Readonly<Record<string, unknown>>, o?: OptionsDeLIA): Promise<T>;
  };
  readonly courriel: {
    /**
     * Par le fournisseur du propriétaire ; lance une erreur s'il n'est pas branché. 50 destinataires au plus. Sans
     * `service: true` (une facture, une confirmation, une réponse à la personne), c'est du démarchage : chacun reçoit SON
     * message avec son lien « ne plus recevoir » ajouté par vavi, et une adresse qui l'a demandé ne reçoit rien (`opposees`).
     */
    envoyer(e: {
      readonly a: string | readonly string[]; readonly sujet: string; readonly texte: string;
      /** 5 fichiers, 8 Mo en tout au plus : le fichier d'une ligne, ou un fichier fait par l'agent. */
      readonly pieces?: readonly (ImageDUneLigne | FichierFait)[];
      readonly service?: boolean;
    }): Promise<EnvoiFait>;
    /**
     * UN PREMIER CONTACT (un prospect, une relance commerciale) se PRÉPARE, il ne s'envoie pas : le message attend dans la
     * console (« À valider ») ; le propriétaire le relit, le corrige, l'envoie (avec le lien « ne plus recevoir ») ou
     * l'écarte. `apres` : la ligne à changer quand il part (`{ table: 'prospects', id, valeurs: { etape: 'contacte' } }`).
     * Un destinataire par message.
     */
    preparer(e: { readonly a: string; readonly sujet: string; readonly texte: string; readonly apres?: Apres }): Promise<MessagePrepare>;
  };
  readonly sms: {
    /** Par le compte Twilio du propriétaire ; numéro international (+33…), 1 600 caractères au plus. Un numéro de la liste d'opposition est refusé, sauf `service: true`. */
    envoyer(e: { readonly a: string; readonly texte: string; readonly service?: boolean }): Promise<EnvoiFait>;
    /** Un SMS de démarchage préparé, à valider dans la console, comme `courriel.preparer`. */
    preparer(e: { readonly a: string; readonly texte: string; readonly apres?: Apres }): Promise<MessagePrepare>;
  };
  readonly telephone: {
    /**
     * Appelle un numéro (+33…) depuis le numéro Twilio du propriétaire et LIT le texte au décroché (voix de synthèse),
     * 1 000 caractères au plus ; `langue` : fr-FR par défaut (en-GB, es-ES…). 20 appels par jour et par agent. Pendant un
     * essai, personne n'est appelé (`simule`).
     */
    appeler(e: { readonly a: string; readonly texte: string; readonly langue?: string }): Promise<EnvoiFait>;
  };
  readonly fichier: {
    /** Le fichier joint à une ligne (un champ `fichier` ou `image`) que ce compte voit. */
    lire(table: Table, id: string, colonne: string): Promise<FichierLu>;
    /**
     * Range un fichier que l'agent a fait (un PDF) dans le champ `fichier` d'une ligne que ce compte peut modifier ; il
     * remplace celui d'avant. 15 Mo au plus. Pendant un essai, rien n'est rangé (`simule`).
     */
    joindre(table: Table, id: string, colonne: string, f: FichierFait): Promise<FichierJoint>;
  };
  readonly base: {
    lire<T extends Table>(table: T, o?: { readonly egal?: Partial<Ligne<T>>; readonly limite?: number }): Promise<Ligne<T>[]>;
    /** Crée une ligne ; rend son identifiant. */
    creer<T extends Table>(table: T, valeurs: TablesDeLApp[T]['nouvelle']): Promise<string>;
    modifier<T extends Table>(table: T, id: string, valeurs: TablesDeLApp[T]['modification']): Promise<void>;
  };
  readonly connecteur: {
    /**
     * Appelle le connecteur NOMMÉ (son nom dans la console), au chemin relatif à sa base. Rend la réponse du service,
     * même un 4xx (`ok: false`) ; lance une erreur si la plateforme refuse (connecteur absent, compte à reconnecter).
     */
    appeler(nom: string, o?: {
      readonly chemin?: string; readonly methode?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
      /** Un objet part en JSON ; un texte part tel quel, du type `type` ; avec `fichier`, les champs texte du formulaire. */
      readonly requete?: unknown;
      /** Le type d'un `requete` texte (« application/xml »). */
      readonly type?: string;
      /** Un fichier envoyé en formulaire (multipart/form-data), sous `champ` (« file » par défaut) ; 15 Mo au plus. */
      readonly fichier?: FichierFait & { readonly champ?: string };
      /**
       * Le compte de l'app pour qui appeler : le compte (Gmail…) que CETTE personne a relié. Absent : le compte pour qui
       * l'agent tourne (le propriétaire pour un réveil horaire ou un évènement, la personne pour un bouton). Seul un agent
       * du propriétaire agit pour un autre compte.
       */
      readonly pour?: string;
    }): Promise<ReponseDUnConnecteur>;
    /** Les comptes de l'app qui ont relié ce connecteur (leurs identifiants, comme `membres.compte_id`), à traiter un à un. */
    comptes(nom: string): Promise<string[]>;
    /**
     * Les outils d'un SERVEUR MCP branché comme connecteur (l'adresse du serveur et sa clé, dans la console) : leur nom,
     * ce qu'ils font, le schéma de leurs arguments, et s'ils ne changent rien (`lecture`).
     */
    outils(nom: string, o?: { readonly pour?: string }): Promise<OutilMcp[]>;
    /**
     * Appelle un outil de ce serveur MCP. Rend ses textes (`texte`), ses données (`donnees`) et son échec dit (`erreur`).
     * Pendant un essai, un outil qui n'est pas en lecture seule n'est pas appelé (`simule`).
     */
    outil(nom: string, outil: string, args?: Record<string, unknown>, o?: { readonly pour?: string }): Promise<ResultatMcp>;
  };
  readonly facture: {
    /**
     * Le XML Factur-X (EN 16931) d'une facture : numéro et date, l'acheteur, les lignes (prix d'une unité, HT ou TTC, et
     * taux de TVA). Le vendeur vient d'app.json (`editeur`) ; ce qui manque à la norme lance une erreur qui le nomme.
     * Avec `pdf` (la facture que l'agent a dessinée, jsPDF…), rend aussi la facture HYBRIDE : ce PDF devenu PDF/A-3, le XML
     * `factur-x.xml` dedans, à joindre ou à déposer tel quel. PDF/A exige chaque police embarquée : l'agent charge une
     * police .ttf (un paquet ajouté par add_packages, importé : `import police from 'paquet/…/Police.ttf'` donne son base64),
     * `doc.addFileToVFS('p.ttf', police); doc.addFont('p.ttf', 'p', 'normal')` (et 'bold' si du gras), `doc.setFont('p')`,
     * et `styles: { font: 'p' }` dans autoTable ; une police non embarquée lance une erreur qui la nomme.
     */
    electronique(f: FactureADecrire, o?: { readonly pdf?: Uint8Array | ArrayBuffer }): Promise<{ readonly numero: string; readonly xml: string; readonly pdf?: Uint8Array }>;
  };
  readonly web: {
    /**
     * Lit ou appelle une adresse https:// d'un hôte que l'agent déclare (`internet` dans app.json), sans clé. Rend la
     * réponse, même un 4xx (`ok: false`) ; lance une erreur pour un hôte non déclaré ou injoignable. 2 Mo, 15 s au plus.
     */
    appeler(url: string, o?: {
      readonly methode?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
      /** accept, accept-language, content-type, if-none-match, if-modified-since seulement. */
      readonly entetes?: Readonly<Record<string, string>>;
      /** Un objet part en JSON ; un texte part tel quel. */
      readonly requete?: unknown;
    }): Promise<ReponseDUnConnecteur>;
    /**
     * Lit N'IMPORTE QUELLE page publique https:// (http:// est lu en https://), sans la déclarer : son titre, son texte
     * visible (20 000 caractères), ses liens (ceux du même site d'abord : Contact, Mentions légales) et chaque adresse
     * électronique qu'elle publie (lien mailto, texte, adresse cachée par Cloudflare), avec sa `source` (la page) et
     * `du_site` (l'adresse est du domaine du site : celle de l'entreprise). Le robots.txt du site est suivi (une page
     * qu'il ferme lance une erreur qui le dit), une page par seconde au plus par site, 500 pages par jour et par agent.
     */
    lire(url: string): Promise<{
      readonly url: string; readonly statut: number; readonly titre: string | null; readonly texte: string;
      readonly liens: readonly { readonly url: string; readonly texte: string }[];
      readonly courriels: readonly { readonly adresse: string; readonly source: string; readonly du_site: boolean }[];
    }>;
  };
  readonly voix: {
    /**
     * Le texte dit à voix haute (1 500 caractères au plus, environ 1 min 40), en MP3, par une voix libre du serveur de
     * vavi : `langue` fr (défaut), en, es, it, pt ; `voix` « femme » (défaut) ou « homme » ; `vitesse` de 0.7 à 1.4.
     * 100 voix par jour et par agent.
     */
    dire(o: { readonly texte: string; readonly langue?: string; readonly voix?: 'femme' | 'homme'; readonly vitesse?: number }): Promise<FichierRendu>;
  };
  readonly video: {
    /**
     * Un MP4 (H.264, AAC) monté sur le serveur : un plan par image (une image d'une ligne, ou ses octets), cadré pour
     * remplir, un lent rapprochement, un fondu, `texte` en bandeau (160 caractères) ; `voix` : ce que `ctx.voix.dire`
     * rend, ou `{ texte, langue, voix }` à dire. Sans `secondes`, les plans se partagent la voix (4 s sans voix).
     * 30 plans, 2 minutes, 15 Mo au plus ; 20 vidéos par jour et par agent.
     */
    monter(o: {
      readonly format?: 'vertical' | 'carre' | 'paysage'; readonly nom?: string;
      readonly plans: readonly { readonly image: ImageDUneLigne | Uint8Array | ArrayBuffer | FichierFait; readonly texte?: string; readonly secondes?: number }[];
      readonly voix?: FichierRendu | { readonly texte: string; readonly langue?: string; readonly voix?: 'femme' | 'homme'; readonly vitesse?: number } | null;
    }): Promise<FichierRendu>;
  };
  /** Une ligne du journal de l'agent, que le propriétaire lit. */
  journal(texte: string): void;
}

/** Un fichier que vavi a fait pour l'agent (une voix, une vidéo) : il se range (`ctx.fichier.joindre`) ou se joint tel quel. */
export interface FichierRendu { readonly nom: string; readonly type: string; readonly contenu: Uint8Array; readonly secondes: number }

/** Une image jointe à une ligne, montrée au modèle (6 au plus). */
export interface ImageDUneLigne { readonly table: Table; readonly id: string; readonly colonne: string }
export interface OptionsDeLIA { readonly system?: string; readonly maxTokens?: number; readonly images?: readonly ImageDUneLigne[] }

export interface EnvoiFait {
  readonly envoye: boolean;
  readonly id: string | null;
  /** Les adresses de la liste d'opposition de l'app : rien ne leur est parti. */
  readonly opposees?: readonly string[];
  /** Pendant un essai : rien n'est parti. */
  readonly simule?: true;
}

export interface FactureADecrire {
  /** Unique et dans l'ordre (« 2026-014 »). */
  readonly numero: string;
  /** « AAAA-MM-JJ ». */
  readonly date: string;
  readonly acheteur: {
    readonly nom: string; readonly siren?: string; readonly tva?: string; readonly courriel?: string;
    readonly adresse?: { readonly ligne1?: string; readonly ligne2?: string; readonly cp?: string; readonly ville?: string; readonly pays: string };
  };
  readonly lignes: readonly ({ readonly libelle: string; readonly quantite?: number; readonly taux: number } & ({ readonly prix_ht: number } | { readonly prix_ttc: number }))[];
  /** « EUR » par défaut (ou la devise de la boutique). */
  readonly devise?: string;
  /** Ce que l'acheteur a déjà payé ; le reste est dû. */
  readonly deja_paye?: number;
  /** Le régime du vendeur, s'il n'est pas dans app.json (`vente.tva`, ou son n° de TVA). */
  readonly tva?: 'assujettie' | 'franchise';
  readonly pays_du_vendeur?: string;
}

/** Un fichier fait par l'agent : son nom (« devis-014.pdf »), ses octets ; le type se déduit d'un nom en .pdf. */
export interface FichierFait { readonly nom: string; readonly type?: string; readonly contenu: Uint8Array | ArrayBuffer | string }
export interface FichierJoint { readonly nom: string; readonly type: string | null; readonly taille: number; readonly simule?: true }

export interface FichierLu {
  readonly nom: string;
  readonly type: string | null;
  /** pdf, word, powerpoint, csv, texte… ou image. */
  readonly nature: string;
  /** Le texte lu ; `null` pour une image (à passer à `ctx.ia` par `images`). */
  readonly texte: string | null;
  readonly image: boolean;
}

/** Un outil d'un serveur MCP branché comme connecteur. */
export interface OutilMcp { readonly nom: string; readonly description: string; readonly schema: unknown; readonly lecture: boolean }
/** Ce que rend un outil d'un serveur MCP ; `simule` : un essai ne l'a pas appelé. */
export interface ResultatMcp { readonly erreur: boolean; readonly texte: string; readonly donnees?: unknown; readonly simule?: true }

export interface ReponseDUnConnecteur {
  /** Le service a répondu 2xx. */
  readonly ok: boolean;
  readonly statut: number;
  /** Le corps lu en JSON, quand il en est. */
  readonly donnees?: any;
  readonly corps: string;
  /** Pendant un essai : l'écriture n'est pas partie. */
  readonly simule?: true;
}

/** La ligne à changer quand le propriétaire envoie un message préparé. */
export interface Apres { readonly table: Table; readonly id: string; readonly valeurs: Readonly<Record<string, string | number | boolean | null>> }
/** Un message préparé : il attend le propriétaire dans la console (« À valider ») ; pendant un essai, rien n'est rangé. */
export interface MessagePrepare { readonly a_valider: true; readonly id: string | null; readonly simule?: true }

/** Un agent : ce qu'il rend (une phrase) est dit à qui l'a lancé et inscrit au journal. */
export type Agent = (ctx: ContexteDAgent) => Promise<string | void>;
