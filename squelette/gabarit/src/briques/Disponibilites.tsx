/**
 * Les disponibilités d'une table à période réservable (`periode.exclusive` et `disponibilites` d'app.json), montrées au
 * visiteur pour qu'il choisisse, même sans compte :
 * - `vue="heures"` (un rendez-vous, un cours, une table) : la semaine, un jour choisi, ses créneaux de `duree` minutes
 *   dans les horaires d'ouverture ; un créneau pris, fermé, trop proche ou trop loin est grisé ;
 * - `vue="jours"` (un séjour, une location) : le mois, l'arrivée puis le départ ; en `nuits`, le départ peut être un jour
 *   pris (il se libère le matin).
 * `onChoisir` reçoit `debut` et `fin` prêts à écrire dans les deux champs de la période (ISO avec heure, ou AAAA-MM-JJ) ;
 * la base reste seule juge à l'écriture (`refusOccupe`).
 *
 * Ce qu'il remplace (interdit 9) : rien ; chaque page de réservation recalculait ses créneaux à partir de `lesOccupations`.
 */
import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { langueCourante } from '../lib/langue';
import { libellesPour } from '../lib/libelles';
import type { NomDeTable } from '../lib/donnees';
import { enRegles, estUnJourLibre, instantA, lesCreneaux, lesOccupations, plusJours, type Regles } from '../lib/occupations';
import { Panne, Patience } from './etats';

const aujourdhui = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const lundiDe = (j: string): string => plusJours(j, -((new Date(`${j}T12:00:00Z`).getUTCDay() + 6) % 7));
const premierDuMois = (j: string): string => `${j.slice(0, 7)}-01`;
const moisSuivant = (j: string, n: number): string => { const d = new Date(`${j}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n, 1); return d.toISOString().slice(0, 10); };

export function Disponibilites({ table, ressource, duree, vue = 'heures', nuits = false, onChoisir }: {
  readonly table: NomDeTable;
  /** La ressource (l'identifiant de la salle, la valeur du choix) ; absente : la table entière. */
  readonly ressource?: string;
  /** La durée d'un créneau en minutes ; absente : le `creneau` d'app.json, sinon 60. */
  readonly duree?: number;
  readonly vue?: 'heures' | 'jours';
  /** En `vue="jours"` : la période se compte en nuits (`periode.nuits`). */
  readonly nuits?: boolean;
  readonly onChoisir: (p: { readonly debut: string; readonly fin: string }) => void;
}) {
  const langue = langueCourante();
  const L = libellesPour(langue);
  const [ancre, setAncre] = useState(() => (vue === 'heures' ? lundiDe(aujourdhui()) : premierDuMois(aujourdhui())));
  const [jour, setJour] = useState(aujourdhui);
  const [arrivee, setArrivee] = useState<string | null>(null);
  const [lu, setLu] = useState<{ regles: Regles; creneau: number | null } | { panne: string } | null>(null);

  // La fenêtre lue : la semaine, ou les six semaines que le mois montre.
  const jours = useMemo(() => {
    if (vue === 'heures') return Array.from({ length: 7 }, (_, i) => plusJours(ancre, i));
    const debut = lundiDe(ancre);
    return Array.from({ length: 42 }, (_, i) => plusJours(debut, i));
  }, [ancre, vue]);
  useEffect(() => {
    let vivant = true;
    setLu(null);
    void lesOccupations(table, instantA(jours[0]!, '00:00'), instantA(plusJours(jours[jours.length - 1]!, 1), '00:00'), ressource).then((r) => {
      if (!vivant) return;
      setLu(r.forme === 'donnee' ? { regles: enRegles(r.donnee), creneau: r.donnee.disponibilites?.creneau ?? null } : { panne: r.forme === 'refus' ? r.raison : L.refusAutre });
    });
    return () => { vivant = false; };
  }, [table, ressource, jours, L.refusAutre]);

  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(langue, o);
  const titre = vue === 'heures'
    ? `${fmt({ day: 'numeric', month: 'short' }).format(new Date(`${jours[0]}T12:00:00Z`))} – ${fmt({ day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${jours[6]}T12:00:00Z`))}`
    : fmt({ month: 'long', year: 'numeric' }).format(new Date(`${ancre}T12:00:00Z`));
  const decaler = (n: number) => setAncre((a) => (vue === 'heures' ? plusJours(a, 7 * n) : moisSuivant(a, n)));
  const entete = (
    <div className="mb-3 flex items-center justify-between gap-2">
      <button type="button" onClick={() => decaler(-1)} aria-label={vue === 'heures' ? L.semainePrecedente : L.moisPrecedent} className="rounded-md p-2 hover:bg-muted"><ChevronLeft className="size-4" /></button>
      <p className="font-semibold first-letter:uppercase">{titre}</p>
      <button type="button" onClick={() => decaler(1)} aria-label={vue === 'heures' ? L.semaineSuivante : L.moisSuivant} className="rounded-md p-2 hover:bg-muted"><ChevronRight className="size-4" /></button>
    </div>
  );
  if (lu === null) return <figure className="rounded-xl border border-border bg-card p-3 sm:p-4">{entete}<Patience /></figure>;
  if ('panne' in lu) return <figure className="rounded-xl border border-border bg-card p-3 sm:p-4">{entete}<Panne quoi={lu.panne} detail={L.reessayerDansUnInstant} /></figure>;
  const { regles } = lu;

  if (vue === 'heures') {
    const d = duree ?? lu.creneau ?? 60;
    const parJour = new Map(jours.map((j) => [j, lesCreneaux(regles, j, d, lu.creneau ?? d)]));
    const choisi = parJour.has(jour) ? jour : jours.find((j) => parJour.get(j)!.some((c) => c.libre)) ?? jours[0]!;
    const creneaux = parJour.get(choisi)!;
    return (
      <figure data-disponibilites={table} className="rounded-xl border border-border bg-card p-3 sm:p-4">
        {entete}
        <div className="grid grid-cols-7 gap-1">
          {jours.map((j) => {
            const libres = parJour.get(j)!.filter((c) => c.libre).length;
            const date = new Date(`${j}T12:00:00Z`);
            return (
              <button key={j} type="button" onClick={() => setJour(j)} aria-pressed={j === choisi} disabled={libres === 0}
                className={`flex min-w-0 flex-col items-center rounded-lg px-1 py-2 text-xs disabled:opacity-40 ${j === choisi ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}>
                <span className="first-letter:uppercase">{fmt({ weekday: 'short' }).format(date)}</span>
                <span className="text-base font-semibold tabular-nums">{date.getUTCDate()}</span>
                <span className="sr-only">{libres}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-sm font-medium first-letter:uppercase">{fmt({ dateStyle: 'full' }).format(new Date(`${choisi}T12:00:00Z`))}</p>
        {creneaux.some((c) => c.libre) ? (
          <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
            {creneaux.map((c) => (
              <button key={c.debut.toISOString()} type="button" disabled={!c.libre} onClick={() => onChoisir({ debut: c.debut.toISOString(), fin: c.fin.toISOString() })}
                className="rounded-md border border-border px-2 py-2 text-sm tabular-nums hover:border-primary hover:bg-muted disabled:cursor-not-allowed disabled:line-through disabled:opacity-40">
                {fmt({ hour: '2-digit', minute: '2-digit', timeZone: regles.fuseau ?? 'Europe/Paris' }).format(c.debut)}
              </button>
            ))}
          </div>
        ) : <p className="mt-2 text-sm text-muted-foreground">{creneaux.length ? L.aucunCreneau : L.ferme}</p>}
      </figure>
    );
  }

  // Les jours : l'arrivée, puis le départ ; chaque jour occupé entre les deux doit être libre.
  const libre = (j: string) => estUnJourLibre(regles, j);
  const tient = (a: string, b: string): boolean => { for (let j = a; nuits ? j < b : j <= b; j = plusJours(j, 1)) if (!libre(j)) return false; return true; };
  const toucher = (j: string) => {
    if (!arrivee || j < arrivee || (nuits && j === arrivee)) { if (libre(j)) setArrivee(j); return; }
    if (!tient(arrivee, j)) { if (libre(j)) setArrivee(j); return; }
    onChoisir({ debut: arrivee, fin: j });
    setArrivee(null);
  };
  const mois = ancre.slice(0, 7);
  const semaines = jours[35]!.slice(0, 7) !== mois ? jours.slice(0, 35) : jours;
  return (
    <figure data-disponibilites={table} className="rounded-xl border border-border bg-card p-3 sm:p-4">
      {entete}
      <div className="grid grid-cols-7 gap-1 text-sm">
        {jours.slice(0, 7).map((j) => <p key={j} className="py-1 text-center text-xs font-medium text-muted-foreground first-letter:uppercase">{fmt({ weekday: 'short' }).format(new Date(`${j}T12:00:00Z`))}</p>)}
        {semaines.map((j) => {
          const depart = Boolean(arrivee && nuits && j > arrivee && tient(arrivee, j));
          const actif = libre(j) || depart;
          return (
            <button key={j} type="button" onClick={() => toucher(j)} disabled={!actif}
              className={`aspect-square rounded-md tabular-nums disabled:cursor-not-allowed disabled:line-through disabled:opacity-35 ${j.slice(0, 7) !== mois ? 'text-muted-foreground' : ''} ${j === arrivee ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}>
              {Number(j.slice(8))}
            </button>
          );
        })}
      </div>
      {arrivee ? <p className="mt-3 text-sm text-muted-foreground">{L.choisirLeDepart}</p> : null}
    </figure>
  );
}
