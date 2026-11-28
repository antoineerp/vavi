/**
 * LES CONNECTEURS D'UN PROJET, branchés sur le réel — la seule source des dépendances d'un appel (`appelerUnConnecteur`),
 * qu'il vienne d'une page de l'app (`/api/external/<projet>/call`) ou d'un agent (`lib/agents`) : les secrets scellés du
 * projet (`vavi_secrets`), les comptes que chaque utilisateur a reliés (`vavi_comptes_relies`, 28/11), la porte de sortie,
 * et le renouvellement d'un compte relié, gardé là d'où il vient.
 * Le scellement est injecté (`lib/mcp/les-jetons`) : ce module n'en connaît pas la clé.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { duTexteDuClient, FOURNISSEURS, MODELES_OAUTH, renouvelerLAutorisation, secretDuClient } from './l-autorisation';
import { fetchSortant } from './la-sortie';
import { connecteurDuSecret, duSecret, enSecret, secretDuConnecteur, type Connecteur, type DependancesDeLAppel } from './les-connecteurs';

type Lu<T> = { readonly lu: true; readonly valeur: T } | { readonly lu: false; readonly pourquoi: string };

export interface Scellement {
  readonly ouvrir: (projet: string, nom: string, scelle: unknown) => Lu<string>;
  readonly sceller: (projet: string, nom: string, valeur: string) => string;
}

/** Garde un connecteur dans son secret (relier, renouveler, marquer perdu). */
export async function garderUnConnecteur(base: SupabaseClient, projet: string, c: Connecteur, s: Scellement): Promise<Lu<true>> {
  const nom = secretDuConnecteur(c.nom);
  const r = await base.from('vavi_secrets').upsert({ projet, nom, valeur: s.sceller(projet, nom, enSecret(c)), modifie_le: new Date().toISOString() });
  return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: true };
}

/** Un secret du projet, ouvert ; `null` : absent. */
async function unSecret(base: SupabaseClient, projet: string, nom: string, s: Scellement): Promise<{ ok: true; valeur: string | null } | { ok: false; raison: string }> {
  const r = await base.from('vavi_secrets').select('valeur').eq('projet', projet).eq('nom', nom).maybeSingle<{ valeur: string }>();
  if (r.error) return { ok: false, raison: r.error.message };
  if (!r.data) return { ok: true, valeur: null };
  const o = s.ouvrir(projet, nom, r.data.valeur);
  return o.lu ? { ok: true, valeur: o.valeur } : { ok: false, raison: o.pourquoi };
}

/** Le client OAuth que le propriétaire a collé pour ce fournisseur ; `null` : absent ou illisible. */
export async function leClientDuProjet(base: SupabaseClient, projet: string, fournisseur: keyof typeof FOURNISSEURS, s: Scellement) {
  const t = await unSecret(base, projet, secretDuClient(fournisseur), s);
  return t.ok ? duTexteDuClient(t.valeur) : null;
}

/** Pour qui l'on appelle : un compte de l'app (`null` : un visiteur sans compte), et s'il est le propriétaire du projet. */
export interface Qui { readonly compte: string | null; readonly proprietaire: boolean }

/** Qui, pour un compte de l'app : le propriétaire du projet se lit en base. */
export async function quiEst(base: SupabaseClient, projet: string, compte: string | null): Promise<Qui> {
  if (!compte) return { compte: null, proprietaire: false };
  const p = await base.from('vavi_projets').select('proprietaire').eq('id', projet).maybeSingle<{ proprietaire: string }>();
  return { compte, proprietaire: !p.error && p.data?.proprietaire === compte };
}

/** Le nom du secret scellé d'un compte relié : lié au projet, au compte et au connecteur. */
export const secretDuCompteRelie = (compte: string, nom: string): string => `RELIE_${compte}_${nom}`;

/**
 * PURE — LA RÈGLE : quel connecteur sert, pour qui.
 *  - le compte que CETTE personne a relié, d'abord ;
 *  - sinon celui du projet ; mais un compte relié par OAuth au niveau du projet est la boîte du PROPRIÉTAIRE : il ne sert
 *    que le propriétaire (un membre de l'app ne lit jamais la boîte d'un autre) ;
 *  - un nom de modèle OAuth (gmail…) que personne n'a relié pour elle : `a_relier`, ce que l'app lui offre.
 * Sans `qui` (le cas d'avant le 28/11, aucun appelant aujourd'hui) : celui du projet.
 */
export function choisirLeConnecteur(nom: string, duCompte: Connecteur | null, duProjet: Connecteur | null, qui: Qui | null): Connecteur | null | 'a_relier' {
  if (!qui) return duProjet;
  if (duCompte) return duCompte;
  if (duProjet && (!duProjet.oauth || qui.proprietaire)) return duProjet;
  return duProjet || MODELES_OAUTH.some((m) => m.nomDansLApp === nom) ? 'a_relier' : null;
}

type Issue<T> = { readonly ok: true; readonly valeur: T } | { readonly ok: false; readonly raison: string };

async function lireLeCompteRelie(base: SupabaseClient, projet: string, compte: string, nom: string, s: Scellement): Promise<Issue<Connecteur | null>> {
  const r = await base.from('vavi_comptes_relies').select('valeur').eq('projet', projet).eq('compte', compte).eq('nom', nom).maybeSingle<{ valeur: string }>();
  if (r.error) return { ok: false, raison: r.error.message };
  if (!r.data) return { ok: true, valeur: null };
  const o = s.ouvrir(projet, secretDuCompteRelie(compte, nom), r.data.valeur);
  return o.lu ? duSecret(o.valeur) : { ok: false, raison: o.pourquoi };
}

/** Garde le compte relié d'une personne (relier, renouveler, marquer perdu). */
export async function garderUnCompteRelie(base: SupabaseClient, projet: string, compte: string, c: Connecteur, s: Scellement): Promise<Lu<true>> {
  const r = await base.from('vavi_comptes_relies').upsert({ projet, compte, nom: c.nom, valeur: s.sceller(projet, secretDuCompteRelie(compte, c.nom), enSecret(c)), modifie_le: new Date().toISOString() });
  return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: true };
}

/** Les comptes reliés d'une personne, ouverts (ce que l'app lui montre). */
export async function lesComptesReliesDe(base: SupabaseClient, projet: string, compte: string, s: Scellement): Promise<Lu<readonly Connecteur[]>> {
  const r = await base.from('vavi_comptes_relies').select('nom, valeur').eq('projet', projet).eq('compte', compte).returns<{ nom: string; valeur: string }[]>();
  if (r.error) return { lu: false, pourquoi: r.error.message };
  return { lu: true, valeur: r.data.flatMap((x) => {
    const o = s.ouvrir(projet, secretDuCompteRelie(compte, x.nom), x.valeur);
    const c = o.lu ? duSecret(o.valeur) : null;
    return c?.ok ? [c.valeur] : [];
  }) };
}

/** Les comptes de l'app qui ont relié ce connecteur (un agent du propriétaire les parcourt). */
export async function lesComptesQuiOntRelie(base: SupabaseClient, projet: string, nom: string): Promise<Lu<readonly string[]>> {
  const r = await base.from('vavi_comptes_relies').select('compte').eq('projet', projet).eq('nom', nom).order('modifie_le').limit(1000).returns<{ compte: string }[]>();
  return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: r.data.map((x) => x.compte) };
}

export function lesConnecteursDuProjet(base: SupabaseClient, projet: string, s: Scellement, qui: Qui | null = null): DependancesDeLAppel {
  // D'où vient chaque connecteur lu : son renouvellement est gardé au même endroit.
  const duCompte = new Set<string>();
  const garder = (c: Connecteur) => (qui?.compte && duCompte.has(c.nom) ? garderUnCompteRelie(base, projet, qui.compte, c, s) : garderUnConnecteur(base, projet, c, s));
  return {
    async noms() {
      const r = await base.from('vavi_secrets').select('nom').eq('projet', projet).returns<{ nom: string }[]>();
      if (r.error) return { ok: false, raison: r.error.message };
      const noms = new Set(r.data.map((x) => connecteurDuSecret(x.nom)).filter((n): n is string => n !== null));
      if (qui?.compte) {
        const c = await base.from('vavi_comptes_relies').select('nom').eq('projet', projet).eq('compte', qui.compte).returns<{ nom: string }[]>();
        if (!c.error) for (const x of c.data) noms.add(x.nom);
      }
      return { ok: true, valeur: [...noms] };
    },
    async lire(nom) {
      const c = qui?.compte ? await lireLeCompteRelie(base, projet, qui.compte, nom, s) : { ok: true as const, valeur: null };
      if (!c.ok) return c;
      const t = await unSecret(base, projet, secretDuConnecteur(nom), s);
      if (!t.ok) return t;
      const p = t.valeur === null ? null : duSecret(t.valeur);
      if (p && !p.ok) return p;
      const choisi = choisirLeConnecteur(nom, c.valeur, p?.valeur ?? null, qui);
      if (choisi && choisi !== 'a_relier' && choisi === c.valeur) duCompte.add(nom); else duCompte.delete(nom);
      return { ok: true, valeur: choisi };
    },
    sortir: fetchSortant,
    async renouveler(c) {
      if (!c.oauth) return { ok: false, perdue: false, raison: 'not a connected account' };
      const client = await leClientDuProjet(base, projet, c.oauth.fournisseur, s);
      if (!client) return { ok: false, perdue: false, raison: `the owner's ${FOURNISSEURS[c.oauth.fournisseur].libelle} OAuth client is missing: the owner pastes it again in the vavi console (Connectors)` };
      const r = await renouvelerLAutorisation(c.oauth, client, fetchSortant);
      if (!r.ok) {
        if (r.perdue) await garder({ ...c, oauth: { ...c.oauth, perdue: true } });
        return r;
      }
      const neuf: Connecteur = { ...c, oauth: r.valeur };
      const g = await garder(neuf);
      // Non gardé : l'appel part quand même avec le jeton neuf ; le suivant renouvellera encore.
      if (!g.lu) console.warn(`[connecteur] ${projet.slice(0, 8)} ${c.nom} renouvelé mais non gardé : ${g.pourquoi}`);
      return { ok: true, valeur: neuf };
    },
  };
}
