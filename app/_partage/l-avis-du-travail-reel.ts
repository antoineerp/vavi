/**
 * L'avis du travail à valider, réel (`lib/demarchage/l-avis-du-travail.ts`, Antoine 07/12) : après la course d'un agent,
 * s'il a préparé des envois, un courriel au propriétaire (lien vers la console) et aux invités qui ont le droit de les
 * valider (lien vers l'espace du site, `/manage/valider`), au nom du site ou de l'agence. Un échec ne touche pas la course.
 */
import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adresseDeLaPlateforme } from '@/lib/mcp/l-adresse';
import { leCourrierDeLaPlateforme } from '@/lib/formulaires/sur-supabase';
import { lAvisDuTravail, quiPrevenir } from '@/lib/demarchage/l-avis-du-travail';
import { lesInvites } from '@/lib/projets/les-invites';
import { adresseMontreeDeLApp } from './l-adresse-des-apps';
import { laCarteDesDomainesReelle } from './les-domaines-reels';
import { laMarqueDuProprietaire } from './la-console';

export async function prevenirDuTravail(base: SupabaseClient, projet: string, agent: string, depuis: string): Promise<void> {
  try {
    const n = await base.from('vavi_a_valider').select('id', { count: 'exact', head: true }).eq('projet', projet).eq('agent', agent).eq('etat', 'a_valider').gte('cree_le', depuis);
    if (n.error || !n.count) return;
    const courrier = leCourrierDeLaPlateforme();
    if (!courrier) { console.log(`[a-valider] ${projet.slice(0, 8)} ${n.count} à valider, aucun avis : courrier non configuré`); return; }
    const p = await base.from('vavi_projets').select('proprietaire, nom').eq('id', projet).is('supprime_le', null).maybeSingle<{ proprietaire: string; nom: string }>();
    if (p.error || !p.data) return;
    const [u, invites, agence, domaines] = await Promise.all([base.auth.admin.getUserById(p.data.proprietaire), lesInvites(base, projet), laMarqueDuProprietaire(base, p.data.proprietaire), laCarteDesDomainesReelle()]);
    const soi = domaines.parProjet.get(projet);
    const site = soi ? `https://${soi}` : (await adresseMontreeDeLApp(projet, 'en_ligne')).replace(/\/+$/, '');
    const qui = quiPrevenir(u.data.user?.email ?? null, invites.lu ? invites.valeur : []);
    let partis = 0;
    for (const x of qui) {
      const avis = lAvisDuTravail({ site: p.data.nom, agent, nombre: n.count, langue: 'fr',
        lien: x.client ? `${site}/manage/valider` : `${adresseDeLaPlateforme()}/projets/${projet}/a-valider` });
      if (!avis) return;
      if (await courrier({ a: x.a, repondreA: null, nom: agence ?? p.data.nom, sujet: avis.sujet, texte: avis.texte }).catch(() => false)) partis += 1;
    }
    console.log(`[a-valider] ${projet.slice(0, 8)} ${n.count} à valider, ${partis}/${qui.length} avis envoyé(s)`);
  } catch (e) {
    console.error(`[a-valider] ${projet.slice(0, 8)} avis non envoyé : ${(e as Error).message}`);
  }
}
