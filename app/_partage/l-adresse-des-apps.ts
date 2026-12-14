/** Où une app est servie (`lib/publication/les-adresses-des-apps.ts`), d'après la configuration de ce serveur. */
import { adresseDeLaPlateforme } from '@/lib/mcp/l-adresse';
import { lAdresseDeLApp, leDomaineDesApps, type Lequel } from '@/lib/publication/les-adresses-des-apps';
import { laCarteDesDomainesReelle } from './les-domaines-reels';
import type { Carte } from '@/lib/domaines/les-domaines';

/** À l'identifiant : le site en ligne qui a un nom y renvoie (le middleware). */
export const adresseDeLApp = (projet: string, lequel: Lequel): string =>
  lAdresseDeLApp(projet, lequel, { console: adresseDeLaPlateforme(), domaine: leDomaineDesApps(process.env) });

/** L'adresse que l'on montre : le site en ligne à son nom lisible quand il en a un. */
export async function adresseMontreeDeLApp(projet: string, lequel: Lequel): Promise<string> {
  const nom = lequel === 'en_ligne' ? (await laCarteDesDomainesReelle()).nomParProjet.get(projet) ?? null : null;
  return lAdresseDeLApp(projet, lequel, { console: adresseDeLaPlateforme(), domaine: leDomaineDesApps(process.env), nom });
}

/**
 * L'ADRESSE PUBLIQUE DU SITE EN LIGNE — la seule que la console montre et donne à Google (Search Console, plan du site,
 * aperçu Google) : son domaine à soi actif, sinon son nom lisible chez vavi, sinon son identifiant. Le site lui-même la
 * sert déjà ainsi (plan du site, canonique, robots.txt) ; l'adresse à l'identifiant y renvoie (308).
 * INCIDENT 14/12 (La Beauté du Geste) : l'écran Référencement envoyait le plan du site de <id>.sites.vavi.dev à Search
 * Console, alors que le site est à lbg.sites.vavi.dev. Remplace `adresseDeLApp(id, 'en_ligne')` partout où l'adresse se MONTRE.
 */
export function adressePubliqueAvec(carte: Carte, projet: string): string {
  const soi = carte.parProjet.get(projet);
  if (soi) return `https://${soi}/`;
  return lAdresseDeLApp(projet, 'en_ligne', { console: adresseDeLaPlateforme(), domaine: leDomaineDesApps(process.env), nom: carte.nomParProjet.get(projet) ?? null });
}

export const adressePubliqueDeLApp = async (projet: string): Promise<string> =>
  adressePubliqueAvec(await laCarteDesDomainesReelle(), projet);
