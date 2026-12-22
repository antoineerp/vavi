'use server';
/**
 * Inviter son client dans le projet (Antoine, 30/11 : des freelances qui livrent un site) : le PROPRIÉTAIRE seul invite ou
 * retire une adresse, et coche ce qu'elle voit ; l'invitée reçoit un courriel au nom du site (ou de l'agence) avec
 * l'adresse de l'administration du site (`<site>/manage`, l'espace du client), jamais celle de vavi
 * (`lib/projets/les-invites.ts`, `lib/projets/l-espace-du-client.ts`).
 */
import { redirect } from 'next/navigation';
import { laConsole, laConsoleDuProjet } from '@/app/_partage/la-console';
import { adresseMontreeDeLApp } from '@/app/_partage/l-adresse-des-apps';
import { leCourrierDeLaPlateforme } from '@/lib/formulaires/sur-supabase';
import { inviter, lAdresseDeLInvite, lesDroitsLus, lesInvites, retirer } from '@/lib/projets/les-invites';
import { ADRESSE_DE_L_ESPACE } from '@/lib/projets/l-espace-du-client';
import { laMarque, laMarqueSeMontre } from '@/lib/projets/la-marque';
import { lEtatDuCompte } from '@/lib/abonnements/l-abonnement';
import { lesAbonnementsReels } from '@/app/_partage/les-abonnements-reels';
import { adresseDeLaPlateforme } from '@/lib/mcp/l-adresse';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const retour = (id: string, q: Record<string, string>): never => redirect(`/projets/${id}/gerer?${new URLSearchParams({ ...q, cible: 'inviter' })}#inviter`);

async function leProprietaire(id: string) {
  if (!ID.test(id)) redirect('/projets');
  const c = await laConsoleDuProjet(id, `/projets/${id}/gerer`);
  const p = await c.projets.lire(c.compte, id);
  if (!p.lu) retour(id, { erreur: 'panne' });
  if (!p.lu || !p.valeur) redirect('/projets');
  return { c, nom: p.valeur.nom, enLigne: Boolean(p.valeur.enLigneEmpreinte) };
}

export async function inviterUnClient(id: string, f: FormData) {
  const { c, nom, enLigne } = await leProprietaire(id);
  const a = lAdresseDeLInvite(f.get('courriel'));
  if (!a) retour(id, { erreur: 'mal_forme', detail: c.langue === 'fr' ? 'cette adresse de courriel ne se lit pas.' : 'this e-mail address cannot be read.' });
  if (a === c.courriel.toLowerCase()) retour(id, { erreur: 'mal_forme', detail: c.langue === 'fr' ? 'c’est votre propre adresse.' : 'this is your own address.' });
  const droits = lesDroitsLus(f.getAll('droits'));
  if (droits.length === 0) retour(id, { erreur: 'mal_forme', detail: c.langue === 'fr' ? 'cochez au moins ce que votre client peut voir.' : 'tick at least one thing your client can see.' });
  const avant = await lesInvites(c.base, id);
  const deja = avant.lu && avant.valeur.some((x) => x.courriel === a);
  const r = await inviter(c.base, id, a!, droits);
  if (!r.lu) retour(id, { erreur: 'panne' });
  if (r.lu && !r.valeur) retour(id, { erreur: 'mal_forme', detail: c.langue === 'fr' ? 'ce projet a déjà 10 invités.' : 'this project already has 10 guests.' });
  // L'administration du site, à SON adresse (le site en ligne, sinon son aperçu) : le client ne voit jamais vavi.
  const lien = `${(await adresseMontreeDeLApp(id, enLigne ? 'en_ligne' : 'apercu')).replace(/\/$/, '')}${ADRESSE_DE_L_ESPACE}`;
  const courrier = leCourrierDeLaPlateforme();
  // Une agence (30/11) invite sous son nom ; sinon au nom du site.
  const [n, e] = await Promise.all([laMarque(c.base, c.compte), lEtatDuCompte(lesAbonnementsReels(), c.compte)]);
  const marque = n.lu && n.valeur && e.lu && laMarqueSeMontre(e.valeur) ? n.valeur : null;
  const qui = marque ?? nom;
  const envoye = courrier ? await courrier({ a: a!, repondreA: c.courriel || null, nom: qui,
    sujet: `Votre espace pour gérer « ${nom} »`,
    texte: [`Bonjour,`, '', `${marque ? `${marque} vous ouvre` : 'Voici'} votre espace pour gérer « ${nom} » : ${lien}`, '',
      `Saisissez-y votre adresse (${a}) : vous recevez un lien pour entrer, sans mot de passe.`, '',
      // L'invité avec son Claude (20/12) : où brancher son propre compte Claude sur ce projet.
      ...(droits.includes('claude') ? [`Vous pouvez aussi demander vous-même les changements du site à Claude, avec votre propre compte Claude : ajoutez le connecteur vavi dans Claude et connectez-vous avec cette même adresse (${adresseDeLaPlateforme()}/projets) : le projet y est, comme dans la console.`, ''] : []),
      `— ${qui}`].join('\n') }).catch(() => false) : false;
  console.log(`[console] ${id.slice(0, 8)} invité ajouté, ${droits.join('+')} (courriel ${envoye ? 'envoyé' : 'non envoyé'})`);
  retour(id, envoye ? { fait: deja ? 'invite_renvoyee' : 'invite', a: a! } : { fait: 'invite_sans_courriel', lien });
}

export async function retirerUnInvite(id: string, courriel: string) {
  const { c } = await leProprietaire(id);
  const a = lAdresseDeLInvite(courriel);
  if (!a) retour(id, { erreur: 'mal_forme' });
  const r = await retirer(c.base, id, a!);
  retour(id, r.lu ? { fait: 'retire' } : { erreur: 'panne' });
}
