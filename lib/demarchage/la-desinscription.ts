/**
 * LA DÉSINSCRIPTION — le lien « ne plus recevoir » qu'un courriel d'une app porte d'office, et la forme d'une adresse dans
 * la liste d'opposition. PUR.
 *
 * Antoine (29/11) : « un vrai directeur marketing et commercial » qui fait prospecter des agents. La loi (prospection B2B :
 * un moyen simple de s'opposer dans chaque message ; RFC 8058 pour le désabonnement en un clic des messageries) ne se
 * laisse pas à la prose : vavi ajoute le lien, signé, à chaque courriel qui n'est pas un service rendu (une facture, une
 * confirmation), et la base garde l'opposition. Le lien est signé par la clé des jetons de vavi (`VAVI_CLE_DES_JETONS`),
 * dérivée pour cet usage : personne ne désinscrit l'adresse d'un autre en devinant une URL.
 *
 * Ce qu'il remplace : rien ; avant le 29/11, un courriel d'agent ne portait aucun lien et rien n'arrêtait le suivant.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export type Langue = 'fr' | 'en';
export type Canal = 'courriel' | 'telephone';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const COURRIEL = /^[^\s@<>()[\]\\,;:"]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

/** La clé des liens, dérivée de celle des jetons ; `null` : vavi n'a pas sa clé (aucun lien, donc aucun envoi de démarchage). */
export function laCleDesLiens(env: Readonly<Record<string, string | undefined>> = process.env): Buffer | null {
  const brute = env.VAVI_CLE_DES_JETONS?.trim();
  if (!brute) return null;
  const cle = Buffer.from(brute, 'base64');
  return cle.length === 32 ? createHmac('sha256', cle).update('desinscription').digest() : null;
}

/**
 * Une adresse telle que la liste la garde : un courriel en minuscules, un numéro en chiffres précédé de « + » (un 0 français
 * devient +33). `null` : ce n'est ni l'un ni l'autre.
 */
export function lAdresse(brute: unknown): { readonly adresse: string; readonly canal: Canal } | null {
  if (typeof brute !== 'string') return null;
  const v = brute.trim();
  if (v.includes('@')) return COURRIEL.test(v) && v.length <= 254 ? { adresse: v.toLowerCase(), canal: 'courriel' } : null;
  const chiffres = v.replace(/[\s.\-()]/g, '');
  const n = /^0[1-9]\d{8}$/.test(chiffres) ? `+33${chiffres.slice(1)}` : /^00\d{8,15}$/.test(chiffres) ? `+${chiffres.slice(2)}` : chiffres;
  return /^\+[1-9]\d{6,14}$/.test(n) ? { adresse: n, canal: 'telephone' } : null;
}

const signer = (cle: Buffer, projet: string, adresse: string): string =>
  createHmac('sha256', cle).update(`${projet}:${adresse}`).digest('base64url').slice(0, 32);

/** Le lien d'une adresse, pour un projet : `<plateforme>/api/desinscription?p=…&a=…&s=…`. */
export function leLien(cle: Buffer, plateforme: string, projet: string, adresse: string): string {
  const q = new URLSearchParams({ p: projet, a: Buffer.from(adresse, 'utf8').toString('base64url'), s: signer(cle, projet, adresse) });
  return `${plateforme.replace(/\/+$/, '')}/api/desinscription?${q}`;
}

/** Ce qu'un lien désigne, s'il est intact ; `null` sinon. */
export function lireLeLien(cle: Buffer, q: { readonly p?: string | null; readonly a?: string | null; readonly s?: string | null }): { readonly projet: string; readonly adresse: string } | null {
  if (!q.p || !UUID.test(q.p) || !q.a || !q.s || q.a.length > 400) return null;
  const lue = lAdresse(Buffer.from(q.a, 'base64url').toString('utf8'));
  if (!lue) return null;
  const attendu = Buffer.from(signer(cle, q.p, lue.adresse));
  const recu = Buffer.from(q.s);
  return attendu.length === recu.length && timingSafeEqual(attendu, recu) ? { projet: q.p, adresse: lue.adresse } : null;
}

/** Le pied ajouté au texte : une ligne de séparation, la phrase, le lien. */
export function lePied(langue: Langue, app: string, lien: string): string {
  return langue === 'en'
    ? `\n\n—\nYou no longer wish to receive messages from ${app}? ${lien}`
    : `\n\n—\nVous ne souhaitez plus recevoir de messages de ${app} ? ${lien}`;
}

/** Les en-têtes du désabonnement en un clic (RFC 2369, RFC 8058) : Gmail et Yahoo les exigent des expéditeurs en nombre. */
export const lesEntetes = (lien: string): Readonly<Record<string, string>> => ({
  'List-Unsubscribe': `<${lien}>`,
  'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
});

/** La langue des messages d'une app : la sienne si c'est l'anglais, sinon le français. */
export const laLangueDe = (principale: string | undefined): Langue => (principale === 'en' ? 'en' : 'fr');

/** L'adresse publique de vavi, où le lien mène (`NEXT_PUBLIC_APP_URL`, jamais devinée d'une requête). */
export const laPlateforme = (env: Readonly<Record<string, string | undefined>> = process.env): string =>
  (env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
