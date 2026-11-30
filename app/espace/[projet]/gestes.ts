'use server';
/**
 * Entrer dans l'espace du client (`/manage` du site, `lib/projets/l-espace-du-client.ts`, 30/11) : la personne donne son
 * adresse ; si elle a accès au projet (son propriétaire, ou une personne qu'il a invitée), un lien d'une heure part par
 * courriel, au nom du site (ou de l'agence). La réponse est la même dans tous les cas : rien ne dit qui a accès. Le
 * retour passe par le chemin interne de l'espace (`/espace/<id>`) : une action serveur rend sa redirection sans le
 * middleware, et `/manage` n'est qu'une réécriture.
 */
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { lEspaceIci, lesDroitsDansLEspace } from '@/app/_partage/la-console';
import { clientDeService } from '@/lib/supabase/service';
import { leCourrierDeLaPlateforme } from '@/lib/formulaires/sur-supabase';
import { lAdresseDeLInvite } from '@/lib/projets/les-invites';
import { DUREE_DU_LIEN_S, laCleDeLEspace, leJeton } from '@/lib/projets/l-espace-du-client';
import { leSiteDeLEspace } from '../la-mise-en-page';

/** Un lien par adresse et par minute au plus, pour ce serveur (rien n'inonde une boîte). */
const DERNIERS = new Map<string, number>();

export async function demanderLeLien(projet: string, f: FormData) {
  const e = await lEspaceIci();
  if (!e || e.projet !== projet) redirect(`/espace/${projet}`);
  const a = lAdresseDeLInvite(f.get('courriel'));
  if (!a) redirect(`/espace/${projet}?erreur=adresse`);
  const cle = laCleDeLEspace();
  const courrier = leCourrierDeLaPlateforme();
  if (!cle || !courrier) { console.log('[espace] lien impossible : clé des jetons ou courrier absents'); redirect(`/espace/${projet}?erreur=panne`); }
  const cleDuDernier = `${projet}:${a}`;
  const maintenant = Date.now();
  if ((DERNIERS.get(cleDuDernier) ?? 0) > maintenant - 60_000) redirect(`/espace/${projet}?fait=lien`);
  DERNIERS.set(cleDuDernier, maintenant);
  if (DERNIERS.size > 5000) DERNIERS.clear();
  const d = await lesDroitsDansLEspace(clientDeService(), projet, a!);
  if (d) {
    const s = await leSiteDeLEspace(projet, null);
    const hote = (await headers()).get('host') ?? '';
    const lien = `https://${hote}/manage/entrer?j=${encodeURIComponent(leJeton(cle!, 'lien', { projet, courriel: a!, expire: Math.floor(maintenant / 1000) + DUREE_DU_LIEN_S }))}`;
    const qui = s?.agence ?? s?.nom ?? hote;
    const ok = await courrier!({ a: a!, repondreA: null, nom: qui, sujet: `Votre lien pour gérer « ${s?.nom ?? hote} »`,
      texte: ['Bonjour,', '', `Pour entrer dans l’espace de gestion de « ${s?.nom ?? hote} », suivez ce lien (valable une heure) :`, lien, '',
        'Vous n’avez rien demandé ? Ignorez ce message.', '', `— ${qui}`].join('\n') }).catch(() => false);
    console.log(`[espace] ${projet.slice(0, 8)} lien ${ok ? 'envoyé' : 'non envoyé'}`);
  }
  redirect(`/espace/${projet}?fait=lien`);
}
