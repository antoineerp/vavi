/**
 * LES CERTIFICATS DES DOMAINES, PAR CADDY (OVH, 02/12) — remplace l'émission chez Fly (`./les-certificats`) quand vavi
 * est servi derrière Caddy (`VAVI_CERTIFICATS=caddy`). Caddy émet le certificat d'un hôte à sa première visite, s'il
 * est demandé dans `vavi_domaines` (`/api/domaines/autorise`, son `on_demand_tls.ask`). Ce qui PROUVE que la personne
 * tient le domaine reste le même : son adresse répond en HTTPS, avec un vrai certificat, par vavi
 * (`/api/domaines/preuve`). Ne lève pas : `lu: false` dit pourquoi.
 */
import { lookup } from 'node:dns/promises';
import type { EtatDuCertificat } from './le-domaine';

export const CHEMIN_DE_LA_PREUVE = '/api/domaines/preuve';

export interface Caddy {
  /** L'hôte vers lequel le CNAME du domaine pointe (il mène au serveur de vavi). */
  readonly cible: string;
  readonly appeler?: typeof fetch;
  readonly resoudre?: (hote: string) => Promise<readonly string[]>;
}

/** Ce que la preuve répond, à l'hôte qui l'appelle. PURE. */
export const laPreuve = (hote: string | null) => ({ vavi: true, hote: (hote ?? '').toLowerCase().split(':')[0] });

const lesAdresses = async (hote: string): Promise<readonly string[]> => (await lookup(hote, { all: true })).map((a) => a.address);

/** Actif : l'hôte répond la preuve en HTTPS. Sinon : le DNS mène-t-il déjà au serveur (certificat en cours) ou pas encore. */
export async function lEtatParCaddy(c: Caddy, hote: string): Promise<{ readonly lu: true; readonly valeur: EtatDuCertificat }> {
  try {
    const r = await (c.appeler ?? fetch)(`https://${hote}${CHEMIN_DE_LA_PREUVE}`, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (r.ok) {
      const j = (await r.json().catch(() => null)) as { vavi?: unknown; hote?: unknown } | null;
      if (j?.vavi === true && j.hote === hote) return { lu: true, valeur: 'actif' };
    }
  } catch { /* pas de réponse en HTTPS : on regarde le DNS */ }
  const resoudre = c.resoudre ?? lesAdresses;
  const [ici, cible] = await Promise.all([resoudre(hote).catch((): readonly string[] => []), resoudre(c.cible).catch((): readonly string[] => [])]);
  return { lu: true, valeur: ici.some((a) => cible.includes(a)) ? 'dns_vu' : 'en_attente' };
}

/** Caddy choisi par `VAVI_CERTIFICATS=caddy` ; la cible : `VAVI_CIBLE_DNS`, sinon l'hôte de la console. */
export function caddyDeLEnvironnement(env: Readonly<Record<string, string | undefined>>, hoteDeLaConsole: string): Caddy | null {
  if (env.VAVI_CERTIFICATS?.trim().toLowerCase() !== 'caddy') return null;
  return { cible: env.VAVI_CIBLE_DNS?.trim().toLowerCase() || hoteDeLaConsole };
}
