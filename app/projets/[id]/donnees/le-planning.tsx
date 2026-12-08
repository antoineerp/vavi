/** Le planning d'une table à période, dans « Données » : la semaine ou le mois, une rangée par ressource
 * (`lib/donnees/le-planning`) ; une case libre s'ouvre sur une ligne nouvelle, sa ressource et son jour déjà posés (une
 * réservation prise au téléphone) ; une case fermée (« Disponibilités ») le dit. Au mois, chaque case est étroite : les
 * heures et l'état passent dans la bulle de chaque ligne. */
import Link from 'next/link';
import { leNomDUneLigne, type TableDeLaConsole } from '@/lib/donnees/les-donnees';
import { estLibreLeJour, laLigneDuJour, type Planning } from '@/lib/donnees/le-planning';
import { laCellule, type Mots, type References } from './la-cellule';

export function LePlanning({ planning, t, m, langue, references, lien, semaine, aujourdhui, mois = false }: { planning: Planning; t: TableDeLaConsole; m: Mots; langue: 'fr' | 'en'; references: References;
  lien: (o: Record<string, string>) => string; semaine: (n: number) => string; aujourdhui: string; mois?: boolean }) {
  const locale = langue === 'fr' ? 'fr-FR' : 'en-GB';
  const jour = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const court = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(locale, { weekday: 'narrow', day: 'numeric', timeZone: 'UTC' });
  const nomDuMois = new Date(`${planning.jours[0]}T12:00:00Z`).toLocaleDateString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const finDeSemaine = (d: string) => [0, 6].includes(new Date(`${d}T12:00:00Z`).getUTCDay());
  const ressource = t.periode?.ressource ? t.colonnes.find((c) => c.nom === t.periode!.ressource) : undefined;
  const nom = (cle: string | null): string => (cle === null ? t.libelle : cle === '' ? m.sansRessource : ressource ? laCellule(ressource, cle, references, langue) : cle);
  const vide = planning.rangees.every((r) => r.jours.every((j) => j.length === 0));
  return (
    <>
      <div className="ligne" style={{ justifyContent: 'space-between' }}>
        <div className="ligne">
          <Link className="bouton discret" href={semaine(-1)}>{mois ? m.moisPrecedent : m.semainePrecedente}</Link>
          <Link className="bouton discret" href={aujourdhui}>{mois ? m.ceMois : m.cetteSemaine}</Link>
          <Link className="bouton discret" href={semaine(1)}>{mois ? m.moisSuivant : m.semaineSuivante}</Link>
        </div>
        <span className="attenue" style={mois ? { textTransform: 'capitalize' } : undefined}>{mois ? nomDuMois : m.semaineDu(jour(planning.jours[0]!), jour(planning.jours[planning.jours.length - 1]!))}</span>
      </div>
      {vide && <p className="attenue">{mois ? m.moisVide : m.semaineVide}</p>}
      <div style={{ overflowX: 'auto' }}>
        <table className="tableau">
          <thead><tr>{ressource && <th>{ressource.libelle}</th>}{planning.jours.map((d) => <th key={d} style={mois ? { padding: '0.3rem 0.15rem', textAlign: 'center', fontWeight: 500, ...(finDeSemaine(d) ? { background: 'var(--fond-doux, #f6f7f8)' } : {}) } : undefined}>{mois ? court(d) : jour(d)}</th>)}</tr></thead>
          <tbody>
            {planning.rangees.map((r) => (
              <tr key={r.cle ?? '_'}>
                {ressource && <th scope="row">{nom(r.cle)}</th>}
                {r.jours.map((occ, i) => {
                  const ferme = r.fermes[i];
                  const fond = ferme ? { background: 'repeating-linear-gradient(135deg, #f1f2f4 0 6px, #fff 6px 12px)' } : {};
                  const etat = (o: (typeof occ)[number]) => (t.cycle ? t.cycle.libelles[String(o.ligne.etat)] ?? String(o.ligne.etat ?? '') : '');
                  if (mois) return (
                    <td key={planning.jours[i]} style={{ verticalAlign: 'top', minWidth: '2.6rem', padding: '0.2rem', ...fond }}>
                      {occ.map((o) => (
                        <Link key={o.id} href={lien({ ligne: o.id })} title={`${o.heures ? `${o.heures} ` : ''}${leNomDUneLigne(t, o.ligne)}${etat(o) ? ` · ${etat(o)}` : ''}`}
                          style={{ display: 'block', marginBottom: '0.15rem', padding: '0.1rem 0.25rem', borderRadius: 4, fontSize: '0.72rem', lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '5.5rem',
                            background: o.rendue ? 'transparent' : 'var(--accent-doux, #e7f1ee)', ...(o.rendue ? { textDecoration: 'line-through', opacity: 0.6 } : {}) }}>
                          {leNomDUneLigne(t, o.ligne)}
                        </Link>
                      ))}
                      {ferme ? <span className="attenue" style={{ fontSize: '0.7rem' }}>{m.ferme}</span>
                        : estLibreLeJour(occ) && <Link className="attenue" style={{ fontSize: '0.8rem' }} href={lien({ nouvelle: '1', ...laLigneDuJour(t, r.cle, planning.jours[i]!) })} title={m.prendreLeJour} aria-label={m.prendreLeJour}>+</Link>}
                    </td>
                  );
                  return (
                    <td key={planning.jours[i]} style={{ verticalAlign: 'top', minWidth: '9rem', whiteSpace: 'normal', ...fond }}>
                      {occ.map((o) => (
                        <div key={o.id} style={{ marginBottom: '0.35rem', ...(o.rendue ? { textDecoration: 'line-through', opacity: 0.6 } : {}) }}>
                          <Link href={lien({ ligne: o.id })}>{o.heures ? <span className="attenue">{o.heures} </span> : null}{leNomDUneLigne(t, o.ligne)}</Link>
                          {t.cycle && <span className="attenue"> · {etat(o)}</span>}
                        </div>
                      ))}
                      {ferme ? <span className="attenue">{m.ferme}</span>
                        : estLibreLeJour(occ) && <Link className="attenue" href={lien({ nouvelle: '1', ...laLigneDuJour(t, r.cle, planning.jours[i]!) })} title={m.prendreLeJour}>{m.libre}</Link>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
