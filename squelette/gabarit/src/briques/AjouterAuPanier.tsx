/**
 * Mettre un article au panier : une ligne d'une table qui se vend (`vente` dans app.json), désignée par son identifiant.
 * Quand l'article se décline (`vente.options`), ses variantes se lisent sur sa ligne et l'acheteur en choisit une avant
 * de l'ajouter. Le prix n'est pas donné ici : la plateforme le lit en base au panier et au paiement, et refuse une
 * variante qui n'est pas proposée.
 *
 * `photo` : l'image de l'article, montrée au panier à côté de sa ligne (INCIDENT 07/12, une boutique reprise : « le panier
 * est fade », une ligne de texte seule).
 *
 * Ce qu'il remplace : un article décliné s'ajoutait sans variante ; la plateforme refusait ensuite de le faire payer.
 *
 * Des VARIANTES qui ont chacune leur prix, leur stock et leur photo (une couleur, une taille) : une table qui se vend,
 * rattachée à celle de l'article. Ses lignes se lisent ici, se choisissent (une variante épuisée ne se choisit pas, sa
 * photo est montrée quand la table en a une), et c'est la VARIANTE qui part au panier : la plateforme lit son prix (vide :
 * celui de l'article) et décompte son stock. `surChoix` rend la variante choisie à la page (sa photo, son prix à montrer).
 * Ce qu'il remplace (09/12, une boutique de vélos : « je dois créer un article par couleur ? ») : `vente.options`, une liste
 * de mots au prix et au stock de l'article.
 */
import { useState } from 'react';
import { Link } from 'react-router';
import { panier } from '../lib/panier';
import { APP } from '../lib/app';
import { useLecture, type NomDeTable } from '../lib/donnees';
import { langueCourante } from '../lib/langue';
import { libellesPour } from '../lib/libelles';
import { Button } from '../ui/button';
import { PhotoDeLaLigne } from './PhotoDeLaLigne';
import type { NomDImage } from '../images';
import type { TableAvecPiece } from '../lib/donnees';

export interface AjouterAuPanierProps {
  readonly table: string;
  readonly id: string;
  readonly quantite?: number;
  readonly className?: string;
  /** Le nom d'une image de l'app (celui de `<Photo nom>`) : le panier la montre à côté de l'article. */
  readonly photo?: NomDImage;
  /** L'article a des variantes (une table rattachée qui se vend) : la variante choisie, ou `null`. */
  readonly surChoix?: (variante: Readonly<Record<string, unknown>> | null) => void;
}

/** La table qui décline un article : une table qui se vend, rattachée à la sienne. */
export const laTableDesVariantes = (table: string) =>
  APP.tables.find((t) => t.vente && t.appartenance === 'rattachee' && t.parent === table);

/** Les variantes d'un article, comme la plateforme les lit : une liste JSON, ou un texte séparé par des virgules. PUR. */
export function lesVariantes(brut: unknown): string[] {
  const t = typeof brut === 'string' ? brut.trim() : Array.isArray(brut) ? JSON.stringify(brut) : '';
  let liste: unknown = null;
  try { liste = t.startsWith('[') ? JSON.parse(t) : null; } catch { liste = null; }
  const valeurs = Array.isArray(liste) ? liste.map(String) : t.split(/[,;\n]/);
  return [...new Set(valeurs.map((v) => v.trim()).filter(Boolean))];
}

export function AjouterAuPanier(p: AjouterAuPanierProps) {
  const declinee = laTableDesVariantes(p.table);
  if (declinee) return <AvecSesDeclinaisons {...p} variantes={declinee.nom} />;
  const champ = APP.tables.find((t) => t.nom === p.table)?.vente?.options;
  return champ ? <AvecSesVariantes {...p} champ={champ} /> : <Ajout {...p} variantes={[]} />;
}

function AvecSesVariantes({ champ, ...p }: AjouterAuPanierProps & { readonly champ: string }) {
  const lecture = useLecture(p.table as NomDeTable, { egal: { id: p.id } as never, limite: 1 });
  const ligne = lecture.forme === 'donnee' ? (lecture.donnee.lignes[0] as Record<string, unknown> | undefined) : undefined;
  const libelle = APP.tables.find((t) => t.nom === p.table)?.champs.find((c) => c.nom === champ)?.libelle ?? champ;
  return <Ajout {...p} variantes={lesVariantes(ligne?.[champ])} libelle={libelle} pret={lecture.forme !== 'attente'} />;
}

/** Une variante est épuisée quand sa table compte un stock et qu'il est à zéro. PUR. */
export function estEpuisee(ligne: Readonly<Record<string, unknown>>, champDuStock: string | undefined): boolean {
  if (!champDuStock) return false;
  const v = ligne[champDuStock];
  return v !== null && v !== undefined && v !== '' && Number(v) <= 0;
}

function AvecSesDeclinaisons({ table, id, quantite = 1, className, photo, surChoix, variantes }: AjouterAuPanierProps & { readonly variantes: string }) {
  const t = APP.tables.find((x) => x.nom === variantes)!;
  const L = libellesPour(langueCourante());
  const lecture = useLecture(variantes as NomDeTable, { egal: { [`${table}_id`]: id } as never });
  const lignes = lecture.forme === 'donnee' ? (lecture.donnee.lignes as unknown as Readonly<Record<string, unknown>>[]) : [];
  const nomDe = (l: Readonly<Record<string, unknown>>) => String(l[t.vente!.libelle] ?? '');
  const image = t.champs.find((c) => c.type === 'image')?.nom;
  const [choisie, choisir] = useState<Readonly<Record<string, unknown>> | null>(null);
  const [dit, dire] = useState<'ajoute' | 'choisir' | null>(null);
  // Sans variante en base, l'article s'achète seul, comme avant.
  if (lecture.forme === 'donnee' && lignes.length === 0) return <Ajout table={table} id={id} quantite={quantite} className={className} photo={photo} variantes={[]} />;
  const ajouter = () => {
    if (!choisie) { dire('choisir'); return; }
    panier.ajouter(variantes, String(choisie.id), quantite, undefined, photo);
    dire('ajoute');
  };
  return (
    <span data-ajouter-au-panier={table} data-variantes-de={variantes} className={`inline-flex flex-col gap-3 ${className ?? ''}`}>
      <fieldset data-variantes="" className="space-y-2">
        <legend className="text-sm font-medium">{t.libelle}</legend>
        <span className="flex flex-wrap gap-2">
          {lignes.map((l) => {
            const epuisee = estEpuisee(l, t.vente!.stock), active = choisie?.id === l.id;
            return (
              <button key={String(l.id)} type="button" aria-pressed={active} disabled={epuisee}
                onClick={() => { choisir(l); dire(null); surChoix?.(l); }}
                className={`inline-flex min-h-11 min-w-11 items-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${active ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:border-foreground'}`}>
                {image ? <PhotoDeLaLigne table={variantes as TableAvecPiece} id={String(l.id)} colonne={image as never}
                  piece={(l[image] as { chemin: string } | null) ?? null} alt="" className="size-7 rounded-sm" /> : null}
                <span className={epuisee ? 'line-through' : undefined}>{nomDe(l)}</span>
                {epuisee ? <span className="sr-only">{L.epuise}</span> : null}
              </button>
            );
          })}
        </span>
      </fieldset>
      <span className="inline-flex flex-wrap items-center gap-3">
        <Button type="button" disabled={lecture.forme === 'attente'} onClick={ajouter}>{L.ajouterAuPanier}</Button>
        {dit === 'ajoute' ? <Link to="/panier" role="status" className="text-sm underline underline-offset-4">{L.ajouteAuPanier}</Link> : null}
        {dit === 'choisir' ? <span role="alert" className="text-sm text-destructive">{L.choisirDAbord.replace('{x}', t.libelle)}</span> : null}
      </span>
    </span>
  );
}

function Ajout({ table, id, quantite = 1, className, photo, variantes, libelle = '', pret = true }: AjouterAuPanierProps & {
  readonly variantes: readonly string[]; readonly libelle?: string; readonly pret?: boolean;
}) {
  const L = libellesPour(langueCourante());
  const [choisie, choisir] = useState<string | null>(null);
  const [dit, dire] = useState<'ajoute' | 'choisir' | null>(null);
  const ajouter = () => {
    if (variantes.length > 0 && !choisie) { dire('choisir'); return; }
    panier.ajouter(table, id, quantite, choisie ?? undefined, photo);
    dire('ajoute');
  };
  return (
    <span data-ajouter-au-panier={table} className={`inline-flex flex-col gap-3 ${className ?? ''}`}>
      {variantes.length > 0 ? (
        <fieldset data-variantes="" className="space-y-2">
          <legend className="text-sm font-medium">{libelle}</legend>
          <span className="flex flex-wrap gap-2">
            {variantes.map((v) => (
              <button key={v} type="button" aria-pressed={choisie === v} onClick={() => { choisir(v); dire(null); }}
                className={`min-w-11 rounded-md border px-3 py-2 text-sm transition-colors ${choisie === v ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:border-foreground'}`}>
                {v}
              </button>
            ))}
          </span>
        </fieldset>
      ) : null}
      <span className="inline-flex flex-wrap items-center gap-3">
        <Button type="button" disabled={!pret} onClick={ajouter}>{L.ajouterAuPanier}</Button>
        {dit === 'ajoute' ? <Link to="/panier" role="status" className="text-sm underline underline-offset-4">{L.ajouteAuPanier}</Link> : null}
        {dit === 'choisir' ? <span role="alert" className="text-sm text-destructive">{L.choisirDAbord.replace('{x}', libelle)}</span> : null}
      </span>
    </span>
  );
}
