'use server';
/** Le geste de l'écran « Résultats » : recevoir ou non le bilan du lundi. Il vérifie le compte connecté et que le projet est à lui. */
import { redirect } from 'next/navigation';
import { laConsole, laConsoleDuProjet } from '@/app/_partage/la-console';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function poserLeBilan(id: string, bilan: boolean) {
  if (!ID.test(id)) redirect('/projets');
  const c = await laConsoleDuProjet(id, `/projets/${id}/resultats`);
  const p = await c.projets.lire(c.compte, id);
  if (!p.lu) redirect(`/projets/${id}/resultats?erreur=panne`);
  if (!p.valeur) redirect('/projets');
  const r = await c.base.from('vavi_resultats_reglages').upsert({ projet: id, bilan, change_le: new Date().toISOString() }, { onConflict: 'projet' });
  redirect(`/projets/${id}/resultats${r.error ? '?erreur=panne' : ''}`);
}
