/**
 * L'ENVOI GARDÉ — le seul chemin par lequel un message d'une app part chez le fournisseur du propriétaire : une page
 * (`capacites.courriel.envoyer`), un agent (`ctx.courriel.envoyer`) ou la console (« À valider »).
 *
 * Un message qui n'est pas un SERVICE rendu (une facture, une confirmation, une réponse à une demande : `service: true`)
 * est du démarchage, et la loi le tient :
 *   · une adresse de la liste d'opposition de l'app ne reçoit rien (dit, jamais tu) ;
 *   · chaque destinataire reçoit SON message, avec SON lien « ne plus recevoir » au pied et les en-têtes du désabonnement
 *     en un clic : un courriel de démarchage ne montre jamais les adresses des autres.
 * Un SMS ou un appel à un numéro de la liste est refusé.
 *
 * Neuf dans vavi (Antoine, 29/11). Remplace l'appel direct à `envoyer` (`lib/capacites/le-courriel.ts`) dans la route des
 * pages et la brique des agents.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { envoyer, type Appel, type Configuration, type Envoi, type Fournisseur } from '@/lib/capacites/le-courriel';
import { lAdresse, leLien, lePied, lesEntetes, type Canal, type Langue } from './la-desinscription';

export type Issue<T> = { readonly lu: true; readonly valeur: T } | { readonly lu: false; readonly pourquoi: string };

export interface LOpposition {
  /** Parmi ces adresses (déjà mises en forme), celles qui ne veulent plus rien recevoir de l'app. */
  opposees(projet: string, adresses: readonly string[]): Promise<Issue<ReadonlySet<string>>>;
  ajouter(projet: string, adresse: string, canal: Canal, source: 'lien' | 'console' | 'agent'): Promise<Issue<null>>;
  retirer(projet: string, adresse: string): Promise<Issue<null>>;
  lister(projet: string, limite: number): Promise<Issue<readonly { readonly adresse: string; readonly canal: Canal; readonly source: string; readonly depuis: string }[]>>;
}

export function lOppositionSurSupabase(base: SupabaseClient): LOpposition {
  return {
    async opposees(projet, adresses) {
      if (adresses.length === 0) return { lu: true, valeur: new Set() };
      const r = await base.from('vavi_opposition').select('adresse').eq('projet', projet).in('adresse', [...adresses]).returns<{ adresse: string }[]>();
      return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: new Set((r.data ?? []).map((x) => x.adresse)) };
    },
    async ajouter(projet, adresse, canal, source) {
      const r = await base.from('vavi_opposition').upsert({ projet, adresse, canal, source }, { onConflict: 'projet,adresse', ignoreDuplicates: true });
      return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: null };
    },
    async retirer(projet, adresse) {
      const r = await base.from('vavi_opposition').delete().eq('projet', projet).eq('adresse', adresse);
      return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: null };
    },
    async lister(projet, limite) {
      const r = await base.from('vavi_opposition').select('adresse, canal, source, depuis').eq('projet', projet).order('depuis', { ascending: false }).limit(limite)
        .returns<{ adresse: string; canal: Canal; source: string; depuis: string }[]>();
      return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: r.data ?? [] };
    },
  };
}

export interface CeQueLEnvoiSait {
  readonly projet: string;
  /** Le nom de l'app, dit au pied du message. */
  readonly app: string;
  readonly langue: Langue;
  /** Un service rendu (facture, confirmation, réponse) : ni lien ni liste. Tout le reste est du démarchage. */
  readonly service: boolean;
  readonly opposition: LOpposition;
  /** La clé des liens (`laCleDesLiens`) ; `null` : aucun démarchage ne part (le lien ne se signe pas). */
  readonly cle: Buffer | null;
  readonly plateforme: string;
}

export interface CourrielParti { readonly id: string | null; readonly fournisseur: Fournisseur; readonly envoyes: readonly string[]; readonly opposees: readonly string[] }

export async function envoyerUnCourriel(appel: Appel, c: Configuration, e: Envoi, s: CeQueLEnvoiSait): Promise<Issue<CourrielParti>> {
  if (s.service) {
    const r = await envoyer(appel, c, e);
    return r.lu ? { lu: true, valeur: { ...r.valeur, envoyes: e.a, opposees: [] } } : r;
  }
  if (!s.cle) return { lu: false, pourquoi: 'the unsubscribe link cannot be signed (VAVI_CLE_DES_JETONS of vavi is missing): no marketing email leaves' };
  const o = await s.opposition.opposees(s.projet, e.a);
  if (!o.lu) return { lu: false, pourquoi: `the opt-out list of the app could not be read (${o.pourquoi})` };
  const restent = e.a.filter((x) => !o.valeur.has(x));
  const opposees = e.a.filter((x) => o.valeur.has(x));
  if (restent.length === 0) return { lu: false, pourquoi: `${opposees.join(', ')} asked to receive no more messages from this app (opt-out list, console « À valider »)` };
  const envoyes: string[] = [];
  let dernier: { id: string | null; fournisseur: Fournisseur } | null = null;
  for (const a of restent) {
    const lien = leLien(s.cle, s.plateforme, s.projet, a);
    const r = await envoyer(appel, c, { ...e, a: [a], texte: `${e.texte}${lePied(s.langue, s.app, lien)}`, entetes: { ...(e.entetes ?? {}), ...lesEntetes(lien) } });
    if (!r.lu) return { lu: false, pourquoi: envoyes.length ? `${r.pourquoi} (already sent to ${envoyes.join(', ')})` : r.pourquoi };
    envoyes.push(a);
    dernier = r.valeur;
  }
  return { lu: true, valeur: { id: dernier!.id, fournisseur: dernier!.fournisseur, envoyes, opposees } };
}

/** Un SMS ou un appel : refusé si le numéro est dans la liste (sauf un service rendu). */
export async function leNumeroPeutRecevoir(numero: string, s: Pick<CeQueLEnvoiSait, 'projet' | 'service' | 'opposition'>): Promise<string | null> {
  if (s.service) return null;
  const n = lAdresse(numero);
  if (!n) return null;
  const o = await s.opposition.opposees(s.projet, [n.adresse]);
  if (!o.lu) return `the opt-out list of the app could not be read (${o.pourquoi})`;
  return o.valeur.has(n.adresse) ? `${n.adresse} asked to receive no more messages from this app (opt-out list)` : null;
}
