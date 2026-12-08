/**
 * LA RECETTE DE BASE (Antoine, 08/12 : « vavi la rejoue après chaque build vert. Mais il faut que Claude l'écrive : dans
 * les deux projets de la comparaison, vavi me signale qu'elle manque encore ») — ce que vavi sait tester SANS que Claude
 * écrive rien : chaque page s'ouvre pour qui elle est faite. Elle dérive des déclarations des pages (`acces`, leur
 * adresse) et des rôles d'app.json, jamais d'un type d'app ni d'un mot-clé : une page publique s'ouvre sans compte ; un
 * écran réservé s'ouvre connecté à chaque rôle qui y a droit, sur une copie de la base.
 *
 * CE QU'ELLE REMPLACE : rien n'était rejoué tant que `src/recette.json` manquait. Le cahier de Claude s'y AJOUTE (les
 * parcours de la demande : réserver, acheter, envoyer) ; il ne la remplace pas. Une adresse à paramètre (`/x/:id`) n'y
 * entre pas : vavi ne devine pas une ligne. PUR.
 */
import { lAdresseDeLaPage } from '@/squelette/les-liens';
import { lePublicDeLaPage } from '@/squelette/les-droits-des-pages';
import type { ParcoursDuCahier } from './le-cahier';
import { ETAPES_MAX } from './le-parcours';

/** Les pages fixes du projet et qui y entre ; une page à accès illisible n'y est pas (le build le dit déjà). */
function lesPages(siens: ReadonlyMap<string, string>): { readonly adresse: string; readonly nature: 'public' | 'compte' | 'role'; readonly roles: readonly string[] }[] {
  const pages: { adresse: string; nature: 'public' | 'compte' | 'role'; roles: readonly string[] }[] = [];
  for (const [chemin, source] of siens) {
    if (!/^src\/pages\/.+\.tsx$/.test(chemin)) continue;
    const adresse = lAdresseDeLaPage(chemin);
    const acces = lePublicDeLaPage(source);
    if (!adresse || adresse === '*' || adresse.includes(':') || !acces) continue;
    pages.push({ adresse, nature: acces.nature, roles: acces.nature === 'role' ? acces.roles : [] });
  }
  // L'accueil d'abord, puis l'ordre des adresses : le même passage d'une version à l'autre.
  return pages.sort((a, b) => (a.adresse === '/' ? -1 : b.adresse === '/' ? 1 : a.adresse.localeCompare(b.adresse)));
}

const enMorceaux = <T>(t: readonly T[], n: number): T[][] => Array.from({ length: Math.ceil(t.length / n) }, (_, i) => t.slice(i * n, i * n + n));

/** Les parcours de la recette de base, dans l'ordre : le visiteur, puis chaque rôle qui a au moins un écran. */
export function laRecetteDeBase(siens: ReadonlyMap<string, string>, roles: readonly { readonly nom: string; readonly libelle?: string }[]): ParcoursDuCahier[] {
  const pages = lesPages(siens);
  const parcours: ParcoursDuCahier[] = [];
  const poser = (nom: string, adresses: readonly string[], role: string | null) => {
    const morceaux = enMorceaux(adresses, ETAPES_MAX);
    morceaux.forEach((m, i) => parcours.push({
      nom: morceaux.length > 1 ? `${nom} (${i + 1}/${morceaux.length})` : nom,
      role, copie: role !== null, etapes: m.map((path) => ({ action: 'arrive' as const, path })),
    }));
  };
  const publiques = pages.filter((p) => p.nature === 'public').map((p) => p.adresse);
  if (publiques.length) poser('Chaque page publique s\'ouvre', publiques, null);
  for (const r of roles) {
    const siennes = pages.filter((p) => p.nature === 'compte' || p.roles.includes(r.nom)).map((p) => p.adresse);
    if (siennes.length) poser(`Les écrans de « ${r.libelle || r.nom} » s'ouvrent`, siennes, r.nom);
  }
  return parcours;
}
