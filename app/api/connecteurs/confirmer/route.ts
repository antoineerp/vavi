/**
 * POST /api/connecteurs/confirmer — le clic « Relier » de la page d'accord (`l-accord.ts`) : l'accord scellé (10 min) est
 * gardé pour CE compte de l'app, dans ce projet (`vavi_comptes_relies`), puis retour dans l'app (`vavi_relie=ok`).
 * Rien d'autre n'écrit une ligne de cette table pour un utilisateur.
 */
import { NextResponse } from 'next/server';
import { clientDeService } from '@/lib/supabase/service';
import { duSecret } from '@/lib/connecteurs/les-connecteurs';
import { garderUnCompteRelie } from '@/lib/connecteurs/les-connecteurs-du-projet';
import { lireUnAccord, ouvrirUnSecret, scellerUnSecret } from '@/lib/mcp/les-jetons';
import { adresseDeLaPlateforme } from '@/lib/mcp/l-adresse';
import { retourDansLApp } from '../l-accord';

export const dynamic = 'force-dynamic';

export async function POST(requete: Request) {
  const f = await requete.formData().catch(() => null);
  const a = lireUnAccord(f?.get('accord'));
  if (!a.lu || !a.valeur.liaison.retour) return NextResponse.redirect(adresseDeLaPlateforme(), 303);
  const { liaison } = a.valeur;
  const retour = liaison.retour as string;
  const c = duSecret(a.valeur.connecteur);
  if (!c.ok) return NextResponse.redirect(retourDansLApp(retour, { vavi_relie: 'echec' }), 303);
  const g = await garderUnCompteRelie(clientDeService(), liaison.projet, liaison.compte, c.valeur, { ouvrir: ouvrirUnSecret, sceller: scellerUnSecret });
  if (!g.lu) return NextResponse.redirect(retourDansLApp(retour, { vavi_relie: 'echec', nom: c.valeur.nom }), 303);
  console.log(`[connecteur] ${liaison.projet.slice(0, 8)} ${c.valeur.nom} relié par un utilisateur`);
  return NextResponse.redirect(retourDansLApp(retour, { vavi_relie: 'ok', nom: c.valeur.nom }), 303);
}
