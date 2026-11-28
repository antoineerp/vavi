/**
 * /projets/<id>/calendriers — « Synchroniser les calendriers » (`lib/calendriers`, Antoine, 28/11 : un appartement loué sur
 * son site, Airbnb et Booking). Pour chaque table dont les périodes ne se chevauchent pas : l'adresse iCal que vavi sert (une
 * par logement, salle…), à coller dans chaque plateforme ; les adresses iCal de ces plateformes, collées ici, relues toutes
 * les 15 minutes et juste avant chaque paiement, avec ce que vavi en a lu la dernière fois.
 *
 * Ce qu'il remplace : rien ; la fonction `agenda` disait qu'une synchronisation attendait vavi.
 */
import { notFound } from 'next/navigation';
import { leProjet as leProjetDesDonnees } from '../donnees/le-projet';
import { leProjet, ERREURS } from '../le-projet';
import { leNomDUneLigne, type TableDeLaConsole } from '@/lib/donnees/les-donnees';
import { adresseDeLaPlateforme } from '@/lib/mcp/l-adresse';
import { cleDesJetons, ouvrirUnSecret } from '@/lib/mcp/les-jetons';
import { cheminDuFlux, RELEVE_TOUTES_LES_MINUTES } from '@/lib/calendriers/les-calendriers';
import { lesCalendriersDuProjet, lesDerniersReleves } from '@/lib/calendriers/les-calendriers-reels';
import { brancherUnCalendrier, relireLesCalendriers, retirerUnCalendrier } from './gestes';

export const dynamic = 'force-dynamic';

const MOTS = {
  fr: {
    titre: 'Synchroniser les calendriers',
    explication: `Vos réservations et celles d’Airbnb, Booking, Abritel ou Google Agenda restent d’accord : vavi donne à chaque plateforme les dates déjà prises dans votre app, et lit les leurs toutes les ${RELEVE_TOUTES_LES_MINUTES} minutes, et juste avant chaque paiement. Une date prise ailleurs ne se réserve plus dans votre app.`,
    servi: '1. Donnez vos dates aux autres plateformes',
    serviAide: 'Copiez cette adresse et collez-la dans chaque plateforme, à l’endroit « Importer un calendrier » (Airbnb : Calendrier → Disponibilités → Connecter des calendriers ; Booking : Tarifs et disponibilités → Synchroniser les calendriers). Elle ne dit que des dates, ni nom ni contact.',
    toute: 'toute la table', aucuneRessource: 'Ajoutez d’abord une ligne dans la table de vos logements (ou salles) : chacun aura son adresse.',
    lus: '2. Lisez les dates des autres plateformes', lusAide: 'Chaque plateforme donne une adresse « Exporter le calendrier » (elle finit souvent par .ics). Collez-la ici, une par plateforme et par logement.',
    aucun: 'Aucun calendrier branché pour l’instant.', retirer: 'Retirer', relire: 'Relire maintenant',
    jamais: 'pas encore lu', ok: (n: number | null, quand: string) => `${n ?? 0} période${(n ?? 0) > 1 ? 's' : ''} prise${(n ?? 0) > 1 ? 's' : ''}, lu ${quand}`,
    echec: (quand: string, pourquoi: string | null) => `ne se lit pas (${quand}) : ${pourquoi ?? ''} — ses dates d’avant restent prises`,
    brancher: 'Brancher', libelle: 'Plateforme (Airbnb, Booking…)', table: 'Table', ressource: 'Logement, salle…', adresse: 'Adresse iCal de la plateforme',
    fait: { branche: (l: string) => `« ${l} » est branché et a été lu.`, retire: (l: string) => `« ${l} » est retiré : ses dates ne prennent plus rien.`, relus: (n: string) => `${n} calendrier(s) relu(s).` },
    attention: 'Airbnb et Booking relisent votre adresse de leur côté toutes les 1 à 3 heures : entre deux, une même date peut encore être prise chez eux. vavi relit la leur juste avant chaque paiement, donc votre app, elle, ne vend jamais une date déjà prise ailleurs.',
    sansCle: 'L’adresse servie n’est pas disponible sur ce serveur.', sansTable: 'Aucune table de votre app n’a de périodes qui ne se chevauchent pas : il n’y a rien à synchroniser.',
  },
  en: {
    titre: 'Calendar sync',
    explication: `Your bookings and those of Airbnb, Booking, Vrbo or Google Calendar stay in agreement: vavi gives each platform the dates already taken in your app, and reads theirs every ${RELEVE_TOUTES_LES_MINUTES} minutes, and just before each payment. A date taken elsewhere can no longer be booked in your app.`,
    servi: '1. Give your dates to the other platforms',
    serviAide: 'Copy this address and paste it into each platform, where it says “Import a calendar” (Airbnb: Calendar → Availability → Connect calendars; Booking: Rates & availability → Sync calendars). It holds dates only, no name or contact.',
    toute: 'the whole table', aucuneRessource: 'First add a row to the table of your rentals (or rooms): each gets its own address.',
    lus: '2. Read the dates of the other platforms', lusAide: 'Each platform gives an “Export calendar” address (it often ends with .ics). Paste it here, one per platform and per rental.',
    aucun: 'No calendar plugged in yet.', retirer: 'Remove', relire: 'Read again now',
    jamais: 'not read yet', ok: (n: number | null, quand: string) => `${n ?? 0} period${(n ?? 0) > 1 ? 's' : ''} taken, read ${quand}`,
    echec: (quand: string, pourquoi: string | null) => `cannot be read (${quand}): ${pourquoi ?? ''} — its earlier dates stay taken`,
    brancher: 'Plug in', libelle: 'Platform (Airbnb, Booking…)', table: 'Table', ressource: 'Rental, room…', adresse: 'iCal address of the platform',
    fait: { branche: (l: string) => `“${l}” is plugged in and was read.`, retire: (l: string) => `“${l}” is removed: its dates take nothing any more.`, relus: (n: string) => `${n} calendar(s) read again.` },
    attention: 'Airbnb and Booking read your address on their side every 1 to 3 hours: in between, the same date can still be taken there. vavi reads theirs just before each payment, so your app never sells a date already taken elsewhere.',
    sansCle: 'The served address is not available on this server.', sansTable: 'No table of your app has periods that cannot overlap: there is nothing to sync.',
  },
} as const;

type Donnees = Extract<Awaited<ReturnType<typeof leProjetDesDonnees>>, { ok: true }>;

/** Ce que les périodes d'une table occupent : ses logements (une référence), ses choix, ou les valeurs déjà écrites. */
async function lesRessources(p: Donnees, t: TableDeLaConsole): Promise<{ valeur: string; nom: string }[] | null> {
  const champ = t.periode?.ressource;
  if (!champ) return null;
  const c = t.colonnes.find((x) => x.nom === champ);
  if (c?.type === 'reference' && c.table) {
    const cible = p.tables.find((x) => x.nom === c.table);
    const l = cible ? await p.donnees.lire(p.schema, cible.nom, { limite: 200 }) : null;
    return cible && l?.lu ? l.valeur.lignes.map((x) => ({ valeur: String(x.id), nom: leNomDUneLigne(cible, x) })) : [];
  }
  if (c?.valeurs?.length) return c.valeurs.map((v) => ({ valeur: v, nom: v }));
  const l = await p.donnees.lire(p.schema, t.nom, { limite: 200 });
  const vus = [...new Set((l.lu ? l.valeur.lignes : []).map((x) => x[champ]).filter((v) => v !== null && v !== undefined && v !== '').map(String))];
  return vus.map((v) => ({ valeur: v, nom: v }));
}

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const q = await searchParams;
  const { c, t, date } = await leProjet(id, 'calendriers');
  const m = MOTS[c.langue];
  const p = await leProjetDesDonnees(id);
  if (!p.ok) { if (p.pourquoi === 'inconnu') notFound(); return <main className="console"><h1>{m.titre}</h1><p role="alert">{t.erreur} {p.detail ?? p.pourquoi}</p></main>; }
  const tables = p.tables.filter((x) => x.periode && x.periode.exclusive);
  if (tables.length === 0) return <main className="console"><h1>{m.titre}</h1><p>{m.sansTable}</p></main>;
  const cle = cleDesJetons();
  const [ressources, branches, releves] = await Promise.all([
    Promise.all(tables.map(async (x) => [x.nom, await lesRessources(p, x)] as const)).then((e) => new Map(e)),
    lesCalendriersDuProjet(c.base, id, ouvrirUnSecret),
    lesDerniersReleves(c.base, id),
  ]);
  const nomDe = (table: string, ressource: string | null): string => (ressource ? ressources.get(table)?.find((r) => r.valeur === ressource)?.nom ?? ressource : m.toute);
  const libelle = q.libelle ?? '';
  const message = q.fait === 'branche' ? m.fait.branche(libelle) : q.fait === 'retire' ? m.fait.retire(libelle) : q.fait === 'relus' ? m.fait.relus(q.relus ?? '0')
    : q.erreur ? `${t.erreur} ${ERREURS[q.erreur]?.[c.langue] ?? q.erreur}${q.detail ? ` ${q.detail}` : ''}` : null;
  return (
    <main className="console">
      <h1>{m.titre}</h1>
      <p className="attenue">{m.explication}</p>
      {message && <div className="carte" role={q.erreur ? 'alert' : 'status'}>{message}{q.echec ? <><br />{q.echec}</> : null}</div>}

      <section className="carte">
        <h2>{m.servi}</h2>
        <p className="attenue">{m.serviAide}</p>
        {!cle ? <p role="alert">{m.sansCle}</p> : tables.map((x) => {
          const rs = ressources.get(x.nom);
          const cibles = rs === null || rs === undefined ? [null] : rs.map((r) => r.valeur);
          return (
            <div key={x.nom}>
              {tables.length > 1 && <h3>{x.libelle}</h3>}
              {cibles.length === 0 ? <p className="attenue">{m.aucuneRessource}</p> : (
                <ul className="liste">
                  {cibles.map((r) => (
                    <li key={r ?? ''} style={{ display: 'block' }}>
                      <strong>{nomDe(x.nom, r)}</strong>
                      <input readOnly value={`${adresseDeLaPlateforme()}${cheminDuFlux(cle, id, x.nom, r)}`} style={{ width: '100%', marginTop: '0.3rem' }} aria-label={nomDe(x.nom, r)} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </section>

      <section className="carte">
        <h2>{m.lus}</h2>
        <p className="attenue">{m.lusAide}</p>
        {!branches.lu ? <p role="alert">{t.erreur} {branches.pourquoi}</p> : branches.valeur.length === 0 ? <p className="attenue">{m.aucun}</p> : (
          <ul className="liste">
            {branches.valeur.map((b) => {
              const r = releves.get(b.nom);
              return (
                <li key={b.nom}>
                  <span><strong>{b.libelle}</strong> <span className="attenue">— {tables.find((x) => x.nom === b.table)?.libelle ?? b.table} · {nomDe(b.table, b.ressource)} · {new URL(b.adresse).hostname} · {!r ? m.jamais : r.ok ? m.ok(r.periodes, date(r.releve_le)) : m.echec(date(r.releve_le), r.message)}</span></span>
                  <form action={retirerUnCalendrier.bind(null, id, b.nom)}><button type="submit">{m.retirer}</button></form>
                </li>
              );
            })}
          </ul>
        )}
        {branches.lu && branches.valeur.length > 0 && <form action={relireLesCalendriers.bind(null, id)} style={{ marginBottom: '0.8rem' }}><button type="submit">{m.relire}</button></form>}
        <form action={brancherUnCalendrier.bind(null, id)} autoComplete="off" style={{ borderTop: '1px solid var(--bord)', paddingTop: '0.8rem' }}>
          <label style={{ display: 'block', marginBottom: '0.5rem' }}>{m.libelle}<input name="libelle" required maxLength={60} placeholder="Airbnb" style={{ width: '100%' }} /></label>
          {tables.length > 1 ? (
            <label style={{ display: 'block', marginBottom: '0.5rem' }}>{m.table}<select name="table" style={{ width: '100%' }}>{tables.map((x) => <option key={x.nom} value={x.nom}>{x.libelle}</option>)}</select></label>
          ) : <input type="hidden" name="table" value={tables[0]!.nom} />}
          {tables.some((x) => ressources.get(x.nom)) && (
            <label style={{ display: 'block', marginBottom: '0.5rem' }}>{m.ressource}
              <select name="ressource" style={{ width: '100%' }}>
                {tables.flatMap((x) => (ressources.get(x.nom) ?? []).map((r) => <option key={`${x.nom}:${r.valeur}`} value={r.valeur}>{tables.length > 1 ? `${x.libelle} · ` : ''}{r.nom}</option>))}
              </select>
            </label>
          )}
          <label style={{ display: 'block', marginBottom: '0.5rem' }}>{m.adresse}<input name="adresse" required type="text" inputMode="url" placeholder="https://www.airbnb.fr/calendar/ical/….ics" style={{ width: '100%' }} /></label>
          <button type="submit">{m.brancher}</button>
        </form>
      </section>

      <p className="attenue">{m.attention}</p>
    </main>
  );
}
