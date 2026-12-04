/**
 * Le client Supabase de l'app, unique. `null` quand aucune base n'est branchée : l'app s'affiche quand même.
 *
 * UN RÔLE À LA FOIS : un compte qui porte plusieurs rôles (le propriétaire les porte tous) entre sous un seul, le sien
 * (`roleParDefaut`), et passe à un autre par « Essayer en tant que », sans recharger la page. Le choix vit dans l'onglet ; chaque appel à la base
 * le porte (`x-vavi-essai`), et la base ne fait que retirer les autres rôles du compte (`role_essaye`, `la-base.ts`) :
 * elle n'en donne jamais un qu'il n'a pas. Ce qu'il remplace : tous les rôles à la fois par défaut, qui mêlaient dans un
 * même menu les écrans de l'équipe et ceux de la personne servie.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY, SCHEMA, BASE_BRANCHEE } from './env';
import { jetonValable } from './comptes';

const CLE_DE_L_ESSAI = `vavi-essai-${SCHEMA ?? ''}`;
/** Le choix « tous mes rôles », gardé pour qu'il ne redevienne pas un seul rôle à la lecture suivante. */
const TOUS = '*';

/**
 * Le choix de l'onglet, tenu EN MÉMOIRE ; le stockage de l'onglet n'en est que la copie, qui le fait survivre à un
 * rechargement quand le navigateur la permet. INCIDENT 28/11 (maquette d'app métier, vue de vavi dans Claude) : dans un
 * cadre intégré (sandbox), le stockage est refusé ; « Revenir à tous mes rôles » rechargeait la page, qui perdait alors
 * son rôle ET sa session (gardée en mémoire faute de stockage, `comptes.ts`). Ce qu'il remplace (interdit 9) : le
 * stockage seul comme source, et `location.reload()` à chaque changement de rôle.
 */
const lireLeStockage = (): string | null => {
  try { return typeof window === 'undefined' ? null : window.sessionStorage.getItem(CLE_DE_L_ESSAI); } catch { return null; }
};
let choix: string | null = lireLeStockage();
/**
 * Le choix vient-il de la personne (« Essayer en tant que ») ? Le rôle d'entrée (`roleParDefaut`) et le passage
 * automatique vers le rôle qui ouvre un écran (`EcranDUnAutreRole`) ne le sont pas : en ligne, ils ne s'affichent pas.
 */
const CLE_DU_CHOIX_FAIT = `${CLE_DE_L_ESSAI}-choisi`;
let choisiParLaPersonne: boolean = (() => {
  try { return typeof window !== 'undefined' && window.sessionStorage.getItem(CLE_DU_CHOIX_FAIT) === 'oui'; } catch { return false; }
})();
let generation = 0;
const abonnes = new Set<() => void>();
const garder = (c: string): void => {
  choix = c;
  try { window.sessionStorage.setItem(CLE_DE_L_ESSAI, c); } catch { /* sans stockage, le choix vit en mémoire, le temps de l'onglet */ }
};

/** Le rôle sous lequel cet onglet voit l'app, ou `null` : tous les rôles du compte. */
export function roleEssaye(): string | null {
  return choix === TOUS ? null : choix;
}

/** Le rôle essayé a-t-il été choisi par la personne elle-même (et non posé à l'entrée ou en suivant un écran) ? */
export const roleChoisiParLaPersonne = (): boolean => choisiParLaPersonne && roleEssaye() !== null;

/** Le nombre de changements de rôle de l'onglet : la coquille (`App.tsx`) remonte l'app à chacun, lue à neuf. */
export const generationDeLEssai = (): number => generation;

/** Écoute les changements de rôle de l'onglet ; rend de quoi cesser d'écouter. */
export function surLEssai(f: () => void): () => void { abonnes.add(f); return () => { abonnes.delete(f); }; }

/**
 * Essayer l'app en tant que ce rôle (`null` : tous les rôles du compte), choisi par la personne ou suivi par le cadre
 * (`EcranDUnAutreRole`). Sans recharger la page : l'app est remontée et
 * relue sous ce rôle (les lectures vidées, `donnees.tsx`), la session gardée.
 */
export function essayerEnTantQue(role: string | null, par: 'la-personne' | 'le-cadre' = 'la-personne'): void {
  garder(role ?? TOUS);
  choisiParLaPersonne = par === 'la-personne';
  try { window.sessionStorage.setItem(CLE_DU_CHOIX_FAIT, choisiParLaPersonne ? 'oui' : 'non'); } catch { /* en mémoire seulement */ }
  generation += 1;
  for (const f of abonnes) f();
}

/**
 * Le rôle sous lequel un compte de plusieurs rôles entre, quand l'onglet n'en a pas choisi : celui que donne la
 * propriété de l'app s'il le porte, sinon le premier qu'il porte dans l'ordre d'app.json. Gardé dans l'onglet ; `null`
 * pour un compte d'un seul rôle, ou quand un choix est déjà fait.
 */
export function roleParDefaut(roles: readonly string[], declares: readonly { readonly nom: string; readonly obtenu: string }[]): string | null {
  if (roles.length < 2 || choix !== null) return null;
  const portes = declares.filter((r) => roles.includes(r.nom));
  const role = (portes.find((r) => r.obtenu === 'proprietaire') ?? portes[0])?.nom ?? null;
  if (role) garder(role);
  return role;
}

const avecLEssai: typeof fetch = (entree, init) => {
  const role = roleEssaye();
  if (!role) return fetch(entree, init);
  const entetes = new Headers(init?.headers);
  entetes.set('x-vavi-essai', role);
  return fetch(entree, { ...init, headers: entetes });
};

export const supabase: SupabaseClient | null = BASE_BRANCHEE
  ? createClient(SUPABASE_URL as string, SUPABASE_ANON_KEY as string, {
      // La session est celle du compte de l'app, tenu par vavi (`comptes.ts`) : la base lit son jeton, jamais `supabase.auth`.
      accessToken: async () => (await jetonValable()) ?? null,
      global: { fetch: avecLEssai },
    })
  : null;

export const schema: string | null = SCHEMA;
