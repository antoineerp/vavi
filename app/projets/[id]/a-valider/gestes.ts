'use server';
/**
 * Les gestes de l'écran « À valider » (`lib/demarchage`) : envoyer un message qu'un agent a préparé (corrigé ou non), l'écarter ;
 * ajouter une adresse à la liste « ne plus écrire », l'en retirer. Chacun vérifie le compte connecté et que le projet est
 * à lui, ou, dans l'espace du client, que la personne a le droit `a_valider` (07/12). Un message part par l'envoi gardé : son lien « ne plus recevoir » au pied, jamais à une adresse de la liste.
 */
import { redirect } from 'next/navigation';
import { laConsoleDuGeste } from '@/app/_partage/la-console';
import { lesSecretsDuProjet } from '@/app/_partage/les-capacites-reelles';
import { leManifesteStocke } from '@/lib/projets/l-arbre-d-un-projet';
import { leFournisseur, lireLEnvoi } from '@/lib/capacites/le-courriel';
import { envoyerLeSms, lireLeSms, lOperateur } from '@/lib/capacites/le-sms';
import { envoyerUnCourriel, leNumeroPeutRecevoir, lOppositionSurSupabase } from '@/lib/demarchage/l-envoi-garde';
import { laCleDesLiens, laLangueDe, laPlateforme, lAdresse } from '@/lib/demarchage/la-desinscription';
import { leMessage, marquer, prendre, type Apres } from '@/lib/demarchage/la-file-a-valider';
import { relireLaSaisie } from '@/lib/donnees/les-donnees';
import { leProjet as lesDonneesDuProjet } from '../donnees/le-projet';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const retour = (id: string, q: Record<string, string>): never => redirect(`/projets/${id}/a-valider?${new URLSearchParams(q)}`);

/** Le propriétaire, ou dans l'espace du client la personne qui a le droit `a_valider` (07/12), au nom du propriétaire. */
async function laConsoleDuProjet(id: string) {
  if (!ID.test(id)) redirect('/projets');
  const { c, p } = await laConsoleDuGeste(id, `/projets/${id}/a-valider`, 'a_valider');
  if (!p.lu || !p.valeur) return retour(id, { erreur: 'panne' });
  return { c, nom: p.valeur.nom };
}

/** La ligne de l'app à changer après l'envoi, écrite comme une saisie du propriétaire. `null` : faite. */
async function appliquer(id: string, a: Apres, c: Parameters<typeof lesDonneesDuProjet>[1]): Promise<string | null> {
  const p = await lesDonneesDuProjet(id, c);
  if (!p.ok) return `la ligne n’a pas changé (${p.pourquoi})`;
  const t = p.tables.find((x) => x.nom === a.table);
  if (!t) return `la ligne n’a pas changé : app.json ne déclare pas la table « ${a.table} »`;
  // Seules les colonnes nommées : une case à cocher absente n'est pas décochée.
  const r = relireLaSaisie({ ...t, colonnes: t.colonnes.filter((c) => c.nom in a.valeurs) }, Object.fromEntries(Object.entries(a.valeurs).map(([k, v]) => [k, v === null ? '' : String(v)])), false);
  if (!r.ok) return `la ligne n’a pas changé : ${r.champ}, ${r.pourquoi}`;
  const e = await p.donnees.ecrire(p.schema, a.table, a.id, r.valeurs, p.compte, t.cycle ? t.cycle.ouverts : null);
  if (!e.lu) return `la ligne n’a pas changé : ${e.pourquoi}`;
  return e.valeur ? null : 'la ligne n’a pas changé : elle est figée par son état';
}

export async function envoyerLeMessage(id: string, message: string, formulaire: FormData) {
  if (!ID.test(message)) redirect('/projets');
  const { c, nom } = await laConsoleDuProjet(id);
  const m = await leMessage(c.base, id, message);
  if (!m.lu) return retour(id, { erreur: 'panne' });
  if (!m.valeur || m.valeur.etat !== 'a_valider') return retour(id, { fait: 'deja' });
  const x = m.valeur;
  // Ce que le propriétaire a corrigé, relu comme un envoi.
  const sujet = x.canal === 'courriel' ? String(formulaire.get('sujet') ?? x.sujet ?? '').slice(0, 200) : null;
  const texte = String(formulaire.get('texte') ?? x.texte).slice(0, 50_000);
  const relu = x.canal === 'courriel' ? lireLEnvoi({ to: x.a, subject: sujet, text: texte }) : lireLeSms({ to: x.a, body: texte });
  if (!relu.lu) return retour(id, { erreur: 'mal_forme', detail: relu.pourquoi });
  const opposition = lOppositionSurSupabase(c.base);
  const non = await leNumeroPeutRecevoir(x.a, { projet: id, service: false, opposition });
  if (non) {
    await marquer(c.base, id, message, 'refuse', 'cette adresse a demandé à ne plus recevoir de messages', { sujet, texte });
    return retour(id, { fait: 'oppose' });
  }
  const pris = await prendre(c.base, id, message);
  if (!pris.lu) return retour(id, { erreur: 'panne' });
  if (!pris.valeur) return retour(id, { fait: 'deja' });
  const secrets = lesSecretsDuProjet(id);
  let echec: string | null = null;
  if (x.canal === 'courriel') {
    const f = await leFournisseur(secrets);
    const fichiers = await c.projets.fichiers(c.compte, id);
    const man = fichiers.lu ? leManifesteStocke(fichiers.valeur.get('app.json')) : null;
    if (!f.lu) echec = f.pourquoi;
    else if (!f.valeur) echec = 'l’envoi de courriel n’est pas branché : posez la clé de votre fournisseur et COURRIEL_EXPEDITEUR dans « Clés secrètes »';
    else {
      const r = await envoyerUnCourriel((u, i) => fetch(u, i), f.valeur, relu.valeur as Parameters<typeof envoyerUnCourriel>[2], {
        projet: id, app: man?.lu ? man.manifeste.nom : nom, langue: laLangueDe(man?.lu ? man.manifeste.langues.principale : undefined),
        service: false, opposition, cle: laCleDesLiens(), plateforme: laPlateforme(),
      });
      if (!r.lu) echec = r.pourquoi;
    }
  } else {
    const op = await lOperateur(secrets);
    if (!op.lu) echec = op.pourquoi;
    else if (!op.valeur) echec = 'les SMS ne sont pas branchés : posez les clés Twilio dans « Clés secrètes »';
    else {
      const r = await envoyerLeSms((u, i) => fetch(u, i), op.valeur, relu.valeur as Parameters<typeof envoyerLeSms>[2]);
      if (!r.lu) echec = r.pourquoi;
    }
  }
  if (echec) {
    // Rien n'est parti : le message attend de nouveau, la raison dite.
    await marquer(c.base, id, message, 'a_valider', echec.slice(0, 500), { sujet, texte });
    return retour(id, { erreur: 'envoi', detail: echec.slice(0, 300) });
  }
  const apres = x.apres ? await appliquer(id, x.apres, c) : null;
  await marquer(c.base, id, message, 'envoye', apres, { sujet, texte });
  console.log(`[a-valider] ${id.slice(0, 8)} ${x.canal} envoyé${apres ? ` (${apres})` : ''}`);
  return retour(id, { fait: apres ? 'envoye_sans_ligne' : 'envoye', ...(apres ? { detail: apres } : {}) });
}

export async function ecarterLeMessage(id: string, message: string) {
  if (!ID.test(message)) redirect('/projets');
  const { c } = await laConsoleDuProjet(id);
  const r = await c.base.from('vavi_a_valider').update({ etat: 'ecarte', traite_le: new Date().toISOString() }).eq('projet', id).eq('id', message).eq('etat', 'a_valider');
  if (r.error) return retour(id, { erreur: 'panne' });
  return retour(id, { fait: 'ecarte' });
}

export async function ajouterUneOpposition(id: string, formulaire: FormData) {
  const { c } = await laConsoleDuProjet(id);
  const a = lAdresse(String(formulaire.get('adresse') ?? '').slice(0, 254));
  if (!a) return retour(id, { erreur: 'mal_forme', detail: 'une adresse de courriel ou un numéro de téléphone' });
  const r = await lOppositionSurSupabase(c.base).ajouter(id, a.adresse, a.canal, 'console');
  if (!r.lu) return retour(id, { erreur: 'panne' });
  return retour(id, { fait: 'oppose_ajoute' });
}

export async function retirerUneOpposition(id: string, adresse: string) {
  const { c } = await laConsoleDuProjet(id);
  const a = lAdresse(adresse);
  if (!a) return retour(id, { erreur: 'mal_forme' });
  const r = await lOppositionSurSupabase(c.base).retirer(id, a.adresse);
  if (!r.lu) return retour(id, { erreur: 'panne' });
  return retour(id, { fait: 'oppose_retire' });
}
