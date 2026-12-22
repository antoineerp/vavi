'use server';
/**
 * Les gestes de « Synchroniser les calendriers » (`lib/calendriers`) : brancher l'adresse iCal d'une autre plateforme
 * (gardée scellée, comme un secret, puis lue tout de suite), la retirer (ses périodes ne prennent plus rien), tout relire.
 * Chacun vérifie le compte connecté et que le projet est à lui.
 */
import { redirect } from 'next/navigation';
import { laConsole, laConsoleDuProjet } from '@/app/_partage/la-console';
import { leManifesteStocke } from '@/lib/projets/l-arbre-d-un-projet';
import { poserLaBase } from '@/lib/relais/poser-la-base';
import { ouvrirUnSecret, scellerUnSecret } from '@/lib/mcp/les-jetons';
import { duSecret, enSecret, estUnCalendrier, lireUnCalendrier, unNomDeCalendrier } from '@/lib/calendriers/les-calendriers';
import { lesTablesACalendrier, oublierUnCalendrier, releverLeProjet } from '@/lib/calendriers/les-calendriers-reels';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const retour = (id: string, q: Record<string, string>): never => redirect(`/projets/${id}/calendriers?${new URLSearchParams(q)}`);

export async function brancherUnCalendrier(id: string, formulaire: FormData) {
  if (!ID.test(id)) redirect('/projets');
  const c = await laConsoleDuProjet(id, `/projets/${id}/calendriers`);
  const f = await c.projets.fichiers(c.compte, id);
  if (!f.lu) retour(id, { erreur: 'panne' });
  const m = f.lu ? leManifesteStocke(f.valeur.get('app.json')) : null;
  if (!m?.lu) return retour(id, { erreur: 'panne' });
  const champ = (n: string): string => String(formulaire.get(n) ?? '').slice(0, 2100);
  const nom = unNomDeCalendrier();
  const lu = lireUnCalendrier({ libelle: champ('libelle'), table: champ('table'), ressource: champ('ressource'), adresse: champ('adresse') }, lesTablesACalendrier(m.manifeste), nom);
  if (!lu.lu) return retour(id, { erreur: 'mal_forme', detail: lu.pourquoi });
  const r = await c.projets.poserUnSecret(c.compte, id, nom, scellerUnSecret(id, nom, enSecret(lu.valeur)));
  if (!r.lu) return retour(id, { erreur: 'panne' });
  // La base d'une app posée avant les calendriers (28/11) n'a pas encore de quoi garder les périodes lues ailleurs : elle
  // est reposée depuis sa déclaration, sans rien changer à ses fichiers (rejouable, elle ne perd aucune ligne).
  const pose = await poserLaBase(c.base, id, m.manifeste, c.compte);
  if (!pose.posee) return retour(id, { erreur: 'mal_forme', detail: pose.motif.slice(0, 300) });
  // Lu tout de suite : la personne voit si l'adresse se lit, et combien de périodes elle prend.
  const rel = await releverLeProjet(c.base, id, ouvrirUnSecret, { table: lu.valeur.table });
  retour(id, { fait: 'branche', libelle: lu.valeur.libelle, ...(rel.lu && rel.valeur.echecs.length ? { echec: rel.valeur.echecs.join(' ; ').slice(0, 400) } : {}) });
}

export async function retirerUnCalendrier(id: string, nom: string) {
  if (!ID.test(id) || !estUnCalendrier(nom)) redirect('/projets');
  const c = await laConsoleDuProjet(id, `/projets/${id}/calendriers`);
  const s = await c.base.from('vavi_secrets').select('valeur').eq('projet', id).eq('nom', nom).maybeSingle<{ valeur: string }>();
  const o = s.data ? ouvrirUnSecret(id, nom, s.data.valeur) : null;
  const cal = o?.lu ? duSecret(nom, o.valeur) : null;
  // Le compte d'abord : retirer le secret passe par la fonction qui vérifie que le projet est à lui.
  const r = await c.projets.retirerUnSecret(c.compte, id, nom);
  if (!r.lu) return retour(id, { erreur: 'panne' });
  if (cal) await oublierUnCalendrier(c.base, id, cal);
  retour(id, { fait: 'retire', libelle: cal?.libelle ?? '' });
}

export async function relireLesCalendriers(id: string) {
  if (!ID.test(id)) redirect('/projets');
  const c = await laConsoleDuProjet(id, `/projets/${id}/calendriers`);
  const p = await c.projets.lire(c.compte, id);
  if (!p.lu || !p.valeur) return retour(id, { erreur: 'panne' });
  const r = await releverLeProjet(c.base, id, ouvrirUnSecret);
  if (!r.lu) return retour(id, { erreur: 'panne' });
  retour(id, { fait: 'relus', relus: String(r.valeur.relus), ...(r.valeur.echecs.length ? { echec: r.valeur.echecs.join(' ; ').slice(0, 400) } : {}) });
}
