/**
 * L'AUTORISATION DE CLAUDE SUR UN COMPTE — ce que la page « Autoriser » envoie, relu ici : le client inscrit et son
 * adresse de retour, le défi PKCE (S256 seul), la RESSOURCE (le serveur MCP de vavi, rien d'autre), la personne (sa
 * session vavi, vérifiée). Tout est vérifié AVANT qu'un code ne soit écrit. PUR à sa dépendance près.
 *
 * Repris de constructor-v13@5bb786e : lib/mcp/l-autorisation.ts, sans l'app : le constructeur agit sur le compte.
 */
import { ecrireUnCode, lireUnClient, type Issue } from './les-jetons';
import { adresseDeLaPlateforme, adresseMcp } from './l-adresse';
import { estUneAttache, lAttacheDeLAdresse, type Branchements } from './la-portee';

export interface DependancesDeLAutorisation {
  /** Le compte de cette session vavi ; `null` : pas de session. */
  compteDeLaSession(jeton: string): Promise<string | null>;
  /** Les branchements liés à un projet (06/12) ; absents, seul l'accès à tout le compte s'accorde. */
  branchements?: Pick<Branchements, 'lire' | 'creer'> & Partial<Pick<Branchements, 'creerPourUnInvite'>>;
  /** L'adresse de ce compte (22/12) : un projet partagé avec elle, droit `claude`, se choisit aussi ; absente : ses projets seuls. */
  courrielDuCompte?(compte: string): Promise<string | null>;
}

const pasLu = <T = never>(pourquoi: string): Issue<T> => ({ lu: false, pourquoi });

/** PURE — la ressource demandée est-elle le serveur MCP de vavi, ou l'adresse d'un de ses branchements liés ? (une barre finale près) */
export const estLaRessource = (resource: unknown, base = adresseDeLaPlateforme()): boolean =>
  (typeof resource === 'string' && resource.replace(/\/+$/, '') === adresseMcp(base)) || lAttacheDeLAdresse(resource, base) !== null;

/**
 * Le branchement que porte l'accord : celui que nomme l'adresse du connecteur (il doit être à ce compte), sinon le choix
 * fait sur la page (`portee` : `tous`, `nouveau`, ou l'id d'un projet du compte ; un branchement est alors créé).
 */
async function lAttache(o: Record<string, unknown>, compte: string, d: DependancesDeLAutorisation, base: string): Promise<Issue<string | null>> {
  const parLAdresse = lAttacheDeLAdresse(o.resource, base);
  if (parLAdresse) {
    if (!d.branchements) return pasLu('ce branchement n’est pas disponible');
    const b = await d.branchements.lire(parLAdresse);
    if (!b.lu) return pasLu('vavi n’a pas pu lire ce branchement ; réessayez');
    if (!b.valeur || b.valeur.compte !== compte) return pasLu('ce branchement n’existe plus ou n’est pas à ce compte : créez-en un depuis « Mes projets »');
    return { lu: true, valeur: parLAdresse };
  }
  if (o.portee === undefined || o.portee === 'tous') return { lu: true, valeur: null };
  if (o.portee !== 'nouveau' && !estUneAttache(o.portee)) return pasLu('choix du projet illisible');
  if (!d.branchements) return pasLu('ce branchement n’est pas disponible');
  const c = await d.branchements.creer(compte, o.portee === 'nouveau' ? null : o.portee);
  if (c.lu) return c;
  // Un projet partagé avec cette adresse, où le propriétaire a coché « Modifier l'app avec son propre Claude » (22/12).
  if (c.pourquoi === 'projet inconnu' && o.portee !== 'nouveau' && d.branchements.creerPourUnInvite && d.courrielDuCompte) {
    const courriel = await d.courrielDuCompte(compte);
    const i = courriel ? await d.branchements.creerPourUnInvite(compte, courriel, o.portee) : null;
    if (i?.lu) return i;
  }
  return pasLu(c.pourquoi === 'projet inconnu' ? 'ce projet n’est pas à ce compte, ou son propriétaire ne l’a pas ouvert à votre Claude' : 'vavi n’a pas pu créer ce branchement ; réessayez');
}

export async function autoriser(corps: unknown, d: DependancesDeLAutorisation, maintenant = Date.now(), base = adresseDeLaPlateforme()): Promise<Issue<{ redirection: string; compte: string }>> {
  const o = (corps && typeof corps === 'object' ? corps : {}) as Record<string, unknown>;
  const client = lireUnClient(o.client_id, maintenant);
  if (!client.lu) return pasLu('assistant inconnu (client_id)');
  const redirection = typeof o.redirect_uri === 'string' ? o.redirect_uri : '';
  if (!client.valeur.redirections.includes(redirection)) return pasLu('adresse de retour non inscrite pour cet assistant');
  if (o.code_challenge_method !== 'S256' || typeof o.code_challenge !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(o.code_challenge)) {
    return pasLu('défi PKCE S256 exigé');
  }
  if (o.resource !== undefined && !estLaRessource(o.resource, base)) return pasLu('la ressource demandée n’est pas le serveur MCP de vavi');
  const compte = typeof o.jeton === 'string' && o.jeton ? await d.compteDeLaSession(o.jeton) : null;
  if (!compte) return pasLu('connectez-vous avec votre compte vavi');
  const attache = await lAttache(o, compte, d, base);
  if (!attache.lu) return attache;
  const code = ecrireUnCode({ client: String(o.client_id), redirection, compte, defi: o.code_challenge, ...(attache.valeur ? { attache: attache.valeur } : {}) }, maintenant);
  const u = new URL(redirection);
  u.searchParams.set('code', code);
  if (typeof o.state === 'string' && o.state) u.searchParams.set('state', o.state);
  u.searchParams.set('iss', base);
  return { lu: true, valeur: { redirection: u.toString(), compte } };
}
