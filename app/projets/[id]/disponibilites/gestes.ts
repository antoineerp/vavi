'use server';
/**
 * Les gestes de « Disponibilités » (`lib/calendriers/les-disponibilites.ts`) : changer les horaires (de toutes les
 * ressources ou d'une seule), fermer des jours, rouvrir. Chacun vérifie le compte connecté et que le projet est à lui ; une
 * base posée avant le 08/12 est reposée depuis sa déclaration (rejouable, elle ne perd aucune ligne), puis le geste est refait.
 */
import { redirect } from 'next/navigation';
import { laConsole, laConsoleDuProjet } from '@/app/_partage/la-console';
import { leManifesteStocke } from '@/lib/projets/l-arbre-d-un-projet';
import { leProjetServi } from '@/lib/projets/les-projets';
import { poserLaBase } from '@/lib/relais/poser-la-base';
import { schemaDuProjet } from '@/lib/relais/le-schema-d-une-app';
import { ABSENTE, fermer, lesHorairesDuFormulaire, minuitA, poserLesHoraires, rouvrir } from '@/lib/calendriers/les-disponibilites';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const JOUR = /^\d{4}-\d{2}-\d{2}$/;
const retour = (id: string, q: Record<string, string>): never => redirect(`/projets/${id}/disponibilites?${new URLSearchParams(q)}`);

/** La porte d'une table réservable du projet, au nom de son propriétaire ; et de quoi reposer sa base. */
async function laPorte(id: string, table: string) {
  if (!ID.test(id)) redirect('/projets');
  const c = await laConsoleDuProjet(id, `/projets/${id}/disponibilites`);
  const f = await c.projets.fichiers(c.compte, id);
  const m = f.lu ? leManifesteStocke(f.valeur.get('app.json')) : null;
  const p = await leProjetServi(c.base, id);
  const schema = schemaDuProjet(id);
  const t = m?.lu ? m.manifeste.tables.find((x) => x.nom === table && x.periode?.exclusive) : undefined;
  if (!m?.lu || !p.lu || !p.valeur || !schema || !t) return retour(id, { erreur: 'panne' });
  const porte = { base: c.base, proprietaire: p.valeur.proprietaire, schema, table: t.nom };
  /** Le geste, refait une fois après avoir reposé une base d'avant les disponibilités. */
  const faire = async <T>(g: () => Promise<{ lu: true; valeur: T } | { lu: false; pourquoi: string }>) => {
    const r = await g();
    if (r.lu || !ABSENTE.test(r.pourquoi)) return r;
    const pose = await poserLaBase(c.base, id, m.manifeste, c.compte);
    return pose.posee ? g() : { lu: false as const, pourquoi: pose.motif.slice(0, 300) };
  };
  return { porte, faire, fuseau: t.periode?.disponibilites?.fuseau ?? 'Europe/Paris' };
}

export async function changerLesHoraires(id: string, table: string, formulaire: FormData) {
  const { porte, faire } = await laPorte(id, table);
  const ressource = String(formulaire.get('ressource') ?? '').slice(0, 200);
  const toujours = formulaire.get('toujours') === '1';
  const reprendre = formulaire.get('reprendre') === '1';
  const h = toujours || reprendre ? { lu: true as const, valeur: null } : lesHorairesDuFormulaire((j) => String(formulaire.get(j) ?? '').slice(0, 200));
  if (!h.lu) return retour(id, { table, ressource, erreur: 'mal_forme', detail: h.pourquoi });
  const r = await faire(() => poserLesHoraires(porte, ressource, h.valeur));
  if (!r.lu) return retour(id, { table, ressource, erreur: 'mal_forme', detail: r.pourquoi.slice(0, 300) });
  retour(id, { table, ressource, fait: 'horaires' });
}

export async function fermerDesJours(id: string, table: string, formulaire: FormData) {
  const { porte, faire, fuseau } = await laPorte(id, table);
  const du = String(formulaire.get('du') ?? '');
  const au = String(formulaire.get('au') ?? '') || du;
  if (!JOUR.test(du) || !JOUR.test(au) || au < du) return retour(id, { table, erreur: 'mal_forme', detail: 'le dernier jour fermé vient après le premier' });
  const lendemain = new Date(Date.parse(`${au}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const ressource = String(formulaire.get('ressource') ?? '').slice(0, 200) || null;
  const r = await faire(() => fermer(porte, { ressource, debut: minuitA(du, fuseau), fin: minuitA(lendemain, fuseau), motif: String(formulaire.get('motif') ?? '').slice(0, 200) }));
  if (!r.lu) return retour(id, { table, erreur: 'mal_forme', detail: r.pourquoi.slice(0, 300) });
  retour(id, { table, fait: 'ferme' });
}

export async function rouvrirDesJours(id: string, table: string, fermeture: number) {
  const { porte, faire } = await laPorte(id, table);
  if (!Number.isSafeInteger(fermeture)) return retour(id, { table, erreur: 'panne' });
  const r = await faire(() => rouvrir(porte, fermeture));
  if (!r.lu) return retour(id, { table, erreur: 'mal_forme', detail: r.pourquoi.slice(0, 300) });
  retour(id, { table, fait: 'rouvert' });
}

