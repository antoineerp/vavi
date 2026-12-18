'use server';
/** Les gestes de la console sur les comptes de l'app : déconnecter un compte partout, donner ou retirer un rôle déclaré. Le projet est vérifié au compte connecté ; dans l'espace du client, à qui a le droit `utilisateurs` (07/12). */
import { redirect } from 'next/navigation';
import { laConsoleDuGeste } from '@/app/_partage/la-console';
import { schemaDuProjet } from '@/lib/relais/le-schema-d-une-app';
import { changerUnRole, deconnecterPartout, inviterAvecUnRole, leCourrierDInvitation, lesComptesSurSupabase, unRoleDeclare } from '@/lib/donnees/les-comptes-de-l-app';
import { unCodeDInvitation } from '@/lib/comptes/les-comptes';
import { lesComptesReels } from '@/app/_partage/les-comptes-reels';
import { adresseDeLApp, adressePubliqueDeLApp } from '@/app/_partage/l-adresse-des-apps';
import { leCourrierDeLaPlateforme } from '@/lib/formulaires/sur-supabase';
import { leManifesteStocke } from '@/lib/projets/l-arbre-d-un-projet';
import { relierUneFiche } from '@/lib/donnees/les-fiches';
import { donneesSurSupabase } from '@/lib/donnees/sur-supabase';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const retour = (id: string, q: Record<string, string>): never => redirect(`/projets/${id}/utilisateurs?${new URLSearchParams(q)}`);

export async function deconnecter(id: string, compte: string) {
  if (!ID.test(id) || !ID.test(compte)) redirect('/projets');
  const { c } = await laConsoleDuGeste(id, `/projets/${id}/utilisateurs`, 'utilisateurs');
  const p = await c.projets.lire(c.compte, id);
  const schema = schemaDuProjet(id);
  if (!p.lu || !p.valeur || !schema) retour(id, { erreur: 'panne' });
  const r = await deconnecterPartout(c.base, schema!, compte);
  if (r.lu && r.valeur) console.log(`[utilisateurs] ${id.slice(0, 8)} un compte déconnecté partout`);
  retour(id, r.lu && r.valeur ? { fait: 'deconnecte' } : { erreur: 'panne' });
}

/** Donner (formulaire : `role`) ou retirer un rôle d'app.json à un compte de l'app. */
export async function changerLeRole(id: string, compte: string, donner: boolean, roleRetire: string | null, f: FormData) {
  if (!ID.test(id) || !ID.test(compte)) redirect('/projets');
  const { c } = await laConsoleDuGeste(id, `/projets/${id}/utilisateurs`, 'utilisateurs');
  const [p, fichiers] = await Promise.all([c.projets.lire(c.compte, id), c.projets.fichiers(c.compte, id)]);
  const schema = schemaDuProjet(id);
  if (!p.lu || !p.valeur || !schema || !fichiers.lu) retour(id, { erreur: 'panne' });
  const m = fichiers.lu ? leManifesteStocke(fichiers.valeur.get('app.json')) : null;
  const declares = m?.lu ? m.manifeste.roles.map((r) => r.nom) : [];
  const role = donner ? String(f.get('role') ?? '') : (roleRetire ?? '');
  if (!unRoleDeclare(role, declares)) retour(id, { erreur: 'role_inconnu' });
  const r = await changerUnRole(c.base, schema!, compte, role, donner);
  if (r.lu && r.valeur) console.log(`[utilisateurs] ${id.slice(0, 8)} rôle ${donner ? 'donné' : 'retiré'}`);
  retour(id, r.lu && r.valeur ? { fait: donner ? 'role_donne' : 'role_retire' } : r.lu ? { erreur: 'compte_inconnu' } : { erreur: 'roles_non_poses' });
}

/**
 * Inviter une adresse avec un rôle d'app.json (formulaire : `email`, `role`), ou retirer une invitation. L'invité REÇOIT un
 * courriel au nom du site, avec le lien qui ouvre l'app déjà connecté (`unCodeDInvitation`) ; réinviter la même adresse le
 * renvoie, et l'écran dit ce qui est parti (Antoine, 18/12 : « aucun mail n'est reçu » ; « réinviter ne fait rien, sans
 * le dire »). CE QU'IL REMPLACE : l'invitation posée en silence, que la personne devait deviner.
 */
export async function changerLInvitation(id: string, inviter: boolean, retiree: { readonly email: string; readonly role: string } | null, f: FormData) {
  if (!ID.test(id)) redirect('/projets');
  const { c } = await laConsoleDuGeste(id, `/projets/${id}/utilisateurs`, 'utilisateurs');
  const [p, fichiers] = await Promise.all([c.projets.lire(c.compte, id), c.projets.fichiers(c.compte, id)]);
  const schema = schemaDuProjet(id);
  if (!p.lu || !p.valeur || !schema || !fichiers.lu) retour(id, { erreur: 'panne' });
  const m = fichiers.lu ? leManifesteStocke(fichiers.valeur.get('app.json')) : null;
  const declares = m?.lu ? m.manifeste.roles : [];
  const email = inviter ? String(f.get('email') ?? '').trim().toLowerCase() : (retiree?.email ?? '');
  const role = inviter ? String(f.get('role') ?? '') : (retiree?.role ?? '');
  if (!unRoleDeclare(role, declares.map((r) => r.nom))) retour(id, { erreur: 'role_inconnu' });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) retour(id, { erreur: 'adresse_invalide' });
  // Déjà invitée à ce rôle : la base n'y change rien, mais le courriel repart, et l'écran le dit.
  const avant = inviter ? await lesComptesSurSupabase(c.base, schema!, Date.now()) : null;
  const deja = Boolean(avant?.lu && avant.valeur.invitations?.some((x) => x.email.toLowerCase() === email && x.role === role));
  const r = await inviterAvecUnRole(c.base, schema!, email, role, inviter);
  if (!r.lu || !r.valeur) retour(id, { erreur: 'roles_non_poses' });
  if (!inviter) { console.log(`[utilisateurs] ${id.slice(0, 8)} invitation retirée`); retour(id, { fait: 'invitation_retiree' }); }
  // Le site en ligne s'il l'est, sinon son aperçu : la porte du site (`/connexion`), jamais vavi.
  const site = p.lu && p.valeur ? p.valeur.nom : '';
  const adresse = (p.lu && p.valeur?.enLigneEmpreinte ? await adressePubliqueDeLApp(id) : adresseDeLApp(id, 'apercu')).split('#')[0]!.replace(/\/$/, '');
  const d = lesComptesReels();
  const code = d ? await unCodeDInvitation(d, { app: schema!, email }).catch(() => null) : null;
  const lien = `${adresse}/connexion${code?.ok ? `#vavi=${code.valeur}` : ''}`;
  const courrier = leCourrierDeLaPlateforme();
  const libelle = declares.find((x) => x.nom === role)?.libelle ?? role;
  const { sujet, texte } = leCourrierDInvitation({ site, role: libelle, lien, code: Boolean(code?.ok), langue: c.langue });
  const envoye = courrier ? await courrier({ a: email, repondreA: c.courriel || null, nom: site, sujet, texte }).catch(() => false) : false;
  console.log(`[utilisateurs] ${id.slice(0, 8)} invitation ${deja ? 'renvoyée' : 'posée'} (courriel ${envoye ? 'envoyé' : 'non envoyé'})`);
  // Sans courriel, le lien sans code (la porte du site) se donne à la main : le code ne s'affiche jamais.
  retour(id, envoye ? { fait: deja ? 'invitation_renvoyee' : 'invite', a: email } : { fait: 'invite_sans_courriel', a: email, lien: `${adresse}/connexion` });
}

/** Relier une fiche (formulaire : `ligne` ; vide : délier) d'une table de fiches d'app.json au compte. */
export async function relierLaFiche(id: string, compte: string, table: string, f: FormData) {
  if (!ID.test(id) || !ID.test(compte) || !/^[a-z_][a-z0-9_]{0,62}$/.test(table)) redirect('/projets');
  const { c } = await laConsoleDuGeste(id, `/projets/${id}/utilisateurs`, 'utilisateurs');
  const [p, fichiers] = await Promise.all([c.projets.lire(c.compte, id), c.projets.fichiers(c.compte, id)]);
  const schema = schemaDuProjet(id);
  const m = fichiers.lu ? leManifesteStocke(fichiers.valeur.get('app.json')) : null;
  if (!p.lu || !p.valeur || !schema || !m?.lu) retour(id, { erreur: 'panne' });
  const ligne = String(f.get('ligne') ?? '');
  if (ligne && !ID.test(ligne)) retour(id, { erreur: 'fiche_prise' });
  const r = await relierUneFiche(donneesSurSupabase(c.base), m!.lu ? m!.manifeste : (null as never), schema!, c.compte, table, compte, ligne || null);
  if ('refus' in r) { if (r.pourquoi) console.error(`[utilisateurs] ${id.slice(0, 8)} fiche : ${r.pourquoi}`); retour(id, { erreur: r.refus }); }
  console.log(`[utilisateurs] ${id.slice(0, 8)} fiche ${ligne ? 'reliée' : 'déliée'}`);
  retour(id, { fait: ligne ? 'fiche_reliee' : 'fiche_deliee' });
}
