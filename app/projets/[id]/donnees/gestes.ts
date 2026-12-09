'use server';
/**
 * Les gestes de la console sur les données d'une app : enregistrer une ligne (nouvelle ou modifiée), en supprimer (une,
 * plusieurs, toutes ; restaurables 30 jours). La saisie
 * est relue à la déclaration (`relireLaSaisie`) ; la base refuse encore ce qui ne s'écrit pas, et une ligne figée par son
 * cycle. Le résultat revient à la page par son adresse.
 */
import { redirect } from 'next/navigation';
import { lesFichiersDeLaSaisie, lesLignesDuTexte, relireLaSaisie, type LigneDuTexte } from '@/lib/donnees/les-donnees';
import { joindreUnePiece, retirerUnePiece } from '@/lib/capacites/les-pieces-jointes';
import { lesPiecesReelles } from '@/app/_partage/les-fichiers-reels';
import { lesLignesAImporter } from '@/lib/donnees/l-import';
import { leProjet } from './le-projet';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const retour = (id: string, q: Record<string, string>): never => redirect(`/projets/${id}/donnees?${new URLSearchParams(q)}`);

/** Où revenir après un geste : le planning de la semaine ou du mois d'où il part, sinon la liste. */
const laVue = (v: { vue?: string; semaine?: string; mois?: string }): Record<string, string> =>
  (v.vue === 'planning' ? { vue: 'planning', ...(v.semaine && /^\d{4}-\d{2}-\d{2}$/.test(v.semaine) ? { semaine: v.semaine } : {}) }
    : v.vue === 'mois' ? { vue: 'mois', ...(v.mois && /^\d{4}-\d{2}-\d{2}$/.test(v.mois) ? { mois: v.mois } : {}) } : {});

export async function enregistrer(id: string, table: string, ligne: string | null, depuis: { vue?: string; semaine?: string; mois?: string }, formulaire: FormData) {
  if (!ID.test(id) || (ligne !== null && !ID.test(ligne))) redirect('/projets');
  const p = await leProjet(id);
  if (!p.ok) retour(id, { erreur: p.pourquoi });
  if (!p.ok) return;
  const t = p.tables.find((x) => x.nom === table);
  if (!t) retour(id, { erreur: 'table' });
  const saisie: Record<string, string> = {};
  for (const [k, v] of formulaire.entries()) if (typeof v === 'string') saisie[k] = v;
  // Les fichiers choisis (une colonne `fichier` ou `image`) : déposés après la ligne, par le chemin des pièces jointes.
  const fichiers = lesFichiersDeLaSaisie(t!, formulaire.entries(), (v): v is File => v instanceof File);
  const r = relireLaSaisie(t!, saisie, ligne === null);
  const vue = laVue(depuis);
  // Une ligne sans autre champ écrivable que ses fichiers : rien d'autre à écrire.
  const seulementDesFichiers = !r.ok && r.pourquoi === 'aucune valeur' && ligne !== null && (fichiers.deposes.length + fichiers.retires.length) > 0;
  if (!r.ok && !seulementDesFichiers) retour(id, { table, ...vue, ...(ligne ? { ligne } : { nouvelle: '1' }), erreur: 'saisie', champ: r.champ, pourquoi: r.pourquoi });
  let ecrite = ligne;
  if (r.ok) {
    const e = await p.donnees.ecrire(p.schema, table, ligne, r.valeurs, p.compte, t!.cycle ? t!.cycle.ouverts : null);
    // Le champ que la base nomme, dit par son libellé.
    if (!e.lu) retour(id, { table, ...vue, ...(ligne ? { ligne } : { nouvelle: '1' }), erreur: 'base', pourquoi: t!.colonnes.reduce((a, c) => a.replace(`« ${c.nom} »`, `« ${c.libelle} »`), e.pourquoi) });
    if (e.lu && !e.valeur) retour(id, { table, ...vue, erreur: 'figee' });
    if (e.lu && e.valeur && typeof e.valeur.id === 'string') ecrite = e.valeur.id;
  }
  // INCIDENT 09/12 (OneBotBike, « Manuels ») : la console n'offrait aucun moyen de déposer le fichier d'une ligne, et Claude
  // renvoyait la personne vers elle. La pièce passe par le même chemin que celle de l'app : la base décide (sous la RLS du
  // propriétaire), le fichier va au seau privé sous le chemin de SA ligne.
  if (ecrite && (fichiers.deposes.length || fichiers.retires.length)) {
    const pieces = lesPiecesReelles();
    for (const d of fichiers.deposes) {
      const j = await joindreUnePiece(id, p.compte, { table, id: ecrite, colonne: d.colonne },
        { nom: d.fichier.name || 'fichier', octets: new Uint8Array(await d.fichier.arrayBuffer()), type: d.fichier.type || null }, pieces);
      if (!j.lu) retour(id, { table, ...vue, ligne: ecrite, erreur: 'piece', pourquoi: j.pourquoi });
      console.log(`[donnees] ${id.slice(0, 8)} ${table} fichier déposé dans ${d.colonne} (${d.fichier.size} octets)`);
    }
    for (const colonne of fichiers.retires) {
      const j = await retirerUnePiece(id, p.compte, { table, id: ecrite, colonne }, pieces);
      if (!j.lu) retour(id, { table, ...vue, ligne: ecrite, erreur: 'piece', pourquoi: j.pourquoi });
    }
  }
  console.log(`[donnees] ${id.slice(0, 8)} ${table} ${ligne ? 'modifiée' : 'ajoutée'}`);
  retour(id, { table, ...vue, fait: fichiers.deposes.length ? 'fichier' : ligne ? 'modifiee' : 'ajoutee' });
}

/**
 * Supprimer des lignes (Antoine, 03/12) : une seule (`seule`, le bouton de sa ligne ou sa fiche), celles cochées (`ids`),
 * ou toutes celles de la table que la recherche trouve (`toutes`, confirmé par une case cochée). Elles vont à la corbeille
 * des lignes, restaurables 30 jours ; le message rend le lot pour « Annuler ».
 */
export async function supprimer(id: string, table: string, cherche: string, formulaire: FormData) {
  if (!ID.test(id)) redirect('/projets');
  const p = await leProjet(id);
  if (!p.ok) retour(id, { erreur: p.pourquoi });
  if (!p.ok) return;
  const t = p.tables.find((x) => x.nom === table);
  if (!t) retour(id, { erreur: 'table' });
  const ici = { table, ...(cherche ? { q: cherche } : {}) };
  const seule = formulaire.get('seule');
  const toutes = formulaire.get('toutes') === 'oui';
  const ids = typeof seule === 'string' && seule ? [seule] : formulaire.getAll('ids').filter((x): x is string => typeof x === 'string');
  if (toutes && formulaire.get('confirme') !== 'oui') retour(id, { ...ici, erreur: 'confirmer' });
  if (!toutes && (ids.length === 0 || ids.some((x) => !ID.test(x)))) retour(id, { ...ici, erreur: 'aucune' });
  const s = await p.donnees.supprimer(p.schema, table, toutes ? { toutes: true, cherche } : { ids }, t!.cycle ? t!.cycle.ouverts : null);
  if (!s.lu) retour(id, { ...ici, erreur: 'base', pourquoi: s.pourquoi });
  if (!s.lu) return;
  console.log(`[donnees] ${id.slice(0, 8)} ${table} ${s.valeur.supprimees} supprimée(s), ${s.valeur.gardees} figée(s)`);
  if (s.valeur.supprimees === 0) retour(id, { ...ici, erreur: 'figee' });
  retour(id, { ...ici, fait: 'supprimees', n: String(s.valeur.supprimees), gardees: String(s.valeur.gardees), lot: s.valeur.lot ?? '' });
}

/** « Annuler » une suppression, ou la reprendre de la corbeille : le lot revient tel qu'il était. */
export async function restaurer(id: string, table: string, lot: string) {
  if (!ID.test(id) || !ID.test(lot)) redirect('/projets');
  const p = await leProjet(id);
  if (!p.ok) retour(id, { erreur: p.pourquoi });
  if (!p.ok) return;
  const r = await p.donnees.restaurer(p.schema, lot);
  if (!r.lu) retour(id, { table, erreur: 'restauration', pourquoi: r.pourquoi });
  if (!r.lu) return;
  console.log(`[donnees] ${id.slice(0, 8)} ${table} ${r.valeur} restaurée(s)`);
  retour(id, { table, ...(r.valeur > 0 ? { fait: 'restaurees', n: String(r.valeur) } : { erreur: 'expiree' }) });
}

/** Un CSV importé dans une table : toutes les lignes relues d'abord (une seule fausse refuse tout), puis écrites une à une. */
export async function importer(id: string, table: string, formulaire: FormData) {
  if (!ID.test(id)) redirect('/projets');
  const p = await leProjet(id);
  if (!p.ok) retour(id, { erreur: p.pourquoi });
  if (!p.ok) return;
  const t = p.tables.find((x) => x.nom === table);
  if (!t) retour(id, { erreur: 'table' });
  const f = formulaire.get('fichier');
  const texte = f instanceof File && f.size > 0 ? (f.size > 900_000 ? null : await f.text()) : String(formulaire.get('texte') ?? '');
  if (texte === null) retour(id, { table, import: '1', erreur: 'import', pourquoi: p.langue === 'fr' ? 'le fichier dépasse 900 Ko' : 'the file is over 900 KB' });
  const l = lesLignesAImporter(t!, texte ?? '', p.langue);
  if (!l.ok) retour(id, { table, import: '1', erreur: 'import', pourquoi: l.pourquoi });
  if (!l.ok) return;
  let n = 0;
  for (const valeurs of l.lignes) {
    const e = await p.donnees.ecrire(p.schema, table, null, valeurs, p.compte, t!.cycle ? t!.cycle.ouverts : null);
    if (!e.lu) retour(id, { table, import: '1', erreur: 'import_coupe', importees: String(n), ligne: String(n + 2), pourquoi: e.pourquoi });
    n += 1;
  }
  console.log(`[donnees] ${id.slice(0, 8)} ${table} ${n} lignes importées`);
  retour(id, { table, fait: 'importees', importees: String(n), ...(l.ignorees.length ? { ignorees: l.ignorees.join(', ').slice(0, 300) } : {}) });
}

/**
 * Un texte cliqué dans l'aperçu qui n'est pas un texte de la page : est-ce une donnée de l'app ? Les lignes dont un champ
 * le porte tel quel (cinq au plus), pour ouvrir leur modification. Remplace « montrez-le à Claude » pour une donnée.
 */
export async function lesLignesDuTexteClique(id: string, texte: string): Promise<LigneDuTexte[]> {
  if (!ID.test(id)) return [];
  const t = texte.replace(/\s+/g, ' ').trim().slice(0, 500);
  if (t.length < 2) return [];
  const p = await leProjet(id);
  if (!p.ok) return [];
  const lues = await Promise.all(p.tables.map(async (table) => {
    const r = await p.donnees.lire(p.schema, table.nom, { cherche: t, limite: 20 });
    return { table, lignes: r.lu ? r.valeur.lignes : [] };
  }));
  return lesLignesDuTexte(t, lues);
}
