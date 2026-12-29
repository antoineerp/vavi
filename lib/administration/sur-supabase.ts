/** L'administration dans la base de la plateforme, sous la clé de service (`le-sql-de-l-administration.ts`, `le-sql-des-abonnements.ts`). Serveur seulement. */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { DependancesDeLAdministration } from './les-gestes';
import { laVraieConnexion, type LeTableauBrut, type UnCompte } from './le-tableau';
import type { LePremierSiteBrut } from './le-premier-site';
import type { LAccueilBrut, LActiviteBrute } from './l-activite';
import type { LesTentativesBrutes } from './les-tentatives-du-connecteur';
import type { UnBuild, UneVisite } from './le-detail';

type Base = Pick<SupabaseClient, 'from' | 'rpc' | 'auth'>;
type Issue<T> = { readonly lu: true; readonly valeur: T } | { readonly lu: false; readonly pourquoi: string };

/** Jusqu'à 50 pages de 1 000 lignes ; au-delà, la lecture est dite incomplète plutôt que tronquée en silence. */
async function parPages<T>(page: (de: number, a: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<Issue<readonly T[]>> {
  const tout: T[] = [];
  for (let i = 0; i < 50; i += 1) {
    const r = await page(i * 1000, i * 1000 + 999);
    if (r.error) return { lu: false, pourquoi: r.error.message };
    const lignes = (r.data ?? []) as T[];
    tout.push(...lignes);
    if (lignes.length < 1000) return { lu: true, valeur: tout };
  }
  return { lu: false, pourquoi: 'plus de 50 000 lignes sur la période' };
}

const dit = (r: { error: { message: string } | null }): string | null => r.error?.message ?? null;

export function administrationSurSupabase(base: Base, admin: string):
  Omit<DependancesDeLAdministration, 'admin' | 'cle' | 'stripe' | 'maintenant'> & { leTableauBrut(depuis: string): Promise<Issue<LeTableauBrut>>; lePremierSiteBrut(): Promise<Issue<LePremierSiteBrut>>; lActiviteBrute(depuis: string): Promise<Issue<LActiviteBrute>>; lAccueilBrut(depuis: string): Promise<Issue<LAccueilBrut>>; lesTentativesBrutes(depuis: string): Promise<Issue<LesTentativesBrutes>>; lesComptes(): Promise<Issue<readonly UnCompte[]>>; lesBuilds(depuis: string): Promise<Issue<readonly UnBuild[]>>; lesVisitesDesSites(depuis: string): Promise<Issue<readonly UneVisite[]>> } {
  return {
    async leTableauBrut(depuis) {
      const r = await base.rpc('vavi_admin_le_tableau', { p_depuis: depuis });
      return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: r.data as LeTableauBrut };
    },
    async lePremierSiteBrut() {
      const r = await base.rpc('vavi_admin_le_premier_site');
      return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: r.data as LePremierSiteBrut };
    },
    async lActiviteBrute(depuis) {
      const r = await base.rpc('vavi_admin_l_activite', { p_depuis: depuis.slice(0, 10) });
      return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: r.data as LActiviteBrute };
    },
    async lAccueilBrut(depuis) {
      const r = await base.rpc('vavi_admin_l_accueil', { p_depuis: depuis.slice(0, 10) });
      return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: r.data as LAccueilBrut };
    },
    async lesTentativesBrutes(depuis) {
      const r = await base.rpc('vavi_admin_les_tentatives', { p_depuis: depuis.slice(0, 10) });
      return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: r.data as LesTentativesBrutes };
    },
    // Le détail d'un chiffre (`le-detail.ts`) : les lignes elles-mêmes, par pages de 1 000 (la limite de PostgREST).
    async lesBuilds(depuis) { return parPages<UnBuild>((de, a) => base.from('vavi_builds').select('projet, vert, cree_le').gte('cree_le', depuis).order('cree_le').range(de, a)); },
    async lesVisitesDesSites(depuis) { return parPages<UneVisite>((de, a) => base.from('vavi_visites').select('projet, jour, chemin, referent').gte('jour', depuis.slice(0, 10)).order('id').range(de, a)); },
    async lesComptes() {
      const comptes: UnCompte[] = [];
      for (let page = 1; page <= 50; page += 1) {
        const r = await base.auth.admin.listUsers({ page, perPage: 1000 });
        if (r.error) return { lu: false, pourquoi: r.error.message };
        comptes.push(...r.data.users.map((u) => ({ id: u.id, courriel: u.email ?? null, creeLe: u.created_at, derniereConnexion: laVraieConnexion({ creeLe: u.created_at, derniereConnexion: u.last_sign_in_at ?? null, codeEnvoyeLe: u.recovery_sent_at ?? u.confirmation_sent_at ?? null }) })));
        if (r.data.users.length < 1000) break;
      }
      return { lu: true, valeur: comptes };
    },
    async existe(compte) {
      const r = await base.auth.admin.getUserById(compte);
      return !r.error && !!r.data.user;
    },
    async poserLOffert(compte, o) {
      return dit(await base.from('vavi_offerts').upsert({ compte, offre: o.offre, projets_en_plus: o.projetsEnPlus, jusqu_au: o.jusquAu, motif: o.motif, accorde_le: new Date().toISOString() }));
    },
    async retirerLOffert(compte) {
      return dit(await base.from('vavi_offerts').delete().eq('compte', compte));
    },
    async poserLesTarifs(t) {
      const lignes = Object.entries(t).map(([cle, centimes]) => ({ cle, centimes, modifie_le: new Date().toISOString() }));
      return dit(await base.from('vavi_tarifs').upsert(lignes));
    },
    async ajouterLaReduction(r) {
      return dit(await base.from('vavi_reductions').insert({ compte: r.compte, pourcent: r.pourcent, mois: r.mois, coupon_stripe: r.coupon, valable_jusqu_au: r.valableJusquAu }));
    },
    async retirerLaReduction(id) {
      return dit(await base.from('vavi_reductions').update({ retiree_le: new Date().toISOString() }).eq('id', id).is('retiree_le', null));
    },
    async lesAbonnementsEnCours(compte) {
      let q = base.from('vavi_abonnements').select('compte, abonnement_stripe').in('statut', ['active', 'trialing', 'past_due']).not('abonnement_stripe', 'is', null);
      if (compte) q = q.eq('compte', compte);
      const r = await q.limit(10_000);
      if (r.error) return { lu: false, pourquoi: r.error.message };
      return { lu: true, valeur: ((r.data ?? []) as { compte: string; abonnement_stripe: string }[]).map((l) => ({ compte: l.compte, abonnement: l.abonnement_stripe })) };
    },
    async leCourriel(compte) {
      const r = await base.auth.admin.getUserById(compte);
      return r.error ? null : r.data.user?.email ?? null;
    },
    async supprimerLeCompte(compte) {
      const r = await base.rpc('vavi_admin_supprimer_un_compte', { p_compte: compte });
      if (r.error) return { lu: false, pourquoi: r.error.message };
      const projets = Number((r.data as { projets?: unknown } | null)?.projets);
      return { lu: true, valeur: { projets: Number.isFinite(projets) ? projets : 0 } };
    },
    async noter(geste, cible, detail) {
      const r = await base.from('vavi_gestes_admin').insert({ admin, geste, cible, detail });
      if (r.error) console.error(`[admin] le geste ${geste} n'est pas noté : ${r.error.message}`);
    },
  };
}

/** Une visite de l'accueil de vavi (`SQL_DES_VISITES_DE_L_ACCUEIL`), déjà relue par `lireLaVisite`. Sans erreur rendue :
 * une visite qui ne s'écrit pas ne gêne jamais la page. */
export async function noterUneVisiteDeLAccueil(base: Pick<SupabaseClient, 'from'>, v: { readonly chemin: string; readonly referent: string | null; readonly campagne: string | null },
  g?: { readonly geste: string; readonly appareil: string | null; readonly integre: boolean }): Promise<void> {
  const ligne = { chemin: v.chemin, referent: v.referent, campagne: v.campagne };
  // Avant la migration des gestes (29/11), les colonnes manquent : la visite s'écrit quand même, sans eux.
  if (g) { const r = await base.from('vavi_visites_de_l_accueil').insert({ ...ligne, geste: g.geste, appareil: g.appareil, integre: g.integre }); if (!r.error) return; if (g.geste !== 'visite') return; }
  await base.from('vavi_visites_de_l_accueil').insert(ligne);
}

/** Une tentative de brancher vavi dans Claude (`SQL_DES_TENTATIVES`) : `compte` null à l'ouverture de « Autoriser Claude »,
 * le compte à l'accord. Jamais d'erreur rendue : une mesure qui ne s'écrit pas ne gêne jamais l'autorisation. */
export async function noterUneTentative(base: Pick<SupabaseClient, 'rpc'>, empreinte: string, compte: string | null): Promise<void> {
  const r = await base.rpc('vavi_noter_une_tentative', { p_empreinte: empreinte, p_compte: compte });
  if (r.error) console.error(`[tentatives] non notée : ${r.error.message}`);
}

/** Le compte a-t-il branché Claude (`le-premier-pas.ts`) : un accord donné à Claude, ou un appel du connecteur à son nom.
 * `null` : illisible (la console montre alors les étapes, jamais une erreur). */
export async function aBrancheClaude(base: Pick<SupabaseClient, 'from'>, compte: string): Promise<boolean | null> {
  const [t, a] = await Promise.all([
    base.from('vavi_tentatives_du_connecteur').select('compte').eq('compte', compte).not('autorisee_le', 'is', null).limit(1),
    base.from('vavi_appels_mcp').select('compte').eq('compte', compte).limit(1),
  ]);
  if (!t.error && (t.data ?? []).length) return true;
  if (!a.error && (a.data ?? []).length) return true;
  return t.error && a.error ? null : false;
}

/** Les faits du rappel du branchement (`lesComptesARappeler`) : comptes branchés, déjà rappelés, avec un projet. */
export async function lesFaitsDuRappel(base: Pick<SupabaseClient, 'from'>): Promise<Issue<{ branches: Set<string>; rappeles: Set<string>; avecUnProjet: Set<string> }>> {
  const [t, a, r, p] = await Promise.all([
    parPages<{ compte: string }>((de, x) => base.from('vavi_tentatives_du_connecteur').select('compte').not('compte', 'is', null).not('autorisee_le', 'is', null).order('empreinte').range(de, x)),
    parPages<{ compte: string }>((de, x) => base.from('vavi_appels_mcp').select('compte').order('jour').order('compte').order('outil').range(de, x)),
    parPages<{ compte: string }>((de, x) => base.from('vavi_relances_du_branchement').select('compte').order('compte').range(de, x)),
    parPages<{ proprietaire: string }>((de, x) => base.from('vavi_projets').select('proprietaire').order('id').range(de, x)),
  ]);
  // Sans les branchements ou les projets, on ne sait pas qui rappeler : on n'écrit à personne.
  for (const x of [t, a, r, p]) if (!x.lu) return { lu: false, pourquoi: x.pourquoi };
  const v = <T>(x: Issue<readonly T[]>): readonly T[] => (x.lu ? x.valeur : []);
  return { lu: true, valeur: {
    branches: new Set([...v(t), ...v(a)].map((x) => x.compte)),
    rappeles: new Set(v(r).map((x) => x.compte)),
    avecUnProjet: new Set(v(p).map((x) => x.proprietaire)),
  } };
}

/** Les faits de la relance du premier projet (`lesComptesARelancerPourLeProjet`) : le premier accord de chaque compte,
 * les comptes déjà relancés, ceux qui ont un projet, et les invités (adresses invitées, comptes à branchement d'invité). */
export async function lesFaitsDeLaRelanceDuPremierProjet(base: Pick<SupabaseClient, 'from'>): Promise<Issue<{
  autorisesLe: Map<string, number>; relances: Set<string>; avecUnProjet: Set<string>; adressesInvitees: Set<string>; comptesInvites: Set<string> }>> {
  const [t, r, p, i, b] = await Promise.all([
    parPages<{ compte: string; autorisee_le: string }>((de, x) => base.from('vavi_tentatives_du_connecteur').select('compte, autorisee_le').not('compte', 'is', null).not('autorisee_le', 'is', null).order('empreinte').range(de, x)),
    parPages<{ compte: string }>((de, x) => base.from('vavi_relances_du_premier_projet').select('compte').order('compte').range(de, x)),
    parPages<{ proprietaire: string }>((de, x) => base.from('vavi_projets').select('proprietaire').order('id').range(de, x)),
    parPages<{ courriel: string }>((de, x) => base.from('vavi_invites').select('courriel').order('projet').order('courriel').range(de, x)),
    parPages<{ compte: string }>((de, x) => base.from('vavi_branchements').select('compte').not('invite', 'is', null).order('attache').range(de, x)),
  ]);
  // Sans l'un de ces faits, on ne sait pas qui relancer : on n'écrit à personne.
  for (const x of [t, r, p, i, b]) if (!x.lu) return { lu: false, pourquoi: x.pourquoi };
  const v = <T>(x: Issue<readonly T[]>): readonly T[] => (x.lu ? x.valeur : []);
  const autorisesLe = new Map<string, number>();
  for (const x of v(t)) { const d = Date.parse(x.autorisee_le); if (Number.isFinite(d) && !(d >= (autorisesLe.get(x.compte) ?? Infinity))) autorisesLe.set(x.compte, d); }
  return { lu: true, valeur: {
    autorisesLe,
    relances: new Set(v(r).map((x) => x.compte)),
    avecUnProjet: new Set(v(p).map((x) => x.proprietaire)),
    adressesInvitees: new Set(v(i).map((x) => x.courriel.toLowerCase())),
    comptesInvites: new Set(v(b).map((x) => x.compte)),
  } };
}

/** Après l'accord donné à Claude : le compte a-t-il un projet, est-il l'invité de quelqu'un (`montrerLeGuideApresLAccord`).
 * `null` : illisible, le guide ne se montre pas (jamais il ne retarde le retour vers Claude). */
export async function leCompteApresLAccord(base: Pick<SupabaseClient, 'from'>, compte: string, courriel: string | null): Promise<{ aUnProjet: boolean; estInvite: boolean } | null> {
  const [p, b, i] = await Promise.all([
    base.from('vavi_projets').select('id').eq('proprietaire', compte).limit(1),
    base.from('vavi_branchements').select('attache').eq('compte', compte).not('invite', 'is', null).limit(1),
    courriel ? base.from('vavi_invites').select('projet').eq('courriel', courriel.toLowerCase()).limit(1) : Promise.resolve({ data: [], error: null }),
  ]);
  if (p.error || b.error || i.error) return null;
  return { aUnProjet: (p.data ?? []).length > 0, estInvite: (b.data ?? []).length > 0 || (i.data ?? []).length > 0 };
}
