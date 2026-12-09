/**
 * LES DONNÉES D'UNE APP DANS LA CONSOLE — ce que le propriétaire voit et écrit de chaque table, dérivé de son app.json. PUR.
 *
 * Remplace le « backend » du tableau de bord de constructor-v13 (`components/dashboard/DataExplorer.tsx`), qui lisait le
 * schéma de la base : ici, la DÉCLARATION dit les tables, leurs libellés et ce qui s'écrit. Ne s'écrit pas : ce que la base
 * tient (calculs, cumuls, numéros, dates posées par un geste, `estTenu`), l'état d'un cycle (il change par les gestes de
 * l'app), les fichiers et les images (déposés par l'app). Une ligne à cycle ne change et ne part que dans ses états ouverts
 * (`etatsOuverts`, la règle de l'app elle-même). Une saisie mal formée est refusée, champ nommé.
 */
import type { Manifeste } from '@/lib/backend/app/manifeste';
import { estTenu } from '@/lib/backend/app/manifeste';
import { etatsOuverts } from '@/lib/backend/app/l-integrite';

export type TypeDeColonne = 'texte' | 'texte_long' | 'nombre' | 'entier' | 'montant' | 'date' | 'date_heure' | 'booleen' | 'choix' | 'image' | 'fichier' | 'reference';

export interface Colonne {
  readonly nom: string;
  readonly libelle: string;
  readonly type: TypeDeColonne;
  readonly obligatoire: boolean;
  readonly ecrivable: boolean;
  readonly valeurs?: readonly string[];
  /** Pour une référence (ou la ligne mère) : la table désignée. */
  readonly table?: string;
}

export interface TableDeLaConsole {
  readonly nom: string;
  readonly libelle: string;
  readonly colonnes: readonly Colonne[];
  /** Le cycle : les libellés de ses états, et ceux où la ligne change encore. */
  readonly cycle: { readonly libelles: Readonly<Record<string, string>>; readonly ouverts: readonly string[] } | null;
  /** La période d'app.json : ses deux champs, la ressource qu'elle occupe, les états qui rendent la place. */
  readonly periode: { readonly debut: string; readonly fin: string; readonly ressource: string | null; readonly libre: readonly string[]; readonly nuits?: boolean; readonly exclusive?: boolean } | null;
}

/** PURE — les tables de l'app, dans l'ordre d'app.json. */
export function lesTablesDeLaConsole(m: Manifeste): readonly TableDeLaConsole[] {
  return m.tables.map((t) => {
    const mere: Colonne[] = t.appartenance === 'rattachee' && t.parent
      ? [{ nom: `${t.parent}_id`, libelle: m.tables.find((x) => x.nom === t.parent)?.libelle ?? t.parent, type: 'reference', obligatoire: true, ecrivable: true, table: t.parent }] : [];
    const champs = t.champs.map((c): Colonne => ({
      nom: c.nom, libelle: c.libelle, type: c.type, obligatoire: Boolean(c.obligatoire),
      ecrivable: !estTenu(t, c) && c.type !== 'image' && c.type !== 'fichier',
      ...(c.valeurs ? { valeurs: c.valeurs } : {}), ...(c.table ? { table: c.table } : {}),
    }));
    return { nom: t.nom, libelle: t.libelle, colonnes: [...mere, ...champs], cycle: t.cycle ? { libelles: t.cycle.libelles, ouverts: etatsOuverts(t.cycle) } : null,
      periode: t.periode ? { debut: t.periode.debut, fin: t.periode.fin, ressource: t.periode.ressource ?? null, libre: t.periode.libre, nuits: Boolean(t.periode.nuits), exclusive: Boolean(t.periode.exclusive) } : null };
  });
}

/** PURE — une colonne `fichier` ou `image` : la base y garde une pièce jointe, déposée par le chemin des pièces, jamais saisie. */
export const estUnFichier = (c: Pick<Colonne, 'type'>): boolean => c.type === 'fichier' || c.type === 'image';

/** PURE — le nom d'une pièce jointe lue dans sa colonne (`{ chemin, nom, type, taille }`) ; `null` : aucune. */
export function leNomDuFichier(v: unknown): string | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (typeof o.chemin !== 'string' || !o.chemin) return null;
  const nom = typeof o.nom === 'string' && o.nom.trim() ? o.nom.trim() : 'fichier';
  return typeof o.taille === 'number' && o.taille > 0 ? `${nom} (${laTaille(o.taille)})` : nom;
}

const laTaille = (o: number): string => (o >= 1024 * 1024 ? `${(o / 1024 / 1024).toFixed(1)} Mo` : `${Math.max(1, Math.round(o / 1024))} Ko`);

/**
 * PURE — les fichiers choisis dans le formulaire d'une ligne (Antoine, 09/12 : « vavi ne doit pas empêcher de déposer des
 * fichiers ») : chaque colonne `fichier` ou `image` de la table reçoit le fichier choisi sous son nom, ou se vide si
 * `retirer.<colonne>` est coché. Un champ de fichier laissé vide ne change rien.
 */
export function lesFichiersDeLaSaisie<F extends { readonly size: number; readonly name: string }>(
  t: Pick<TableDeLaConsole, 'colonnes'>, entrees: Iterable<readonly [string, unknown]>, estUnFichierRecu: (v: unknown) => v is F,
): { readonly deposes: readonly { readonly colonne: string; readonly fichier: F }[]; readonly retires: readonly string[] } {
  const colonnes = new Set(t.colonnes.filter(estUnFichier).map((c) => c.nom));
  const deposes: { colonne: string; fichier: F }[] = [];
  const retires: string[] = [];
  for (const [k, v] of entrees) {
    if (colonnes.has(k) && estUnFichierRecu(v) && v.size > 0 && !deposes.some((d) => d.colonne === k)) deposes.push({ colonne: k, fichier: v });
    const r = /^retirer\.(.+)$/.exec(k)?.[1];
    if (r && colonnes.has(r) && (v === 'on' || v === 'oui') && !retires.includes(r)) retires.push(r);
  }
  return { deposes, retires: retires.filter((r) => !deposes.some((d) => d.colonne === r)) };
}

/** PURE — la ligne change-t-elle encore (hors cycle, toujours) ? */
export const seModifie = (t: TableDeLaConsole, ligne: Readonly<Record<string, unknown>>): boolean =>
  !t.cycle || (typeof ligne.etat === 'string' && t.cycle.ouverts.includes(ligne.etat));

export type Relecture = { readonly ok: true; readonly valeurs: Readonly<Record<string, string | number | boolean | null>> } | { readonly ok: false; readonly champ: string; readonly pourquoi: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * PURE — la saisie du formulaire (des textes) relue colonne par colonne : seules les colonnes écrivables, chacune à son
 * type ; un champ vide vaut `null`, refusé s'il est obligatoire. `nouvelle` : chaque colonne obligatoire est exigée.
 */
export function relireLaSaisie(t: TableDeLaConsole, saisie: Readonly<Record<string, string | undefined>>, nouvelle: boolean): Relecture {
  const valeurs: Record<string, string | number | boolean | null> = {};
  for (const c of t.colonnes.filter((x) => x.ecrivable)) {
    const brut = saisie[c.nom];
    if (brut === undefined && c.type !== 'booleen' && !nouvelle) continue;
    const v = (brut ?? '').trim();
    const refus = (pourquoi: string): Relecture => ({ ok: false, champ: c.libelle, pourquoi });
    if (c.type === 'booleen') { valeurs[c.nom] = v === 'on' || v === 'true' || v === 'oui'; continue; }
    if (v === '') { if (c.obligatoire) return refus('obligatoire'); valeurs[c.nom] = null; continue; }
    if (v.length > 20000) return refus('trop long');
    switch (c.type) {
      case 'nombre': case 'montant': { const n = Number(v.replace(/\s/g, '').replace(',', '.')); if (!Number.isFinite(n)) return refus('un nombre'); valeurs[c.nom] = n; break; }
      case 'entier': { const n = Number(v.replace(/\s/g, '')); if (!Number.isInteger(n)) return refus('un nombre entier'); valeurs[c.nom] = n; break; }
      case 'date': if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) return refus('une date'); valeurs[c.nom] = v; break;
      case 'date_heure': { const d = Date.parse(v); if (Number.isNaN(d)) return refus('une date et une heure'); valeurs[c.nom] = new Date(d).toISOString(); break; }
      case 'choix': if (c.valeurs && !c.valeurs.includes(v)) return refus(`une de : ${c.valeurs.join(', ')}`); valeurs[c.nom] = v; break;
      case 'reference': if (!UUID.test(v)) return refus('une ligne de la liste'); valeurs[c.nom] = v.toLowerCase(); break;
      default: valeurs[c.nom] = v;
    }
  }
  return Object.keys(valeurs).length ? { ok: true, valeurs } : { ok: false, champ: t.libelle, pourquoi: 'aucune valeur' };
}

/** PURE — le libellé d'une ligne dans une liste (référence) : son premier texte, sinon le début de son id. */
export function leNomDUneLigne(t: TableDeLaConsole, ligne: Readonly<Record<string, unknown>>): string {
  const texte = t.colonnes.find((c) => (c.type === 'texte' || c.type === 'choix') && typeof ligne[c.nom] === 'string' && (ligne[c.nom] as string).trim());
  return texte ? String(ligne[texte.nom]).slice(0, 80) : String(ligne.id ?? '').slice(0, 8);
}

/** PURE — une valeur telle qu'on la lit dans une cellule ; une valeur absente se lit « — ». */
export function enTexte(c: Pick<Colonne, 'type'>, v: unknown, langue: 'fr' | 'en'): string {
  if (v === null || v === undefined || v === '') return '—';
  if (c.type === 'booleen') return v ? (langue === 'fr' ? 'oui' : 'yes') : (langue === 'fr' ? 'non' : 'no');
  if (estUnFichier(c)) return leNomDuFichier(v) ?? (langue === 'fr' ? 'fichier' : 'file');
  if (c.type === 'date_heure' && typeof v === 'string') return new Date(v).toLocaleString(langue === 'fr' ? 'fr-FR' : 'en-GB', { timeZone: 'Europe/Paris' });
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

/** PURE — le CSV d'une table (séparateur `;`, guillemets doublés, BOM pour Excel) : l'id, la date de création, l'état, les colonnes. */
export function enCsv(t: TableDeLaConsole, lignes: readonly Readonly<Record<string, unknown>>[], langue: 'fr' | 'en'): string {
  // Jamais lue comme une formule par un tableur (=, +, -, @ en tête) ; un nombre négatif reste un nombre.
  const cite = (brut: string): string => { const s = /^[=+\-@\t\r]/.test(brut) && !/^-?\d+([.,]\d+)?$/.test(brut) ? `'${brut}` : brut; return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const tete = ['id', langue === 'fr' ? 'créée le' : 'created at', ...(t.cycle ? [langue === 'fr' ? 'état' : 'state'] : []), ...t.colonnes.map((c) => c.libelle)];
  const corps = lignes.map((l) => [String(l.id ?? ''), String(l.created_at ?? ''), ...(t.cycle ? [t.cycle.libelles[String(l.etat)] ?? String(l.etat ?? '')] : []),
    ...t.colonnes.map((c) => (l[c.nom] === null || l[c.nom] === undefined ? '' : typeof l[c.nom] === 'object' ? JSON.stringify(l[c.nom]) : String(l[c.nom])))]);
  return '﻿' + [tete, ...corps].map((r) => r.map(cite).join(';')).join('\r\n') + '\r\n';
}

/** Une ligne dont un champ affiche exactement un texte cliqué dans l'aperçu. */
export interface LigneDuTexte { readonly table: string; readonly libelle: string; readonly ligne: string; readonly nom: string; readonly champ: string }

/**
 * PURE — les lignes dont un champ de texte vaut exactement le texte cliqué dans l'aperçu (espaces repliés) : ce passage
 * est une donnée, il se modifie dans « Données de l'app ». Rien n'est deviné : un texte qu'aucun champ ne porte tel quel
 * ne désigne aucune ligne.
 */
export function lesLignesDuTexte(texte: string, lues: readonly { readonly table: TableDeLaConsole; readonly lignes: readonly Readonly<Record<string, unknown>>[] }[]): LigneDuTexte[] {
  const plier = (t: string) => t.replace(/\s+/g, ' ').trim();
  const cherche = plier(texte);
  if (!cherche) return [];
  return lues.flatMap(({ table, lignes }) => lignes.flatMap((l) => {
    const c = table.colonnes.find((x) => (x.type === 'texte' || x.type === 'texte_long' || x.type === 'choix') && typeof l[x.nom] === 'string' && plier(l[x.nom] as string) === cherche);
    return c && typeof l.id === 'string' ? [{ table: table.nom, libelle: table.libelle, ligne: l.id, nom: leNomDUneLigne(table, l), champ: c.libelle }] : [];
  })).slice(0, 5);
}
