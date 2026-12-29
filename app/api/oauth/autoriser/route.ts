/**
 * /api/oauth/autoriser — ce que la page « Autoriser Claude » envoie : le client, son retour, le défi PKCE, la ressource
 * et la session vavi de la personne. La règle : `lib/mcp/l-autorisation.ts`.
 */
import { autoriser } from '@/lib/mcp/l-autorisation';
import { compteDeLaSession, leCourrielDuCompte, lesBranchementsReels } from '@/lib/mcp/le-contexte-reel';
import { adresseDeLaPlateforme } from '@/lib/mcp/l-adresse';
import { lEmpreinteDeLaTentative } from '@/lib/administration/les-tentatives-du-connecteur';
import { leCompteApresLAccord, noterUneTentative } from '@/lib/administration/sur-supabase';
import { laLangueConnue, montrerLeGuideApresLAccord } from '@/lib/administration/le-premier-pas';
import { clientDeService } from '@/lib/supabase/service';
import { lAdresseDuClient, LIMITES, tropDAppels, uneFenetre } from '@/lib/mcp/les-limites';

const FENETRE = uneFenetre(LIMITES.autoriser);

export async function POST(requete: Request) {
  // Seule la page « Autoriser Claude » de vavi envoie ici : une autre origine est refusée (vague 0).
  const origine = requete.headers.get('origin');
  if (origine && origine !== new URL(adresseDeLaPlateforme()).origin) return Response.json({ error: 'origine refusée' }, { status: 403 });
  const limite = FENETRE.passe(lAdresseDuClient(requete.headers));
  if (!limite.passe) return tropDAppels(limite.apres, { error: `réessayez dans ${limite.apres} s` });
  const corps = await requete.json().catch(() => ({}));
  const r = await autoriser(corps, { compteDeLaSession, branchements: lesBranchementsReels(), courrielDuCompte: leCourrielDuCompte });
  if (!r.lu) return Response.json({ error: r.pourquoi }, { status: 403 });
  console.log(`[MCP] Claude autorisé sur le compte ${r.valeur.compte.slice(0, 8)}`);
  const o = (corps && typeof corps === 'object' ? corps : {}) as Record<string, unknown>;
  const empreinte = lEmpreinteDeLaTentative(o.client_id, o.code_challenge);
  if (empreinte) await noterUneTentative(clientDeService(), empreinte, r.valeur.compte).catch(() => undefined);
  // Le premier pas après l'accord (29/12, `le-premier-pas.ts`) : la langue du navigateur gardée sur le compte s'il n'en a
  // pas (le courriel de relance l'écrira dans la bonne), et le guide montré à qui n'a encore aucun projet. Rien de cela ne
  // retarde ni n'empêche le retour vers Claude.
  const guide = await (async () => {
    try {
      const base = clientDeService();
      const langue = laLangueConnue(o.langue);
      const u = await base.auth.admin.getUserById(r.valeur.compte);
      const meta = (u.data?.user?.user_metadata ?? {}) as Record<string, unknown>;
      if (langue && !laLangueConnue(meta.langue)) await base.auth.admin.updateUserById(r.valeur.compte, { user_metadata: { ...meta, langue } });
      const etat = await leCompteApresLAccord(base, r.valeur.compte, u.data?.user?.email ?? null);
      return etat ? montrerLeGuideApresLAccord(etat) : false;
    } catch { return false; }
  })();
  return Response.json({ redirection: r.valeur.redirection, ...(guide ? { premierPas: true } : {}) });
}
