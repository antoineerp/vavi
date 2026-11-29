/**
 * Ce que la plateforme fait pour l'app, quand une page l'appelle : demander à l'IA, envoyer un courriel ou un SMS, composer un PDF, lire un
 * fichier, trouver un lieu, chercher dans des textes, appeler un logiciel branché, lire un agenda, calculer le ciel,
 * ranger un document au coffre de l'organisation, lire les photos de l'appareil, en monter un film.
 * `capacites` n'offre que les fonctions qu'app.json déclare : en appeler une autre ne compile pas. Rien ici ne porte de
 * clé ni de fournisseur : la plateforme les tient. Chaque appel rend la donnée, ou un refus qui dit pourquoi et le geste
 * qui le lève ; jamais un succès simulé.
 */
import type { CapaciteDeclaree } from '../donnees/types';
import { COFFRE } from './coffre';
import { film } from './film';
import { photos } from './photos';
import { appelerLaPlateforme, recevoirDeLaPlateforme } from './plateforme';
import type { Resultat } from './resultat';
import { leDocument, type DocumentDeLApp } from './document';

export { html, type HtmlSur } from './html';
export type { DocumentDeLApp, SectionDuDocument } from './document';

const lu = <A, B>(r: Resultat<A>, f: (a: A) => B): Resultat<B> => (r.forme === 'refus' ? r : { forme: 'donnee', donnee: f(r.donnee) });

export interface Lieu { readonly libelle: string; readonly latitude: number; readonly longitude: number; readonly fuseau: string | null }
/** Une entreprise du registre public, avec sa fiche publique (`fiche`) : la source à montrer. */
export interface Entreprise {
  readonly siren: string; readonly nom: string; readonly activite: string | null; readonly adresse: string | null; readonly codePostal: string | null;
  readonly ville: string | null; readonly effectif: string | null; readonly creeeLe: string | null;
  readonly dirigeants: readonly { readonly nom: string; readonly qualite: string | null }[]; readonly fiche: string;
}
export interface CriteresDEntreprises {
  /** Des mots du nom ou de l'activité. */
  readonly texte?: string;
  /** Le code d'activité (NAF), comme « 56.10A ». */
  readonly activite?: string;
  readonly codePostal?: string;
  readonly departement?: string;
  /** Le nombre de salariés, bornes comprises. */
  readonly effectif?: { readonly min?: number; readonly max?: number };
  readonly page?: number;
}
export interface Passage { readonly texte: string; readonly score: number | null; readonly source: string | null }
export interface AgendaLu {
  /** Les créneaux occupés qui touchent la période, triés, en ISO. */
  readonly occupe: readonly { readonly debut: string; readonly fin: string }[];
  /** Les journées entières occupées (AAAA-MM-JJ). */
  readonly journees: readonly string[];
  /** Les événements que la lecture n'a pas pu placer : à dire à l'écran. */
  readonly ignores: number;
}
export interface CielDUneDate {
  readonly instant: string;
  /** `double` ou `inexistante` : l'heure du lieu était ambiguë ce jour-là (changement d'heure), à dire à l'écran. */
  readonly ambiguite: 'double' | 'inexistante' | null;
  /** Longitudes en degrés ; `retrograde` vrai quand l'astre recule. */
  readonly astres: readonly { readonly corps: string; readonly longitude: number; readonly vitesse: number; readonly retrograde: boolean }[];
  readonly ascendant: number;
  readonly milieuDuCiel: number;
  readonly maisons: { readonly systeme: string; readonly cuspides: readonly number[] };
}

const TOUTES = {
  ia: {
    /** La réponse du modèle, en texte, sur la clé Anthropic du propriétaire ; sans clé posée, un refus le dit. */
    completer: async (o: { readonly prompt: string; readonly system?: string; readonly maxTokens?: number; readonly images?: readonly string[] }) =>
      lu(await appelerLaPlateforme<{ readonly text: string }>('ai/<projet>/complete', o), (d) => d.text),
    /**
     * Une DONNÉE à la forme d'un JSON Schema d'objet (`schema`), jamais de la prose à relire. `images` : au plus 6 photos
     * en `data:`, réduites. Pour enregistrer une ligne proposée, `<ProposerParLIA>` (`@/briques/IA`).
     */
    structurer: async <T extends Record<string, unknown>>(o: { readonly prompt: string; readonly schema: Record<string, unknown>; readonly description?: string; readonly system?: string; readonly maxTokens?: number; readonly images?: readonly string[] }) =>
      lu(await appelerLaPlateforme<{ readonly data: T }>('ai/<projet>/complete', o), (d) => d.data),
  },
  courriel: {
    /**
     * Envoie un message par l'expéditeur du propriétaire ; sans expéditeur configuré, un refus le dit. Un message qui
     * n'est pas un `service` rendu (une confirmation, une réponse à la personne qui écrit) est du démarchage : vavi
     * l'envoie à chacun avec son lien « ne plus recevoir », et jamais à une adresse qui l'a demandé (`opposees`).
     */
    envoyer: (o: { readonly a: string | readonly string[]; readonly sujet: string; readonly texte: string; readonly service?: boolean }) =>
      appelerLaPlateforme<{ readonly id?: string; readonly opposees?: readonly string[] }>('mail/<projet>/send', { to: o.a, subject: o.sujet, text: o.texte, service: o.service === true }),
  },
  pdf: {
    /**
     * Compose en PDF un document de l'app : sa couverture et ses sections, mis en page à sa direction (`./document`) ; la
     * page n'en écrit que le contenu. Le fichier revient, à proposer au téléchargement. Rien n'est gardé.
     */
    generer: (d: DocumentDeLApp) =>
      recevoirDeLaPlateforme('doc/<projet>/generate', { html: leDocument(d), filename: d.nom, title: d.titre, landscape: d.paysage }),
  },
  lecture: {
    /**
     * Le texte réel d'un fichier (PDF, Word .docx, PowerPoint .pptx, CSV, texte). Rien n'est gardé. Un tableur Excel se
     * lit dans la page (`read-excel-file/browser`) ; ses lignes entrent dans une table par `<Importer>`, jamais une à une.
     */
    lire: async (fichier: Blob, nom?: string) => {
      const f = new FormData();
      f.append('file', fichier, nom ?? ((fichier as File).name || 'fichier'));
      return lu(await appelerLaPlateforme<{ text: string; filename: string; entetes?: string[] }>('file/<projet>/parse', f),
        (d) => ({ texte: d.text, nom: d.filename, entetes: d.entetes ?? null }));
    },
  },
  lieu: {
    /** Une adresse saisie, cherchée quand la saisie est faite : ses lieux, avec coordonnées et fuseau ; aucun trouvé n'est pas une panne. */
    chercher: async (adresse: string) => lu(await appelerLaPlateforme<{ results?: { label: string; latitude: number; longitude: number; timezone?: string }[] }>(
      'geocode/<projet>', { query: adresse }), (d): readonly Lieu[] => (d.results ?? []).map((l) => ({ libelle: l.label, latitude: l.latitude, longitude: l.longitude, fuseau: l.timezone ?? null }))),
  },
  recherche: {
    /** Rend un texte cherchable ; `ligne` : la ligne qui le porte, vu de qui la voit et parti avec elle. */
    indexer: async (o: { readonly texte: string; readonly titre?: string; readonly ligne?: { readonly table: string; readonly id: string } }) =>
      lu(await appelerLaPlateforme<{ chunks?: number }>('docs/<projet>/index', { text: o.texte, title: o.titre, ligne: o.ligne }), (d) => ({ morceaux: d.chunks ?? 0 })),
    /** Les passages qui répondent à la question, chacun avec sa source, pour que la page cite ce qu'elle affirme. */
    chercher: async (o: { readonly question: string; readonly dans?: { readonly table: string; readonly ids?: readonly string[] } }) =>
      lu(await appelerLaPlateforme<{ results?: { content: string; score?: number; source?: string }[] }>('docs/<projet>/search', { query: o.question, dans: o.dans }),
        (d): readonly Passage[] => (d.results ?? []).map((p) => ({ texte: p.content, score: typeof p.score === 'number' ? p.score : null, source: p.source ?? null }))),
    /** Efface les passages d'une ligne. */
    oublier: (ligne: { readonly table: string; readonly id: string }) => appelerLaPlateforme<{ readonly oublies: number }>('docs/<projet>/forget', { ligne }),
  },
  connecteur: {
    /**
     * Relie le compte de LA PERSONNE CONNECTÉE (Gmail `gmail`, Google Agenda `agenda`, Google Sheets `sheets`) : la page
     * part vers l'accord du fournisseur, la personne confirme chez vavi, puis revient à `chemin` de l'app avec
     * `?vavi_relie=ok|annule|refuse|echec&nom=<nom>` dans l'adresse, à lire pour lui dire ce qui s'est passé.
     */
    relier: async (nom: string, o: { readonly chemin?: string } = {}) => {
      const ou = typeof window !== 'undefined' && (/^apercu-/.test(window.location.hostname) || /^\/p\//.test(window.location.pathname)) ? 'apercu' : 'en_ligne';
      const r = await appelerLaPlateforme<{ adresse: string }>('external/<projet>/comptes', { geste: 'relier', nom, chemin: o.chemin ?? window.location.pathname, ou });
      if (r.forme === 'donnee') window.location.assign(r.donnee.adresse);
      return lu(r, () => null);
    },
    /** Les comptes que la personne connectée a reliés ; `aReconnecter` : l'accès a été retiré, `relier` à nouveau. */
    relies: async () => lu(await appelerLaPlateforme<{ relies: { nom: string; compte: string | null; a_relier_a_nouveau: boolean }[] }>('external/<projet>/comptes', { geste: 'relies' }),
      (d) => d.relies.map((x) => ({ nom: x.nom, compte: x.compte, aReconnecter: x.a_relier_a_nouveau }))),
    /** Retire le compte relié de la personne connectée. */
    retirer: (nom: string) => appelerLaPlateforme<{ readonly retire: string }>('external/<projet>/comptes', { geste: 'retirer', nom }),
    /**
     * Le logiciel que le propriétaire a branché, par son nom ; sa clé reste à la plateforme. Un compte que chaque personne
     * relie (gmail…) est celui de la personne connectée ; elle ne l'a pas relié : un refus 409 `compte à relier`.
     */
    appeler: async <T = unknown>(nom: string, o: { readonly chemin?: string; readonly methode?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; readonly corps?: unknown } = {}) =>
      lu(await appelerLaPlateforme<{ statut: number; donnees?: T; corps: string }>('external/<projet>/call', { cible: nom, chemin: o.chemin, methode: o.methode, requete: o.corps }),
        (d) => ({ statut: d.statut, donnees: d.donnees ?? null, texte: d.corps })),
  },
  sms: {
    /** Envoie un SMS au numéro donné, au format international, par le compte d'opérateur du propriétaire. */
    envoyer: (o: { readonly a: string; readonly texte: string; readonly service?: boolean }) => appelerLaPlateforme<{ readonly sid?: string }>('sms/<projet>/send', { to: o.a, body: o.texte, service: o.service === true }),
  },
  telephone: {
    /** Le numéro qui répond pour l'app, au format international, à montrer pour être appelé ; aucun branché, un refus le dit. */
    numero: () => appelerLaPlateforme<{ readonly numero: string }>('telephone/<projet>/numero', {}),
  },
  agenda: {
    /** Ce qui est occupé entre `du` et `au` (ISO) dans l'agenda que le propriétaire a branché ; aucun branché, un refus le dit. */
    occupe: (o: { readonly du: string; readonly au: string }) => appelerLaPlateforme<AgendaLu>('agenda/<projet>/occupe', o),
  },
  ephemeride: {
    /** Le ciel d'une date (AAAA-MM-JJ), d'une heure (HH:MM) et d'un lieu, l'heure lue dans son fuseau (celui que `lieu` rend). */
    ciel: (o: { readonly date: string; readonly heure: string; readonly fuseau: string; readonly latitude: number; readonly longitude: number }) =>
      appelerLaPlateforme<CielDUneDate>('ephemeride/<projet>', o),
  },
  prospects: {
    /** Les entreprises en activité qui répondent aux critères, page par page, et leur source ; une page vide n'est pas une panne. */
    chercher: async (c: CriteresDEntreprises) => lu(await appelerLaPlateforme<{ entreprises: readonly Entreprise[]; total: number; page: number; pages: number; source: string }>(
      'entreprises/<projet>', c), (d) => d),
  },
  /** Le coffre de l'organisation de la personne connectée ; `<Coffre>` de `@/briques/Coffre` en est l'écran fini. */
  coffre: COFFRE,
  /** Les photos du téléphone ou de l'ordinateur, lues sur l'appareil : date, heure, position, lieu ; rien ne part. */
  phototheque: photos,
  /** Des photos montées en vidéo légendée, sur l'appareil, à enregistrer ou partager ; avec `son`, un film parlé. */
  film,
  voix: {
    /**
     * Le texte dit à voix haute par une voix du serveur de vavi (fr, en, es, it, pt ; « femme » ou « homme »), 1 500
     * caractères au plus : un MP3, à écouter (`URL.createObjectURL(audio)`), à enregistrer, ou le `son` d'un film.
     */
    dire: async (o: { readonly texte: string; readonly langue?: string; readonly voix?: 'femme' | 'homme'; readonly vitesse?: number }) =>
      lu(await recevoirDeLaPlateforme('voix/<projet>/dire', o), (d) => ({ audio: d.fichier, nom: d.nom })),
  },
};

/** Les fonctions qu'app.json déclare, et elles seules. */
export const capacites: Pick<typeof TOUTES, CapaciteDeclaree> = TOUTES;
