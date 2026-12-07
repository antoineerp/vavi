/**
 * L'ESPACE DU CLIENT (Antoine, 30/11 : « le client du freelance ne doit pas avoir accès à toute la console ni à tous les
 * paramètres, juste à la partie qui le concerne ; il ne devrait même pas savoir que le site a été développé avec Claude »)
 * — l'administration d'un site, à SON adresse suivie de `/manage` : la personne invitée au projet (`les-invites.ts`) y
 * entre par un lien reçu par courriel, et n'y voit que les écrans que le propriétaire lui a ouverts. Ce qu'il remplace :
 * l'invité qui se connectait à la console de vavi (www.vavi.dev), à son nom et à sa page de connexion.
 *
 * La session est À PART de celle de la console : un jeton signé par vavi, pour CE projet et CETTE adresse, dans un cookie
 * `HttpOnly` posé à l'hôte du site. Le code de l'app, servi à la même origine, ne le lit pas ; et la session
 * de la console, posée à l'hôte de vavi, n'y est jamais.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { lAppDeLHote, type DomainesActifs } from '@/lib/publication/les-adresses-des-apps';

export { ECRANS_DE_L_ESPACE, lEcranDeLEspace, leCheminDeLEspace, type EcranDeLEspace } from '@/lib/publication/les-adresses-des-apps';

/** L'adresse de l'espace, à l'hôte du site. */
export const ADRESSE_DE_L_ESPACE = '/manage';
export const COOKIE_DE_L_ESPACE = 'espace';
/** Un lien reçu par courriel ouvre l'espace pendant une heure ; la session dure 30 jours. */
export const DUREE_DU_LIEN_S = 3600;
export const DUREE_DE_LA_SESSION_S = 30 * 24 * 3600;

type Sorte = 'lien' | 'session';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** La clé de l'espace, dérivée de celle des jetons ; `null` : vavi n'a pas sa clé (l'espace ne s'ouvre pas, c'est dit). */
export function laCleDeLEspace(env: Readonly<Record<string, string | undefined>> = process.env): Buffer | null {
  const brute = env.VAVI_CLE_DES_JETONS?.trim();
  if (!brute) return null;
  const cle = Buffer.from(brute, 'base64');
  return cle.length === 32 ? createHmac('sha256', cle).update('espace-du-client').digest() : null;
}

const signature = (cle: Buffer, sorte: Sorte, corps: string): string => createHmac('sha256', cle).update(`${sorte}.${corps}`).digest('base64url');

/** PURE — un jeton pour ce projet et cette adresse, jusqu'à `expire` (secondes). Le lien et la session ne s'échangent pas. */
export function leJeton(cle: Buffer, sorte: Sorte, o: { readonly projet: string; readonly courriel: string; readonly expire: number }): string {
  const corps = Buffer.from(JSON.stringify({ p: o.projet, c: o.courriel, e: o.expire }), 'utf8').toString('base64url');
  return `${corps}.${signature(cle, sorte, corps)}`;
}

/** PURE — le projet et l'adresse d'un jeton de cette sorte, signé et pas expiré ; sinon `null`. */
export function leJetonLu(cle: Buffer, sorte: Sorte, jeton: unknown, maintenantS: number): { readonly projet: string; readonly courriel: string } | null {
  if (typeof jeton !== 'string' || jeton.length > 2000) return null;
  const [corps, sig, ...reste] = jeton.split('.');
  if (!corps || !sig || reste.length > 0) return null;
  const attendue = Buffer.from(signature(cle, sorte, corps)), recue = Buffer.from(sig);
  if (attendue.length !== recue.length || !timingSafeEqual(attendue, recue)) return null;
  try {
    const v = JSON.parse(Buffer.from(corps, 'base64url').toString('utf8')) as { p?: unknown; c?: unknown; e?: unknown };
    if (typeof v.p !== 'string' || !UUID.test(v.p) || typeof v.c !== 'string' || typeof v.e !== 'number' || v.e < maintenantS) return null;
    return { projet: v.p, courriel: v.c };
  } catch { return null; }
}

/** PURE — le projet dont cet hôte sert le site (ou l'aperçu) : à son domaine à soi, ou sous le domaine des apps ; sinon `null`. */
export function leProjetDeLHote(hote: string | null, domaine: string | null, domaines: DomainesActifs): string | null {
  const h = (hote ?? '').toLowerCase().split(':')[0]!;
  const branche = domaines.parHote.get(h);
  if (branche && UUID.test(branche)) return branche;
  return lAppDeLHote(h, domaine, domaines.parNom)?.projet ?? null;
}

/**
 * PURE — les mots d'un écran de la console, dits dans l'espace du client : ni vavi ni Claude (Antoine, 30/11 : « le client
 * final ne devrait même pas savoir que le site a été développé avec Claude »). Claude, qui construit, devient `qui` (l'agence,
 * ou « votre prestataire ») ; vavi, le service. Claude nommé parmi les assistants IA qui lisent le site reste un assistant.
 */
export function sansLaPlateforme<T>(valeur: T, qui: string, langue: 'fr' | 'en'): T {
  const service = langue === 'fr' ? 'le service' : 'the service';
  const mot = (s: string): string => s
    .replace(/ChatGPT, Claude/g, 'ChatGPT, \u0000')
    .replace(/\bClaude\b/g, qui)
    .replace(/\u0000/g, 'Claude')
    .replace(/\bVavi\b/g, service.charAt(0).toUpperCase() + service.slice(1))
    .replace(/\bvavi\b/g, service);
  const tout = (v: unknown): unknown => (typeof v === 'string' ? mot(v) : typeof v === 'function' ? v
    : Array.isArray(v) ? v.map(tout) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, tout(x)])) : v);
  return tout(valeur) as T;
}

/**
 * PURE — l'app a-t-elle des écrans derrière un compte (une page de `src/pages/` dont l'accès n'est pas `PUBLIC`) ? Alors
 * l'espace mène aussi à sa porte (`/connexion`), pour ces écrans-là ; sinon il n'en dit rien.
 */
export const desEcransDerriereUnCompte = (fichiers: ReadonlyMap<string, string>): boolean =>
  [...fichiers].some(([chemin, source]) => /^src\/pages\/.+\.tsx$/.test(chemin) && !/\/404\.tsx$/.test(chemin)
    && /export\s+const\s+acces\b/.test(source) && !/export\s+const\s+acces\s*(?::[^=]+)?=\s*PUBLIC\b/.test(source));
