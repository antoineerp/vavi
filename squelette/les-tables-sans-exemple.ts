/**
 * UNE APP S'OUVRE PLEINE (Antoine, 29/11 : la maquette « Pilote Commercial Finance » de Claude seul ouvrait sur sept
 * affaires d'exemple marquées ; l'app « Direction commerciale » de vavi, sur des écrans vides, chaque table à
 * `exemples: []`). Les tables d'une app qu'un écran nomme et qui n'ont aucun exemple : rendues avec le build vert, jamais
 * un refus ; Claude les remplit au tour par `configure_backend`.
 *
 * Ce qu'il remplace (interdit 9) : rien ne disait qu'une app se livrait vide ; le seul app.json complet montré à Claude
 * avait des exemples vides, et il le recopiait.
 *
 * Ne sont pas comptées : une table `contenu` (elle porte déjà toutes ses lignes), une table qui exige un fichier ou une
 * image (un exemple n'en porte pas) et la fiche des comptes d'un rôle (`personnes`, reliée à un compte). Seulement une
 * `app` : la boutique et le site montrent des lignes réelles à leurs visiteurs. PUR.
 */
import type { Manifeste } from '@/lib/backend/app/manifeste';

export function lesTablesSansExemple(m: Manifeste, siens: ReadonlyMap<string, string>): readonly string[] {
  if (m.nature !== 'app') return [];
  const pages = [...siens].filter(([chemin]) => /^src\/pages\/.+\.tsx$/.test(chemin)).map(([, source]) => source);
  return m.tables
    .filter((t) => !t.contenu && t.exemples.length === 0 && !t.personnes
      && !t.champs.some((c) => c.obligatoire && (c.type === 'fichier' || c.type === 'image'))
      && pages.some((s) => s.includes(`'${t.nom}'`) || s.includes(`"${t.nom}"`)))
    .map((t) => t.nom);
}
