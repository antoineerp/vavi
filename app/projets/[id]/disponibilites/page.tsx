/**
 * /projets/<id>/disponibilites — « Disponibilités » (Antoine, 08/12 : « gérer les réservations et disponibilités ») : pour
 * chaque table réservable, les horaires d'ouverture (de toutes les ressources, ou propres à une salle, une personne), les
 * fermetures (congés, travaux) et ce qu'app.json fixe (durée d'un créneau, délai, horizon). La base refuse ensuite toute
 * réservation hors des horaires ou un jour fermé ; le propriétaire, lui, peut encore en saisir une hors horaires.
 *
 * Ce qu'il remplace : rien ; le propriétaire créait une fausse réservation pour fermer un jour.
 */
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { leProjet as leProjetDesDonnees } from '../donnees/le-projet';
import { leProjet, ERREURS } from '../le-projet';
import { leManifesteStocke } from '@/lib/projets/l-arbre-d-un-projet';
import { leProjetServi } from '@/lib/projets/les-projets';
import { leNomDUneLigne, type TableDeLaConsole } from '@/lib/donnees/les-donnees';
import { JOURS, type Jour } from '@/lib/backend/app/les-disponibilites';
import { enTexte, lesDisponibilitesTenues, type LesDisponibilitesTenues } from '@/lib/calendriers/les-disponibilites';
import { changerLesHoraires, fermerDesJours, rouvrirDesJours } from './gestes';

export const dynamic = 'force-dynamic';

const NOMS_DES_JOURS: Record<'fr' | 'en', Record<Jour, string>> = {
  fr: { lun: 'Lundi', mar: 'Mardi', mer: 'Mercredi', jeu: 'Jeudi', ven: 'Vendredi', sam: 'Samedi', dim: 'Dimanche' },
  en: { lun: 'Monday', mar: 'Tuesday', mer: 'Wednesday', jeu: 'Thursday', ven: 'Friday', sam: 'Saturday', dim: 'Sunday' },
};

const MOTS = {
  fr: {
    titre: 'Disponibilités',
    explication: 'Quand vos clients peuvent réserver. Une réservation hors de ces horaires, un jour fermé, trop tard ou trop loin est refusée par votre app ; vous pouvez toujours en saisir une vous-même hors horaires dans le planning.',
    horaires: 'Horaires d’ouverture', pour: 'Pour', toutes: 'toutes', aide: 'Une ou plusieurs plages par jour, par exemple 09:00-12:00, 14:00-18:00. Laissez vide un jour fermé.',
    enregistrer: 'Enregistrer les horaires', toujours: 'Toujours ouvert', reprendre: 'Reprendre les horaires communs',
    propres: 'a ses propres horaires', communs: 'suit les horaires communs', ouvertTout: 'Toujours ouvert : aucune heure n’est refusée.',
    declares: 'Horaires posés par Claude ; ils restent les vôtres dès que vous les changez ici.',
    fermetures: 'Fermetures', fermeturesAide: 'Congés, travaux, une salle ou une chambre hors service : ces jours ne se réservent plus, ni ici ni sur les calendriers synchronisés.',
    aucune: 'Aucune fermeture à venir.', du: 'Du', au: 'Au (compris)', motif: 'Motif (facultatif)', fermer: 'Fermer ces jours', rouvrir: 'Rouvrir',
    regles: 'Fixé par votre app', creneau: (n: number) => `créneaux de ${n} min`, delai: (n: number) => `au plus tard ${n >= 60 && n % 60 === 0 ? `${n / 60} h` : `${n} min`} avant`, horizon: (n: number) => `jusqu’à ${n} jours à l’avance`,
    reglesAide: 'Pour les changer, demandez-le à Claude.', planning: 'Voir le planning',
    fait: { horaires: 'Horaires enregistrés.', ferme: 'Ces jours sont fermés.', rouvert: 'Ces jours sont rouverts.' } as Record<string, string>,
    sansTable: 'Aucune table de votre app ne prend de réservations (des périodes qui ne se chevauchent pas).',
  },
  en: {
    titre: 'Availability',
    explication: 'When your customers can book. A booking outside these hours, on a closed day, too late or too far ahead is refused by your app; you can still enter one yourself outside hours in the schedule.',
    horaires: 'Opening hours', pour: 'For', toutes: 'all', aide: 'One or more ranges per day, for example 09:00-12:00, 14:00-18:00. Leave a closed day empty.',
    enregistrer: 'Save the hours', toujours: 'Always open', reprendre: 'Use the shared hours',
    propres: 'has its own hours', communs: 'follows the shared hours', ouvertTout: 'Always open: no hour is refused.',
    declares: 'Hours set by Claude; they become yours as soon as you change them here.',
    fermetures: 'Closures', fermeturesAide: 'Holidays, works, a room out of service: these days can no longer be booked, here or on synced calendars.',
    aucune: 'No upcoming closure.', du: 'From', au: 'To (included)', motif: 'Reason (optional)', fermer: 'Close these days', rouvrir: 'Reopen',
    regles: 'Set by your app', creneau: (n: number) => `${n}-min slots`, delai: (n: number) => `at the latest ${n >= 60 && n % 60 === 0 ? `${n / 60} h` : `${n} min`} before`, horizon: (n: number) => `up to ${n} days ahead`,
    reglesAide: 'To change them, ask Claude.', planning: 'See the schedule',
    fait: { horaires: 'Hours saved.', ferme: 'These days are closed.', rouvert: 'These days are open again.' } as Record<string, string>,
    sansTable: 'No table of your app takes bookings (periods that cannot overlap).',
  },
} as const;

type Donnees = Extract<Awaited<ReturnType<typeof leProjetDesDonnees>>, { ok: true }>;

/** Ce que les périodes d'une table occupent : ses salles (une référence), ses choix ; `null` sans ressource. */
async function lesRessources(p: Donnees, t: TableDeLaConsole): Promise<{ valeur: string; nom: string }[] | null> {
  const c = t.periode?.ressource ? t.colonnes.find((x) => x.nom === t.periode!.ressource) : undefined;
  if (!c) return null;
  if (c.type === 'reference' && c.table) {
    const cible = p.tables.find((x) => x.nom === c.table);
    const l = cible ? await p.donnees.lire(p.schema, cible.nom, { limite: 200 }) : null;
    return cible && l?.lu ? l.valeur.lignes.map((x) => ({ valeur: String(x.id), nom: leNomDUneLigne(cible, x) })) : [];
  }
  return (c.valeurs ?? []).map((v) => ({ valeur: v, nom: v }));
}

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const q = await searchParams;
  const { c, t: textes } = await leProjet(id, 'disponibilites');
  const m = MOTS[c.langue];
  const p = await leProjetDesDonnees(id);
  if (!p.ok) { if (p.pourquoi === 'inconnu') notFound(); return <main className="console"><h1>{m.titre}</h1><p role="alert">{textes.erreur} {p.detail ?? p.pourquoi}</p></main>; }
  const tables = p.tables.filter((x) => x.periode?.exclusive);
  if (tables.length === 0) return <main className="console"><h1>{m.titre}</h1><p>{m.sansTable}</p></main>;
  const t = tables.find((x) => x.nom === q.table) ?? tables[0]!;
  const [f, servi, ressources] = await Promise.all([c.projets.fichiers(c.compte, id), leProjetServi(c.base, id), lesRessources(p, t)]);
  const man = f.lu ? leManifesteStocke(f.valeur.get('app.json')) : null;
  const regles = man?.lu ? man.manifeste.tables.find((x) => x.nom === t.nom)?.periode?.disponibilites : undefined;
  const tenu = servi.lu && servi.valeur ? await lesDisponibilitesTenues({ base: c.base, proprietaire: servi.valeur.proprietaire, schema: p.schema, table: t.nom }) : null;
  // Une base d'avant le 08/12 n'a pas encore ses disponibilités : vides, le premier geste la repose.
  const d: LesDisponibilitesTenues = tenu?.lu ? tenu.valeur : { horaires: [], fermetures: [] };
  const ressource = ressources?.some((r) => r.valeur === q.ressource) ? q.ressource! : '';
  const communs = d.horaires.find((h) => h.ressource === '');
  const siens = ressource ? d.horaires.find((h) => h.ressource === ressource) : communs;
  const montres = siens ?? (ressource ? communs : undefined);
  const nomDe = (r: string | null): string => (r ? ressources?.find((x) => x.valeur === r)?.nom ?? r : m.toutes);
  const message = q.fait ? m.fait[q.fait] ?? null : q.erreur ? `${textes.erreur} ${ERREURS[q.erreur]?.[c.langue] ?? q.erreur}${q.detail ? ` ${q.detail}` : ''}` : null;
  const lien = (o: Record<string, string>) => `/projets/${id}/disponibilites?${new URLSearchParams({ table: t.nom, ...o })}`;
  const jourDe = (iso: string, finExclue = false) => new Date(Date.parse(iso) - (finExclue ? 1 : 0)).toLocaleDateString(c.langue === 'fr' ? 'fr-FR' : 'en-GB', { timeZone: regles?.fuseau ?? 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <main className="console">
      <h1>{m.titre}</h1>
      <p className="attenue">{m.explication}</p>
      {tables.length > 1 && (
        <nav className="ligne">{tables.map((x) => (x.nom === t.nom ? <strong key={x.nom}>{x.libelle}</strong> : <Link key={x.nom} href={lien({ table: x.nom })}>{x.libelle}</Link>))}</nav>
      )}
      {message && <div className="carte" role={q.erreur ? 'alert' : 'status'}>{message}</div>}
      {tenu && !tenu.lu && !/does not exist|introuvable|not find|42883/i.test(tenu.pourquoi) && <p role="alert">{textes.erreur} {tenu.pourquoi}</p>}

      <section className="carte">
        <h2>{m.horaires}</h2>
        {ressources && ressources.length > 0 && (
          <nav className="ligne" aria-label={m.pour}>
            <span className="attenue">{m.pour} :</span>
            {[{ valeur: '', nom: m.toutes }, ...ressources].map((r) => (r.valeur === ressource ? <strong key={r.valeur}>{r.nom}</strong>
              : <Link key={r.valeur} href={lien({ ressource: r.valeur })}>{r.nom}{r.valeur && d.horaires.some((h) => h.ressource === r.valeur) ? ' •' : ''}</Link>))}
          </nav>
        )}
        {ressource && <p className="attenue">{nomDe(ressource)} {siens ? m.propres : m.communs}.</p>}
        {montres && montres.horaires === null && <p className="attenue">{m.ouvertTout}</p>}
        {!montres && !ressource && <p className="attenue">{m.ouvertTout}</p>}
        {montres?.par === 'declaration' && <p className="attenue">{m.declares}</p>}
        <form action={changerLesHoraires.bind(null, id, t.nom)} autoComplete="off">
          <input type="hidden" name="ressource" value={ressource} />
          <p className="attenue">{m.aide}</p>
          <table className="tableau">
            <tbody>
              {JOURS.map((j) => (
                <tr key={j}>
                  <th scope="row" style={{ width: '9rem' }}><label htmlFor={`h-${j}`}>{NOMS_DES_JOURS[c.langue][j]}</label></th>
                  <td><input id={`h-${j}`} name={j} defaultValue={enTexte(montres?.horaires ?? null, j)} placeholder="09:00-12:00, 14:00-18:00" style={{ width: '100%' }} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="ligne" style={{ marginTop: '0.75rem' }}>
            <button type="submit">{m.enregistrer}</button>
            {ressource ? (siens && <button type="submit" name="reprendre" value="1" className="discret">{m.reprendre}</button>)
              : <button type="submit" name="toujours" value="1" className="discret">{m.toujours}</button>}
          </div>
        </form>
      </section>

      <section className="carte">
        <h2>{m.fermetures}</h2>
        <p className="attenue">{m.fermeturesAide}</p>
        {d.fermetures.length === 0 ? <p className="attenue">{m.aucune}</p> : (
          <ul className="liste">
            {d.fermetures.map((x) => (
              <li key={x.id}>
                <span><strong>{jourDe(x.debut)} → {jourDe(x.fin, true)}</strong> <span className="attenue">· {nomDe(x.ressource)}{x.motif ? ` · ${x.motif}` : ''}</span></span>
                <form action={rouvrirDesJours.bind(null, id, t.nom, x.id)}><button type="submit">{m.rouvrir}</button></form>
              </li>
            ))}
          </ul>
        )}
        <form action={fermerDesJours.bind(null, id, t.nom)} autoComplete="off" style={{ borderTop: '1px solid var(--bord)', paddingTop: '0.8rem' }}>
          <div className="ligne">
            <label>{m.du}<input type="date" name="du" required /></label>
            <label>{m.au}<input type="date" name="au" /></label>
            {ressources && ressources.length > 0 && (
              <label>{m.pour}<select name="ressource"><option value="">{m.toutes}</option>{ressources.map((r) => <option key={r.valeur} value={r.valeur}>{r.nom}</option>)}</select></label>
            )}
            <label style={{ flex: 1 }}>{m.motif}<input name="motif" maxLength={200} style={{ width: '100%' }} /></label>
          </div>
          <button type="submit" style={{ marginTop: '0.6rem' }}>{m.fermer}</button>
        </form>
      </section>

      {regles && (regles.creneau || regles.delai !== undefined || regles.horizon) ? (
        <section className="carte">
          <h2>{m.regles}</h2>
          <p>{[regles.creneau ? m.creneau(regles.creneau) : null, regles.delai !== undefined ? m.delai(regles.delai) : null, regles.horizon ? m.horizon(regles.horizon) : null].filter(Boolean).join(' · ')}</p>
          <p className="attenue">{m.reglesAide}</p>
        </section>
      ) : null}
      <p><Link href={`/projets/${id}/donnees?table=${t.nom}&vue=planning`}>{m.planning} →</Link></p>
    </main>
  );
}
