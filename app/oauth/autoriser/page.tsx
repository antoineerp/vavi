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

export const dynamic = 'force-dynamic';

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const client = lireUnClient(q.client_id);
  const retour = typeof q.redirect_uri === 'string' ? q.redirect_uri : '';
  let demande: DemandeLue | null = null;
  if (client.lu && client.valeur.redirections.includes(retour)) {
    demande = { nom: client.valeur.nom, hote: new URL(retour).host };
    // La tentative de brancher vavi, notée à l'ouverture (`les-tentatives-du-connecteur.ts`) ; jamais elle ne retarde la page.
    const empreinte = lEmpreinteDeLaTentative(q.client_id, q.code_challenge);
    if (empreinte) { try { void noterUneTentative(clientDeService(), empreinte, null).catch(() => undefined); } catch { /* base absente : rien */ } }
  }
  return <LaPageDAutorisation demande={demande} />;
}
