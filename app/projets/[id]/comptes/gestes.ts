'use server';
/**
 * Le geste de l'écran « Services extérieurs » (`lib/comptes-a-creer`) : coller les clés d'un service. Les champs sont relus
 * d'après le service (une forme fausse refuse avant d'écrire), chaque clé est scellée comme un secret de l'écran « Clés
 * secrètes », puis l'écran revient en ESSAYANT les clés posées (`?essai=`). Aucune valeur ne passe par l'adresse.
 */
import { redirect } from 'next/navigation';
import { laConsole, laConsoleDuProjet } from '@/app/_partage/la-console';
import { scellerUnSecret } from '@/lib/mcp/les-jetons';
import { leService, lireLesChamps } from '@/lib/comptes-a-creer/les-services';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const retour = (id: string, q: Record<string, string>, ancre: string): never => redirect(`/projets/${id}/comptes?${new URLSearchParams(q)}#${ancre}`);

export async function collerLesCles(id: string, service: string, formulaire: FormData) {
  if (!ID.test(id)) redirect('/projets');
  const s = leService(service);
  if (!s) redirect(`/projets/${id}/comptes`);
  const c = await laConsoleDuProjet(id, `/projets/${id}/comptes`);
  const noms = await c.projets.nomsDesSecrets(c.compte, id);
  if (!noms.lu) return retour(id, { erreur: 'panne', service }, service);
  const lus = lireLesChamps(s, (n) => String(formulaire.get(n) ?? ''), new Set(noms.valeur), c.langue);
  if (!lus.ok) return retour(id, { erreur: 'mal_forme', detail: lus.raison, service }, service);
  for (const v of lus.valeurs) {
    const r = await c.projets.poserUnSecret(c.compte, id, v.secret, scellerUnSecret(id, v.secret, v.valeur));
    if (!r.lu) return retour(id, { erreur: 'panne', service }, service);
  }
  retour(id, { essai: service }, service);
}
