/**
 * /oauth/autoriser — le serveur lit la demande AVANT de montrer la page : l'assistant doit être inscrit, et l'adresse de
 * retour l'une des siennes ; la page dit son nom et l'hôte où la personne reviendra (vague 0, audit du 24/11 : le
 * consentement ne disait pas où partait le code). La décision reste prise par `/api/oauth/autoriser`.
 */
import { lireUnClient } from '@/lib/mcp/les-jetons';
import LaPageDAutorisation, { type DemandeLue } from './autoriser';
import { lEmpreinteDeLaTentative } from '@/lib/administration/les-tentatives-du-connecteur';
import { noterUneTentative } from '@/lib/administration/sur-supabase';
import { clientDeService } from '@/lib/supabase/service';
import { lAttacheDeLAdresse } from '@/lib/mcp/la-portee';
import { lesBranchementsReels } from '@/lib/mcp/le-contexte-reel';

/** Le projet qu'ouvre le connecteur lié que nomme la ressource (06/12) : son nom, `null` s'il reste à créer ; rien si
 * l'adresse n'est pas celle d'un branchement ou s'il ne se lit pas (la décision reste prise par `/api/oauth/autoriser`). */
async function leBranchementNomme(resource: unknown): Promise<{ readonly nom: string | null } | null> {
  const attache = lAttacheDeLAdresse(resource);
  if (!attache) return null;
  try {
    const b = await lesBranchementsReels().lire(attache);
    if (!b.lu || !b.valeur) return null;
    if (!b.valeur.projet) return { nom: null };
    const p = await clientDeService().from('vavi_projets').select('nom').eq('id', b.valeur.projet).maybeSingle();
    return { nom: (p.data?.nom as string | undefined) ?? null };
  } catch { return null; }
}

export const dynamic = 'force-dynamic';

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const client = lireUnClient(q.client_id);
  const retour = typeof q.redirect_uri === 'string' ? q.redirect_uri : '';
  let demande: DemandeLue | null = null;
  if (client.lu && client.valeur.redirections.includes(retour)) {
    demande = { nom: client.valeur.nom, hote: new URL(retour).host, lie: await leBranchementNomme(q.resource) };
    // La tentative de brancher vavi, notée à l'ouverture (`les-tentatives-du-connecteur.ts`) ; jamais elle ne retarde la page.
    const empreinte = lEmpreinteDeLaTentative(q.client_id, q.code_challenge);
    if (empreinte) { try { void noterUneTentative(clientDeService(), empreinte, null).catch(() => undefined); } catch { /* base absente : rien */ } }
  }
  return <LaPageDAutorisation demande={demande} />;
}
