/** Ce que chaque page et chaque geste de la console emploie : le compte connecté (vérifié auprès de Supabase), ses projets. */
import 'server-only';
import { redirect } from 'next/navigation';
import { compteConnecte } from '@/lib/supabase/serveur';
import { clientDeService } from '@/lib/supabase/service';
import { projetsSurSupabase } from '@/lib/projets/les-projets';
import { laLangue } from './la-langue';

export async function laConsole(suite: string) {
  const c = await compteConnecte();
  if (!c.connecte) redirect(`/connexion?suite=${encodeURIComponent(suite)}`);
  const base = clientDeService();
  return { compte: c.utilisateur.id, courriel: c.utilisateur.email ?? '', base, projets: projetsSurSupabase(base), langue: await laLangue() };
}

/**
 * La console pour LE CONTENU d'un projet (textes, images) : son propriétaire, ou une personne qu'il y a invitée
 * (`lib/projets/les-invites.ts`, 30/11). L'invitée agit au nom du propriétaire (`compte` est le sien), pour ces seuls
 * gestes : les autres écrans et gestes gardent `laConsole`, où elle n'est propriétaire de rien. Ni l'un ni l'autre : la
 * liste des projets.
 */
export async function laConsoleDuContenu(id: string, suite: string) {
  const c = await laConsole(suite);
  const p = await c.projets.lire(c.compte, id);
  if (p.lu && p.valeur) return { ...c, invite: false as const };
  const { leProprietaireSiInvite } = await import('@/lib/projets/les-invites');
  const i = await leProprietaireSiInvite(c.base, id, c.courriel);
  if (!i.lu || !i.valeur) redirect('/projets');
  return { ...c, compte: i.valeur, moi: c.compte, invite: true as const };
}
