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

/**
 * L'invité avec son Claude (Antoine, 20/12) : un branchement de SON compte au projet où le propriétaire lui a donné le
 * droit « claude ». Le droit est relu à chaque appel de Claude (`leCompteQuiAgit`) : décoché, l'accès tombe.
 */
export async function brancherMonClaude(projet: string) {
  const c = await laConsole('/projets');
  const r = await branchementsSurSupabase(c.base).creerPourUnInvite(c.compte, c.courriel, projet);
  if (!r.lu) console.error(`[MCP] branchement d'invité non créé : ${r.pourquoi}`);
  redirect(r.lu ? `/projets?branchement=${r.valeur}#partages` : '/projets?branchement=echec#partages');
}

export async function retirerUnBranchement(attache: string) {
  const c = await laConsole('/projets');
  const r = await branchementsSurSupabase(c.base).retirer(c.compte, attache);
  if (!r.lu) console.error(`[MCP] branchement non retiré : ${r.pourquoi}`);
  redirect(r.lu ? '/projets?branchement=retire#branchements' : '/projets?branchement=echec#branchements');
}
