/**
 * LES CALENDRIERS D'UNE APP — ce qu'une table à période `exclusive` (une location, une salle, un rendez-vous) échange avec
 * les autres plateformes où le même bien est proposé (Airbnb, Booking, Abritel, Google Agenda…), par iCal :
 *
 *   SERVIR : vavi sert les périodes prises de la table (les siennes et celles lues ailleurs) à une adresse secrète, que le
 *            propriétaire colle dans chaque plateforme. Sans nom ni donnée de personne : « Réservé », des dates.
 *   LIRE   : le propriétaire colle dans la console l'adresse iCal de chaque plateforme ; vavi la relit toutes les
 *            15 minutes, et juste avant chaque paiement, et la BASE refuse une réservation sur une période prise
 *            ailleurs (`<table>_occupe`, 23P01).
 *
 * Un calendrier lu est UN secret du projet (`CALENDRIER_<8 hex>`), scellé comme les autres : son adresse porte le jeton
 * de la plateforme. Un calendrier illisible ne libère rien : ses périodes d'avant restent, et l'échec est dit.
 * L'adresse servie se signe (HMAC, clé des jetons de vavi) : elle ne se devine pas, et ne dit rien d'autre que des dates.
 *
 * Neuf dans vavi (Antoine, 28/11 : « dès qu'il y a une réservation sur une des plateformes, mon appartement ne doit plus
 * apparaître comme disponible sur aucune »). Remplace, pour la fonction `agenda`, « une synchronisation avec un
 * calendrier extérieur attend vavi ».
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { lireLeCalendrier, type Issue, type PeriodeLue } from './le-format-ical';

export const PREFIXE_DU_CALENDRIER = 'CALENDRIER_';
export const RELEVE_TOUTES_LES_MINUTES = 15;
/** Avant un paiement : un calendrier lu il y a moins que cela n'est pas relu. */
export const FRAIS_AVANT_UN_PAIEMENT_MS = 2 * 60_000;

export interface CalendrierLu {
  /** Son secret : `CALENDRIER_<8 hex>`. */
  readonly nom: string;
  /** Ce que le propriétaire lit : « Airbnb », « Booking ». */
  readonly libelle: string;
  readonly table: string;
  /** La ressource de la table qu'il occupe (l'identifiant d'un logement) ; `null` : toute la table. */
  readonly ressource: string | null;
  readonly adresse: string;
}

const IDENTIFIANT = /^[a-z][a-z0-9_]{0,62}$/;
export const estUnCalendrier = (secret: string): boolean => /^CALENDRIER_[0-9A-F]{8}$/.test(secret);
export const unNomDeCalendrier = (): string => `${PREFIXE_DU_CALENDRIER}${randomBytes(4).toString('hex').toUpperCase()}`;

/** Ce que le propriétaire colle, relu. Une adresse `webcal://` est une adresse https. PUR. */
export function lireUnCalendrier(brut: { readonly libelle?: unknown; readonly table?: unknown; readonly ressource?: unknown; readonly adresse?: unknown },
  tables: readonly { readonly nom: string; readonly exclusive: boolean; readonly ressource: boolean }[], nom: string): Issue<CalendrierLu> {
  const libelle = typeof brut.libelle === 'string' ? brut.libelle.trim().slice(0, 60) : '';
  const table = typeof brut.table === 'string' ? brut.table.trim() : '';
  const ressource = typeof brut.ressource === 'string' && brut.ressource.trim() ? brut.ressource.trim().slice(0, 200) : null;
  const adresse = typeof brut.adresse === 'string' ? brut.adresse.trim().replace(/^webcal:\/\//i, 'https://') : '';
  const t = tables.find((x) => x.nom === table);
  if (!libelle) return { lu: false, pourquoi: 'nommez ce calendrier (Airbnb, Booking…)' };
  if (!IDENTIFIANT.test(table) || !t?.exclusive) return { lu: false, pourquoi: 'choisissez une table dont les périodes ne se chevauchent pas' };
  let url: URL;
  try { url = new URL(adresse); } catch { return { lu: false, pourquoi: 'collez l’adresse iCal (https://…ics) que la plateforme donne pour exporter son calendrier' }; }
  if (url.protocol !== 'https:' || adresse.length > 2000) return { lu: false, pourquoi: 'l’adresse commence par https:// ou webcal://' };
  return { lu: true, valeur: { nom, libelle, table, ressource: t.ressource ? ressource : null, adresse: url.toString() } };
}

export const enSecret = (c: CalendrierLu): string => JSON.stringify({ libelle: c.libelle, table: c.table, ressource: c.ressource, adresse: c.adresse });
export function duSecret(nom: string, texte: string): CalendrierLu | null {
  try {
    const o = JSON.parse(texte) as Record<string, unknown>;
    if (typeof o.libelle !== 'string' || typeof o.table !== 'string' || typeof o.adresse !== 'string') return null;
    return { nom, libelle: o.libelle, table: o.table, ressource: typeof o.ressource === 'string' ? o.ressource : null, adresse: o.adresse };
  } catch { return null; }
}

/* ── L'ADRESSE SERVIE ────────────────────────────────────────────────── */

const leSigne = (cle: Buffer, projet: string, table: string, ressource: string | null): string =>
  createHmac('sha256', cle).update(`calendrier:${projet}:${table}:${ressource ?? ''}`).digest('base64url').slice(0, 32);

/** Le chemin de l'adresse servie : `/api/calendrier/<projet>/<table>[~<ressource>]/<signe>.ics`. PUR. */
export function cheminDuFlux(cle: Buffer, projet: string, table: string, ressource: string | null): string {
  return `/api/calendrier/${projet}/${table}${ressource ? `~${encodeURIComponent(ressource)}` : ''}/${leSigne(cle, projet, table, ressource)}.ics`;
}

/** La cible d'une adresse servie, si son signe est le bon. PUR. */
export function lireLeFlux(cle: Buffer, projet: string, cible: string, signe: string): { readonly table: string; readonly ressource: string | null } | null {
  const [table, brute] = cible.split('~', 2) as [string, string | undefined];
  if (!IDENTIFIANT.test(table)) return null;
  let ressource: string | null = null;
  try { ressource = brute ? decodeURIComponent(brute) : null; } catch { return null; }
  const attendu = Buffer.from(leSigne(cle, projet, table, ressource));
  const recu = Buffer.from(signe.replace(/\.ics$/, ''));
  return attendu.length === recu.length && timingSafeEqual(attendu, recu) ? { table, ressource } : null;
}

/* ── LE RELEVÉ ───────────────────────────────────────────────────────── */

export interface DependancesDuReleve {
  /** Le texte à l'adresse, par la porte de sortie ; une raison sinon. */
  lire(adresse: string): Promise<Issue<string>>;
  /** Remplace, en base, les périodes de ce calendrier (`<table>_externes`). */
  remplacer(c: CalendrierLu, periodes: readonly PeriodeLue[]): Promise<Issue<number>>;
}

/** Relit un calendrier et en pose les périodes en base. Un calendrier illisible ne touche à rien. */
export async function releverUnCalendrier(c: CalendrierLu, d: DependancesDuReleve): Promise<Issue<number>> {
  const t = await d.lire(c.adresse);
  if (!t.lu) return { lu: false, pourquoi: `${c.libelle} : ${t.pourquoi}` };
  const p = lireLeCalendrier(t.valeur);
  if (!p.lu) return { lu: false, pourquoi: `${c.libelle} : ${p.pourquoi}` };
  const r = await d.remplacer(c, p.valeur);
  return r.lu ? r : { lu: false, pourquoi: `${c.libelle} : ${r.pourquoi}` };
}
