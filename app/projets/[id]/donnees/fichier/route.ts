/**
 * Le fichier d'une ligne (colonne `fichier` ou `image`), ouvert depuis la console pour le propriétaire du projet, ou dans
 * l'espace du client qui a le droit `donnees` (`leProjet`). La base décide (`piece_de_la_ligne`, sous la RLS du
 * propriétaire) ; la plateforme ne sert que le chemin de CETTE ligne (`ouvrirUnePiece`). Neuf le 09/12, avec le dépôt.
 */
import { estUnFichier } from '@/lib/donnees/les-donnees';
import { lireLaCible, ouvrirUnePiece } from '@/lib/capacites/les-pieces-jointes';
import { lesPiecesReelles, unFichier } from '@/app/_partage/les-fichiers-reels';
import { leProjet } from '../le-projet';

export const dynamic = 'force-dynamic';

export async function GET(requete: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) return new Response('Not found', { status: 404 });
  const p = await leProjet(id);
  if (!p.ok) return new Response(p.pourquoi, { status: p.pourquoi === 'inconnu' ? 404 : 503 });
  const q = new URL(requete.url).searchParams;
  const t = p.tables.find((x) => x.nom === q.get('table'));
  const c = t?.colonnes.find((x) => x.nom === q.get('colonne'));
  const cible = lireLaCible({ table: q.get('table'), id: q.get('ligne'), colonne: q.get('colonne') });
  if (!t || !c || !estUnFichier(c) || !cible.lu) return new Response('Not found', { status: 404 });
  const o = await ouvrirUnePiece(id, p.compte, cible.valeur, lesPiecesReelles());
  if (!o.lu) return new Response(o.pourquoi, { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  return unFichier(o.valeur);
}
