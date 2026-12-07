'use server';
/**
 * « Un branchement par client » (Antoine, 06/12) : créer ou retirer un connecteur de Claude lié à UN projet
 * (`lib/mcp/la-portee.ts`). Retiré, son accès tombe au prochain appel de Claude.
 */
import { redirect } from 'next/navigation';
import { laConsole } from '@/app/_partage/la-console';
import { branchementsSurSupabase, estUneAttache } from '@/lib/mcp/la-portee';

export async function creerUnBranchement(formulaire: FormData) {
  const c = await laConsole('/projets');
  const choix = String(formulaire.get('projet') ?? 'nouveau');
  const r = await branchementsSurSupabase(c.base).creer(c.compte, estUneAttache(choix) ? choix : null);
  if (!r.lu) console.error(`[MCP] branchement non créé : ${r.pourquoi}`);
  redirect(r.lu ? `/projets?branchement=${r.valeur}#branchements` : '/projets?branchement=echec#branchements');
}

export async function retirerUnBranchement(attache: string) {
  const c = await laConsole('/projets');
  const r = await branchementsSurSupabase(c.base).retirer(c.compte, attache);
  if (!r.lu) console.error(`[MCP] branchement non retiré : ${r.pourquoi}`);
  redirect(r.lu ? '/projets?branchement=retire#branchements' : '/projets?branchement=echec#branchements');
}
