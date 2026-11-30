'use server';
/**
 * Inviter son client dans le projet (Antoine, 30/11 : des freelances qui livrent un site) : le PROPRIÉTAIRE seul invite ou
 * retire une adresse ; l'invitée reçoit un courriel avec le lien, se connecte à vavi avec cette adresse, et ne touche que
 * les textes et les images (`lib/projets/les-invites.ts`).
 */
import { redirect } from 'next/navigation';
import { laConsole } from '@/app/_partage/la-console';
import { adresseDeLaPlateforme } from '@/lib/mcp/l-adresse';
import { leCourrierDeLaPlateforme } from '@/lib/formulaires/sur-supabase';
import { inviter, lAdresseDeLInvite, retirer } from '@/lib/projets/les-invites';
import { laMarque, laMarqueSeMontre } from '@/lib/projets/la-marque';
import { lEtatDuCompte } from '@/lib/abonnements/l-abonnement';
import { lesAbonnementsReels } from '@/app/_partage/les-abonnements-reels';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const retour = (id: string, q: Record<string, string>): never => redirect(`/projets/${id}/gerer?${new URLSearchParams(q)}#inviter`);

async function leProprietaire(id: string) {
  if (!ID.test(id)) redirect('/projets');
  const c = await laConsole(`/projets/${id}/gerer`);
  const p = await c.projets.lire(c.compte, id);
  if (!p.lu) retour(id, { erreur: 'panne' });
  if (!p.lu || !p.valeur) redirect('/projets');
  return { c, nom: p.valeur.nom };
}

export async function inviterUnClient(id: string, f: FormData) {
  const { c, nom } = await leProprietaire(id);
  const a = lAdresseDeLInvite(f.get('courriel'));
  if (!a) retour(id, { erreur: 'mal_forme', detail: c.langue === 'fr' ? 'cette adresse de courriel ne se lit pas.' : 'this e-mail address cannot be read.' });
  if (a === c.courriel.toLowerCase()) retour(id, { erreur: 'mal_forme', detail: c.langue === 'fr' ? 'c’est votre propre adresse.' : 'this is your own address.' });
  const r = await inviter(c.base, id, a!);
  if (!r.lu) retour(id, { erreur: 'panne' });
  if (r.lu && !r.valeur) retour(id, { erreur: 'mal_forme', detail: c.langue === 'fr' ? 'ce projet a déjà 10 invités.' : 'this project already has 10 guests.' });
  const lien = `${adresseDeLaPlateforme()}/connexion?suite=${encodeURIComponent(`/projets/${id}/gerer`)}`;
  const courrier = leCourrierDeLaPlateforme();
  // Une agence (30/11) invite sous son nom ; sinon l'adresse du propriétaire.
  const [n, e] = await Promise.all([laMarque(c.base, c.compte), lEtatDuCompte(lesAbonnementsReels(), c.compte)]);
  const marque = n.lu && n.valeur && e.lu && laMarqueSeMontre(e.valeur) ? n.valeur : null;
  const qui = marque ?? (c.courriel || 'Le propriétaire du site');
  const envoye = courrier ? await courrier({ a: a!, repondreA: c.courriel || null,
    sujet: `${qui} vous invite à modifier « ${nom} »`,
    texte: [`Bonjour,`, '', `${qui} vous invite à modifier les textes et les images de « ${nom} ».`, '',
      `Ouvrez ce lien et connectez-vous avec cette adresse (${a}) : ${lien}`, '',
      'Vous cliquez sur un texte du site pour le réécrire, ou sur une photo pour la remplacer ; le reste du site ne change pas.', '', `— ${marque ?? 'vavi'}`].join('\n') }).catch(() => false) : false;
  console.log(`[console] ${id.slice(0, 8)} invité ajouté (courriel ${envoye ? 'envoyé' : 'non envoyé'})`);
  retour(id, { fait: envoye ? 'invite' : 'invite_sans_courriel', lien });
}

export async function retirerUnInvite(id: string, courriel: string) {
  const { c } = await leProprietaire(id);
  const a = lAdresseDeLInvite(courriel);
  if (!a) retour(id, { erreur: 'mal_forme' });
  const r = await retirer(c.base, id, a!);
  retour(id, r.lu ? { fait: 'retire' } : { erreur: 'panne' });
}
