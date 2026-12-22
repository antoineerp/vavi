/** Ce que chaque page et chaque geste de la console emploie : le compte connecté (vérifié auprès de Supabase), ses projets. */
import 'server-only';
import { notFound, redirect } from 'next/navigation';
import { cookies, headers } from 'next/headers';
import { compteConnecte } from '@/lib/supabase/serveur';
import { clientDeService } from '@/lib/supabase/service';
import { projetsSurSupabase } from '@/lib/projets/les-projets';
import { laLangue } from './la-langue';
import type { DroitDUnInvite } from '@/lib/projets/les-invites';

export async function laConsole(suite: string) {
  const c = await compteConnecte();
  if (!c.connecte) redirect(`/connexion?suite=${encodeURIComponent(suite)}`);
  const base = clientDeService();
  return { compte: c.utilisateur.id, courriel: c.utilisateur.email ?? '', base, projets: projetsSurSupabase(base), langue: await laLangue() };
}

/**
 * LA CONSOLE D'UN PROJET (Antoine, 22/12 : « que l'utilisateur voie exactement ce que je vois et puisse tout modifier ») :
 * son propriétaire ; ou l'invité à qui le propriétaire a donné le droit `claude` (« Modifier l'app avec son propre
 * Claude »), qui y agit au nom du propriétaire (`compte` est le sien, `moi` le compte connecté). Rien de son compte à
 * lui : ni son offre, ni ses autres projets, ni la corbeille (`laConsole` seule). Ni l'un ni l'autre : le compte
 * connecté, et l'écran ne trouve pas le projet, comme avant.
 */
export async function laConsoleDuProjet(id: string, suite: string) {
  const c = await laConsole(suite);
  const p = await c.projets.lire(c.compte, id);
  if (!p.lu || p.valeur) return { ...c, moi: c.compte, collaborateur: false as const };
  const { lesDroitsDeLInvite } = await import('@/lib/projets/les-invites');
  const i = await lesDroitsDeLInvite(c.base, id, c.courriel);
  if (i.lu && i.valeur && i.valeur.droits.includes('claude')) return { ...c, compte: i.valeur.proprietaire, moi: c.compte, collaborateur: true as const };
  return { ...c, moi: c.compte, collaborateur: false as const };
}

/** L'espace où l'on est : à l'hôte d'un site, son projet et l'adresse de la session de l'espace (`null` : pas entrée) ;
 * `null` : la console, à son hôte. */
export async function lEspaceIci(): Promise<{ readonly projet: string; readonly courriel: string | null } | null> {
  const [{ leProjetDeLHote, laCleDeLEspace, leJetonLu, COOKIE_DE_L_ESPACE }, { leDomaineDesApps }, { laCarteDesDomainesReelle }] = await Promise.all([
    import('@/lib/projets/l-espace-du-client'), import('@/lib/publication/les-adresses-des-apps'), import('./les-domaines-reels')]);
  const domaine = leDomaineDesApps(process.env);
  const h = await headers();
  // Après un geste, Next rend la page d'arrivée par une requête à sa propre adresse : l'hôte du site n'y est plus que
  // dans `x-forwarded-host`. Le jeton de la session nomme son projet : ce que cet en-tête prétend n'ouvre rien de plus.
  const hotes = [h.get('host'), h.get('x-forwarded-host')?.split(',')[0]?.trim() ?? null].filter((x): x is string => Boolean(x));
  if (hotes.length === 0) return null;
  const domaines = await laCarteDesDomainesReelle();
  const projet = hotes.map((x) => leProjetDeLHote(x, domaine, domaines)).find(Boolean) ?? null;
  // L'hôte de la console n'est jamais celui d'un site : rien à lire de plus.
  if (!projet) return null;
  const cle = laCleDeLEspace();
  const j = cle ? leJetonLu(cle, 'session', (await cookies()).get(COOKIE_DE_L_ESPACE)?.value, Math.floor(Date.now() / 1000)) : null;
  return { projet, courriel: j && j.projet === projet ? j.courriel : null };
}

/** Ce que l'adresse de l'espace peut ouvrir : tout pour le propriétaire du projet, ses droits pour un invité ; `null` : rien. */
export async function lesDroitsDansLEspace(base: ReturnType<typeof clientDeService>, projet: string, courriel: string) {
  const { DROITS_D_UN_INVITE, lesDroitsDeLInvite } = await import('@/lib/projets/les-invites');
  const p = await base.from('vavi_projets').select('proprietaire').eq('id', projet).is('supprime_le', null).maybeSingle<{ proprietaire: string }>();
  if (p.error || !p.data) return null;
  const u = await base.auth.admin.getUserById(p.data.proprietaire);
  if (u.data.user?.email && u.data.user.email.toLowerCase() === courriel.toLowerCase()) return { proprietaire: p.data.proprietaire, droits: DROITS_D_UN_INVITE, estProprietaire: true };
  const i = await lesDroitsDeLInvite(base, projet, courriel);
  return i.lu && i.valeur ? { ...i.valeur, estProprietaire: false } : null;
}

/**
 * L'espace du client (`lib/projets/l-espace-du-client.ts`, 30/11) : à l'hôte d'un site, la personne entrée par `/manage`
 * agit au nom du propriétaire pour les écrans qu'il lui a ouverts (`droit`). `null` : on n'est pas dans un espace (la
 * console, à son hôte). Sans session, ou sans ce droit : retour à l'entrée de l'espace.
 */
export async function lAccesDeLEspace(id: string, droit: DroitDUnInvite) {
  const e = await lEspaceIci();
  if (!e) return null;
  if (e.projet !== id) notFound();
  if (!e.courriel) redirect(`/espace/${id}`);
  const base = clientDeService();
  const d = await lesDroitsDansLEspace(base, id, e.courriel);
  if (!d || !(d.droits as readonly string[]).includes(droit)) redirect(`/espace/${id}`);
  const langue = await laLangue();
  return { compte: d.proprietaire, courriel: e.courriel, moi: e.courriel, base, projets: projetsSurSupabase(base), langue, invite: true as const, espace: true as const, droits: d.droits,
    qui: (await laMarqueDuProprietaire(base, d.proprietaire)) ?? (langue === 'fr' ? 'votre prestataire' : 'your provider') };
}

/** Le nom de l'agence du propriétaire (la marque blanche, avec l'offre Agence en cours) ; `null` : aucune. */
export async function laMarqueDuProprietaire(base: ReturnType<typeof clientDeService>, proprietaire: string): Promise<string | null> {
  const [{ laMarque, laMarqueSeMontre }, { lEtatDuCompte }, { lesAbonnementsReels }] = await Promise.all([
    import('@/lib/projets/la-marque'), import('@/lib/abonnements/l-abonnement'), import('./les-abonnements-reels')]);
  const [n, e] = await Promise.all([laMarque(base, proprietaire), lEtatDuCompte(lesAbonnementsReels(), proprietaire)]).catch(() => [null, null] as const);
  return n?.lu && n.valeur && e?.lu && laMarqueSeMontre(e.valeur) ? n.valeur : null;
}

/**
 * La console pour LE CONTENU d'un projet (textes, images) : son propriétaire, ou une personne qu'il y a invitée
 * (`lib/projets/les-invites.ts`, 30/11). L'invitée agit au nom du propriétaire (`compte` est le sien), pour ces seuls
 * gestes : les autres écrans et gestes gardent `laConsole`, où elle n'est propriétaire de rien. Ni l'un ni l'autre : la
 * liste des projets.
 */
export async function laConsoleDuContenu(id: string, suite: string, droit: DroitDUnInvite = 'contenu') {
  const e = await lAccesDeLEspace(id, droit);
  if (e) return e;
  const c = await laConsoleDuProjet(id, suite);
  // Le propriétaire, ou l'invité qui a le droit `claude` (22/12) : la console entière du projet.
  if (c.collaborateur) return { ...c, invite: false as const, espace: false as const, qui: null };
  const p = await c.projets.lire(c.compte, id);
  if (p.lu && p.valeur) return { ...c, invite: false as const, espace: false as const, qui: null };
  const { leProprietaireSiInvite } = await import('@/lib/projets/les-invites');
  const i = await leProprietaireSiInvite(c.base, id, c.courriel);
  // À la console, l'invité n'a que le contenu (avant l'espace du client, 30/11) ; le reste s'ouvre dans l'espace.
  if (!i.lu || !i.valeur || droit !== 'contenu') redirect('/projets');
  return { ...c, compte: i.valeur, moi: c.compte, invite: true as const, espace: false as const, droits: ['contenu'] as const, qui: null };
}

/**
 * La console d'un geste qu'un écran sert AUSSI dans l'espace du client (07/12 : agents, travail à valider, clés) : dans
 * l'espace, la personne qui y a ce droit, au nom du propriétaire ; à la console, le propriétaire seul (`laConsole`). Le
 * projet est relu à ce compte : ni l'un ni l'autre, la liste des projets.
 */
export async function laConsoleDuGeste(id: string, suite: string, droit: DroitDUnInvite) {
  const e = await lAccesDeLEspace(id, droit);
  const c = e ?? { ...(await laConsoleDuProjet(id, suite)), espace: false as const };
  const p = await c.projets.lire(c.compte, id);
  if (p.lu && !p.valeur) redirect('/projets');
  return { c, p };
}
