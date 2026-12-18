/**
 * LES CERTIFICATS DES DOMAINES — Caddy, sur le serveur OVH (`VAVI_CERTIFICATS=caddy`) : il émet le certificat (Let's
 * Encrypt) à la première visite d'un hôte demandé, rien à ajouter ni à retirer. Ne lève pas : `lu: false` dit pourquoi.
 * CE QU'IL REMPLACE (18/12, Antoine : « je ne veux plus utiliser fly.io, tout est sur OVH ») : les certificats posés par
 * l'API de Fly (repris de constructor-v13@32d18f3), retirés avec Fly.
 */
import type { EtatDuCertificat } from './le-domaine';
import { caddyDeLEnvironnement, lEtatParCaddy } from './par-caddy';

export type Issue<T> = { readonly lu: true; readonly valeur: T } | { readonly lu: false; readonly pourquoi: string };

/** Les certificats des domaines : Caddy (`VAVI_CERTIFICATS=caddy`, OVH). `null` : aucun branchement possible. */
export interface Certificats {
  readonly qui: 'caddy';
  ajouter(hote: string): Promise<Issue<true>>;
  etat(hote: string): Promise<Issue<EtatDuCertificat>>;
  retirer(hote: string): Promise<Issue<true>>;
}
export function lesCertificats(env: Readonly<Record<string, string | undefined>>, hoteDeLaConsole: string): Certificats | null {
  const caddy = caddyDeLEnvironnement(env, hoteDeLaConsole);
  if (!caddy) return null;
  const fait = async (): Promise<Issue<true>> => ({ lu: true, valeur: true });
  return { qui: 'caddy', ajouter: fait, retirer: fait, etat: (h) => lEtatParCaddy(caddy, h) };
}
