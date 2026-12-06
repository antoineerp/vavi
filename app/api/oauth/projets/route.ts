/**
 * /api/oauth/projets — les projets du compte connecté sur la page « Autoriser Claude », pour choisir celui que Claude
 * ouvrira (`lib/mcp/la-portee.ts`, 06/12) : leur id et leur nom, rien d'autre. Même porte que `/api/oauth/autoriser`.
 */
import { compteDeLaSession } from '@/lib/mcp/le-contexte-reel';
import { adresseDeLaPlateforme } from '@/lib/mcp/l-adresse';
import { projetsSurSupabase } from '@/lib/projets/les-projets';
import { clientDeService } from '@/lib/supabase/service';
import { lAdresseDuClient, LIMITES, tropDAppels, uneFenetre } from '@/lib/mcp/les-limites';

const FENETRE = uneFenetre(LIMITES.autoriser);

export async function POST(requete: Request) {
  const origine = requete.headers.get('origin');
  if (origine && origine !== new URL(adresseDeLaPlateforme()).origin) return Response.json({ error: 'origine refusée' }, { status: 403 });
  const limite = FENETRE.passe(lAdresseDuClient(requete.headers));
  if (!limite.passe) return tropDAppels(limite.apres, { error: `réessayez dans ${limite.apres} s` });
  const corps = (await requete.json().catch(() => ({}))) as { jeton?: unknown };
  const compte = typeof corps.jeton === 'string' && corps.jeton ? await compteDeLaSession(corps.jeton) : null;
  if (!compte) return Response.json({ error: 'connectez-vous avec votre compte vavi' }, { status: 403 });
  const l = await projetsSurSupabase(clientDeService()).lister(compte);
  if (!l.lu) return Response.json({ error: 'vos projets n’ont pas pu être lus' }, { status: 503 });
  return Response.json({ projets: l.valeur.map((p) => ({ id: p.id, nom: p.nom })) }, { headers: { 'cache-control': 'no-store' } });
}
