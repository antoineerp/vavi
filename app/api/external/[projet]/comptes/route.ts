/**
 * POST /api/external/<projet>/comptes — les comptes qu'un UTILISATEUR de l'app relie lui-même (Antoine, 28/11 : « les
 * mails du compte des utilisateurs ») : `capacites.connecteur.relier(nom)`, `.relies()`, `.retirer(nom)`.
 *  - `relier` : rend l'adresse de la page d'accord du fournisseur, par le client OAuth du PROPRIÉTAIRE (décision du 28/11),
 *    l'état scellé à ce compte, à ce projet et à l'adresse de l'app où revenir (tirée de l'adresse servie, jamais donnée) ;
 *  - `relies` : ce que cette personne a relié (le nom, le compte du fournisseur, s'il faut le relier à nouveau) ;
 *  - `retirer` : l'oublie.
 * Derrière la porte des capacités (`connecteur` déclarée, un compte membre de l'app). Aucun jeton ne revient jamais.
 */
import { laPorte, leCorpsJson, reponse } from '@/app/_partage/les-capacites-reelles';
import { laPersonneDuJeton } from '@/app/_partage/les-comptes-reels';
import { adresseDeLApp } from '@/app/_partage/l-adresse-des-apps';
import { clientDeService } from '@/lib/supabase/service';
import { leJeton } from '@/lib/capacites/la-porte';
import { adresseDAccord, MODELES_OAUTH, RETOUR_DE_LA_LIAISON, unVerificateur } from '@/lib/connecteurs/l-autorisation';
import { leClientDuProjet, lesComptesReliesDe } from '@/lib/connecteurs/les-connecteurs-du-projet';
import { ecrireUneLiaison, ouvrirUnSecret, scellerUnSecret } from '@/lib/mcp/les-jetons';
import { adresseDeLaPlateforme } from '@/lib/mcp/l-adresse';

export const dynamic = 'force-dynamic';

const SCELLEMENT = { ouvrir: ouvrirUnSecret, sceller: scellerUnSecret };

export async function POST(requete: Request, { params }: { params: Promise<{ projet: string }> }) {
  const { projet } = await params;
  const porte = await laPorte(requete, projet, 'connecteur', { fenetreS: 300, parProjet: 600, parCompte: 60 });
  if (!porte.ouverte) return reponse(porte.statut, porte.corps);
  if (!porte.compte) return reponse(401, { error: 'connexion requise', detail: 'a person connects their own account once signed in to the app' });
  const compte = porte.compte;
  const corps = await leCorpsJson(requete);
  const base = clientDeService();
  const nom = typeof corps.nom === 'string' ? corps.nom.toLowerCase().trim() : '';
  switch (corps.geste) {
    case 'relies': {
      const r = await lesComptesReliesDe(base, projet, compte, SCELLEMENT);
      if (!r.lu) return reponse(503, { error: 'base indisponible' });
      return reponse(200, { relies: r.valeur.map((c) => ({ nom: c.nom, compte: c.oauth?.compte ?? null, a_relier_a_nouveau: c.oauth?.perdue === true })) });
    }
    case 'retirer': {
      const r = await base.from('vavi_comptes_relies').delete().eq('projet', projet).eq('compte', compte).eq('nom', nom);
      if (r.error) return reponse(503, { error: 'base indisponible' });
      console.log(`[connecteur] ${projet.slice(0, 8)} ${nom} retiré par un utilisateur`);
      return reponse(200, { retire: nom });
    }
    case 'relier': {
      const m = MODELES_OAUTH.find((x) => x.nomDansLApp === nom);
      if (!m) return reponse(400, { error: 'compte inconnu', detail: `the accounts a person connects are: ${MODELES_OAUTH.map((x) => x.nomDansLApp).join(', ')}` });
      const client = await leClientDuProjet(base, projet, m.fournisseur, SCELLEMENT);
      if (!client) return reponse(409, { error: 'client absent', detail: `the owner pastes the app's Google OAuth client in the vavi console (Connectors) first` });
      const chemin = typeof corps.chemin === 'string' && /^\/[\w\-./]{0,200}$/.test(corps.chemin) ? corps.chemin : '/';
      const retour = `${adresseDeLApp(projet, corps.ou === 'apercu' ? 'apercu' : 'en_ligne').replace(/\/$/, '')}${chemin}`;
      const personne = await laPersonneDuJeton(leJeton(requete.headers.get('authorization')), projet);
      const verificateur = unVerificateur();
      const etat = ecrireUneLiaison({ projet, modele: m.id, compte, verificateur, retour, courriel: personne?.courriel ?? null });
      return reponse(200, { adresse: adresseDAccord(m, client, `${adresseDeLaPlateforme()}${RETOUR_DE_LA_LIAISON}`, etat, verificateur) });
    }
    default:
      return reponse(400, { error: 'geste inconnu', detail: 'relier, relies or retirer' });
  }
}
