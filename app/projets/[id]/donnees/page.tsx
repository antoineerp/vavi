/**
 * /projets/<id>/donnees — le « backend » de l'app : ses tables (d'app.json), leurs lignes, cherchées et paginées ; ajouter,
 * modifier, supprimer une ligne, exporter une table en CSV. Remplace dans vavi l'explorateur de données du tableau de bord
 * de constructor-v13 (`components/dashboard/DataExplorer.tsx`).
 */
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { enTexte, estUnFichier, leNomDuFichier, leNomDUneLigne, seModifie, type Colonne, type TableDeLaConsole } from '@/lib/donnees/les-donnees';
import { OCTETS_D_UNE_PIECE } from '@/lib/capacites/les-pieces-jointes';
import { FONCTION_ABSENTE, type Ligne } from '@/lib/donnees/sur-supabase';
import { leProjet } from './le-projet';
import { enregistrer, importer, restaurer, supprimer } from './gestes';
import { MOTS } from './textes';
import { sansLaPlateforme } from '@/lib/projets/l-espace-du-client';
import { laFenetre, leLundi, lePlanning, lePremierDuMois, lesJoursDuMois, plusJours, plusMois, type Fermeture } from '@/lib/donnees/le-planning';
import { clientDeService } from '@/lib/supabase/service';
import { leProjetServi } from '@/lib/projets/les-projets';
import { lesDisponibilitesTenues } from '@/lib/calendriers/les-disponibilites';
import { LePlanning } from './le-planning';
import { laCellule, type Mots, type References } from './la-cellule';

export const dynamic = 'force-dynamic';
const PAR_PAGE = 50;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const q = await searchParams;
  if (!ID.test(id)) notFound();
  const p = await leProjet(id);
  // Dans l'espace du client (07/12) : ni vavi ni Claude dans les mots.
  const m = p.qui ? sansLaPlateforme(MOTS[p.langue], p.qui, p.langue) : MOTS[p.langue];
  const haut = null;
  if (!p.ok) {
    if (p.pourquoi === 'inconnu') notFound();
    return <main className="console">{haut}<h1>{m.titre}</h1><p role="alert">{m.erreurs[p.pourquoi]}{p.detail ? ` (${p.detail})` : ''}</p></main>;
  }
  if (p.tables.length === 0) return <main className="console">{haut}<h1>{m.titre}</h1><p>{m.sansTable}</p></main>;
  const t = p.tables.find((x) => x.nom === q.table) ?? p.tables[0]!;
  const page = Math.max(0, Number.parseInt(q.page ?? '0', 10) || 0);
  const cherche = (q.q ?? '').slice(0, 200);
  const [lues, references, totaux, corbeille] = await Promise.all([
    p.donnees.lire(p.schema, t.nom, { cherche, decalage: page * PAR_PAGE, limite: PAR_PAGE }),
    lesReferences(p, t),
    // Le nombre de lignes de chaque table, au menu des tables (comme l'explorateur de constructor).
    Promise.all(p.tables.map(async (x) => { const l = await p.donnees.lire(p.schema, x.nom, { limite: 1 }); return [x.nom, l.lu ? l.valeur.total : null] as const; })).then((e) => new Map(e)),
    // Les dernières suppressions encore restaurables (vides tant que la migration de la corbeille n'est pas posée).
    p.donnees.corbeille(p.schema, t.nom).then((c) => (c.lu ? c.valeur : [])),
  ]);
  // Le planning d'une table à période : la semaine demandée, à l'heure de Paris (`lib/donnees/le-planning`).
  // Le mois (08/12, Antoine : « hebdomadaire ou mensuel ») : la même grille, une case par jour du mois.
  const vueMois = Boolean(t.periode) && q.vue === 'mois';
  const vuePlanning = Boolean(t.periode) && (q.vue === 'planning' || vueMois);
  const lundi = leLundi(q.semaine);
  const premier = vueMois ? lePremierDuMois(q.mois) : lundi;
  const nombre = vueMois ? lesJoursDuMois(premier) : 7;
  const fenetre = laFenetre(premier, nombre);
  const [duPlanning, fermetures] = await Promise.all([
    vuePlanning && t.periode ? p.donnees.periode(p.schema, t.nom, t.periode.debut, t.periode.fin, fenetre.du, fenetre.au) : null,
    vuePlanning && t.periode?.exclusive ? lesFermetures(id, p.schema, t.nom) : [],
  ]);
  const colonneRessource = t.periode?.ressource ? t.colonnes.find((c) => c.nom === t.periode!.ressource) : undefined;
  const ordre = colonneRessource?.type === 'reference' ? (references.get(colonneRessource.table ?? '') ?? []).map((x) => x.id) : colonneRessource?.valeurs ?? [];
  const planning = duPlanning?.lu ? lePlanning(t, duPlanning.valeur, premier, ordre, nombre, fermetures) : null;
  const enCours = q.ligne && ID.test(q.ligne)
    ? (lues.lu ? lues.valeur.lignes.find((l) => l.id === q.ligne) : undefined) ?? (duPlanning?.lu ? duPlanning.valeur.find((l) => l.id === q.ligne) : undefined) ?? null : null;
  const formulaire = q.nouvelle === '1' ? 'nouvelle' : enCours ? 'modifier' : null;
  // Une ligne nouvelle ouverte d'une case libre du planning arrive avec sa ressource et ses dates (`pre.<champ>`).
  const defauts = Object.fromEntries(t.colonnes.filter((c) => c.ecrivable && typeof q[`pre.${c.nom}`] === 'string').map((c) => [c.nom, String(q[`pre.${c.nom}`]).slice(0, 200)]));
  const importees = Number.parseInt(q.importees ?? '0', 10) || 0;
  const combien = Number.parseInt(q.n ?? '0', 10) || 0;
  const annulable = q.fait === 'supprimees' && q.lot && ID.test(q.lot) ? q.lot : null;
  const message = q.fait === 'supprimees' ? m.supprimees(combien, Number.parseInt(q.gardees ?? '0', 10) || 0)
    : q.fait === 'restaurees' ? m.restaurees(combien)
    : q.fait === 'importees' ? `${m.importees(importees)}${q.ignorees ? ` ${m.ignorees} ${q.ignorees}.` : ''}`
    : q.fait ? m.fait[q.fait]
    : q.erreur === 'import_coupe' ? `${m.importCoupe(importees, q.ligne ?? '?')} ${q.pourquoi ?? ''}`
    : q.pourquoi === FONCTION_ABSENTE ? (m.erreurs.miseAJour ?? null)
    : q.erreur ? `${m.erreurs[q.erreur] ?? q.erreur}${q.champ ? ` ${q.champ} (${q.pourquoi})` : q.pourquoi ? ` ${q.pourquoi}` : ''}` : null;
  const panne = (pourquoi: string): string => (pourquoi === FONCTION_ABSENTE ? (m.erreurs.miseAJour ?? "") : `${m.erreurs.panne} (${pourquoi})`);
  const lien = (o: Record<string, string>) => `/projets/${id}/donnees?${new URLSearchParams({ table: t.nom, ...(cherche ? { q: cherche } : {}), ...(vueMois ? { vue: 'mois', mois: premier } : vuePlanning ? { vue: 'planning', semaine: lundi } : {}), ...o })}`;

  return (
    <main className="console">
      {haut}
      <div className="entete"><h1>{m.titre}</h1><span className="attenue">{p.nom}</span></div>
      {message && <div className="carte ligne" role={q.erreur ? 'alert' : 'status'} style={{ justifyContent: 'space-between' }}>
        <span>{message}</span>
        {annulable && <form action={restaurer.bind(null, id, t.nom, annulable)}><button type="submit" className="discret">{m.annuler}</button></form>}
      </div>}
      <nav className="ligne" aria-label={m.titre}>
        {p.tables.map((x) => {
          const n = totaux.get(x.nom);
          const nom = <>{x.libelle}{n !== null && n !== undefined ? <span className="attenue"> ({n})</span> : null}</>;
          return x.nom === t.nom ? <strong key={x.nom}>{nom}</strong> : <Link key={x.nom} href={`/projets/${id}/donnees?table=${x.nom}`}>{nom}</Link>;
        })}
      </nav>

      <div className="carte">
        <div className="ligne" style={{ justifyContent: 'space-between' }}>
          <form className="ligne" method="get">
            <input type="hidden" name="table" value={t.nom} />
            <input name="q" defaultValue={cherche} aria-label={m.chercher} placeholder={m.chercher} />
            <button type="submit" className="discret">{m.chercher}</button>
          </form>
          <div className="ligne">
            <Link className="bouton" href={lien({ nouvelle: '1' })}>{m.ajouter}</Link>
            <Link className="bouton discret" href={lien({ import: '1' })}>{m.importer}</Link>
            <a className="bouton discret" href={`/projets/${id}/donnees/csv?table=${t.nom}`}>{m.exporter}</a>
          </div>
        </div>
        {q.import === '1' && (
          <div className="carte">
            <h2>{m.importerTitre(t.libelle)}</h2>
            <p className="attenue">{m.importerAide(t.colonnes.filter((c) => c.ecrivable).map((c) => c.libelle).join(', '))}</p>
            <form action={importer.bind(null, id, t.nom)}>
              <label htmlFor="fichier">{m.importerFichier}</label>
              <input id="fichier" name="fichier" type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" />
              <label htmlFor="texte" style={{ marginTop: '0.75rem' }}>{m.importerTexte}</label>
              <textarea id="texte" name="texte" rows={6} placeholder={t.colonnes.filter((c) => c.ecrivable).map((c) => c.libelle).join(';')} />
              <div className="ligne" style={{ marginTop: '0.75rem' }}><button type="submit">{m.importerBouton}</button><Link className="bouton discret" href={lien({})}>{m.annuler}</Link></div>
            </form>
          </div>
        )}
        {t.periode && (
          <nav className="ligne" aria-label={m.vues}>
            {vuePlanning ? <Link href={`/projets/${id}/donnees?table=${t.nom}`}>{m.liste}</Link> : <strong>{m.liste}</strong>}
            {vuePlanning && !vueMois ? <strong>{m.planning}</strong> : <Link href={`/projets/${id}/donnees?table=${t.nom}&vue=planning`}>{m.planning}</Link>}
            {vueMois ? <strong>{m.mois}</strong> : <Link href={`/projets/${id}/donnees?table=${t.nom}&vue=mois`}>{m.mois}</Link>}
            {t.periode.exclusive && !p.qui && <Link href={`/projets/${id}/disponibilites?table=${t.nom}`}>{m.disponibilites}</Link>}
          </nav>
        )}
        {formulaire && <LeFormulaire id={id} t={t} ligne={enCours} defauts={enCours ? {} : defauts} depuis={vueMois ? { vue: 'mois', mois: premier } : vuePlanning ? { vue: 'planning', semaine: lundi } : {}} references={references} m={m} langue={p.langue} annuler={lien({})} />}
        {vuePlanning ? (duPlanning && !duPlanning.lu ? <p role="alert">{panne(duPlanning.pourquoi)}</p>
          : planning && <LePlanning planning={planning} t={t} m={m} langue={p.langue} references={references} lien={lien} mois={vueMois} semaine={(n) => (vueMois ? `/projets/${id}/donnees?table=${t.nom}&vue=mois&mois=${plusMois(premier, n)}` : `/projets/${id}/donnees?table=${t.nom}&vue=planning&semaine=${plusJours(lundi, 7 * n)}`)} aujourdhui={`/projets/${id}/donnees?table=${t.nom}&vue=${vueMois ? 'mois' : 'planning'}`} />)
        : !lues.lu ? <p role="alert">{panne(lues.pourquoi)}</p> : lues.valeur.lignes.length === 0 ? <p className="attenue">{m.aucune}</p> : (
          <>
            <div className="ligne" style={{ justifyContent: 'space-between' }}>
              <p className="attenue">{m.lignes(lues.valeur.total)}</p>
              {/* Les cases cochées du tableau et le bouton de chaque ligne envoient ce formulaire (attribut `form`). */}
              <form id="selection" action={supprimer.bind(null, id, t.nom, cherche)}><button type="submit" className="discret">{m.selection}</button></form>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table className="tableau">
                <thead><tr><th />{t.cycle && <th>{m.etat}</th>}{t.colonnes.map((c) => <th key={c.nom}>{c.libelle}</th>)}<th>{m.creeeLe}</th><th /></tr></thead>
                <tbody>
                  {lues.valeur.lignes.map((l) => (
                    <tr key={String(l.id)}>
                      <td>{seModifie(t, l) && <input type="checkbox" form="selection" name="ids" value={String(l.id)} aria-label={m.cocher(leNomDUneLigne(t, l))} />}</td>
                      {t.cycle && <td><span className="etat">{t.cycle.libelles[String(l.etat)] ?? String(l.etat ?? '—')}</span></td>}
                      {t.colonnes.map((c) => <td key={c.nom}>{estUnFichier(c) && leNomDuFichier(l[c.nom])
                        ? <a href={lienDuFichier(id, t.nom, String(l.id), c.nom)}>{laCellule(c, l[c.nom], references, p.langue)}</a>
                        : laCellule(c, l[c.nom], references, p.langue)}</td>)}
                      <td className="attenue">{enTexte({ type: 'date_heure' }, l.created_at, p.langue)}</td>
                      <td>{seModifie(t, l) ? <span className="ligne" style={{ flexWrap: 'nowrap' }}>
                        <Link href={lien({ ligne: String(l.id), page: String(page) })}>{m.modifier}</Link>
                        <button type="submit" form="selection" name="seule" value={String(l.id)} className="discret" title={m.supprimerLigne(leNomDUneLigne(t, l))} aria-label={m.supprimerLigne(leNomDUneLigne(t, l))}>{m.supprimer}</button>
                      </span> : <span className="attenue" title={m.figee}>{m.verrou}</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <details style={{ marginTop: '0.75rem' }}>
              <summary>{m.toutes(lues.valeur.total, Boolean(cherche))}</summary>
              <form action={supprimer.bind(null, id, t.nom, cherche)} style={{ marginTop: '0.5rem' }}>
                <input type="hidden" name="toutes" value="oui" />
                <p className="attenue">{m.toutesAide(lues.valeur.total, t.libelle)}</p>
                <label className="ligne"><input type="checkbox" name="confirme" value="oui" required /> {m.toutesConfirme(lues.valeur.total)}</label>
                <button type="submit" className="danger" style={{ marginTop: '0.5rem' }}>{m.toutesBouton(lues.valeur.total)}</button>
              </form>
            </details>
            <div className="ligne">
              {page > 0 && <Link href={lien({ page: String(page - 1) })}>{m.precedentes}</Link>}
              {(page + 1) * PAR_PAGE < lues.valeur.total && <Link href={lien({ page: String(page + 1) })}>{m.suivantes}</Link>}
            </div>
          </>
        )}
      </div>
      {corbeille.length > 0 && !vuePlanning && (
        <div className="carte">
          <h2>{m.corbeille}</h2>
          <ul>{corbeille.map((c) => (
            <li key={c.lot} className="ligne" style={{ justifyContent: 'space-between' }}>
              <span>{m.lot(c.nombre, enTexte({ type: 'date_heure' }, c.le, p.langue))}</span>
              <form action={restaurer.bind(null, id, t.nom, c.lot)}><button type="submit" className="discret">{m.restaurer}</button></form>
            </li>))}</ul>
        </div>
      )}
    </main>
  );
}


/** Les lignes que chaque référence de la table peut désigner (au plus 200 par table), nommées par leur premier texte. */
async function lesReferences(p: Extract<Awaited<ReturnType<typeof leProjet>>, { ok: true }>, t: TableDeLaConsole): Promise<References> {
  const cibles = [...new Set(t.colonnes.filter((c) => c.type === 'reference' && c.table).map((c) => c.table!))];
  const r = new Map<string, { id: string; nom: string }[]>();
  await Promise.all(cibles.map(async (nom) => {
    const cible = p.tables.find((x) => x.nom === nom);
    const l = cible ? await p.donnees.lire(p.schema, nom, { limite: 200 }) : null;
    if (cible && l?.lu) r.set(nom, l.valeur.lignes.map((x) => ({ id: String(x.id), nom: leNomDUneLigne(cible, x) })));
  }));
  return r;
}


function LeFormulaire({ id, t, ligne, defauts = {}, depuis, references, m, langue, annuler }: { id: string; t: TableDeLaConsole; ligne: Ligne | null; defauts?: Readonly<Record<string, string>>; depuis: { vue?: string; semaine?: string; mois?: string }; references: References; m: Mots; langue: 'fr' | 'en'; annuler: string }) {
  const valeur = (c: Colonne): string => {
    const v = ligne?.[c.nom];
    if (v === null || v === undefined) return defauts[c.nom] ?? '';
    if (c.type === 'date_heure' && typeof v === 'string') return new Date(v).toISOString().slice(0, 16);
    return String(v);
  };
  const ligneId = ligne ? String(ligne.id) : null;
  return (
    <div className="carte">
      <h2>{ligne ? leNomDUneLigne(t, ligne) : m.nouvelle}</h2>
      <form action={enregistrer.bind(null, id, t.nom, ligneId, depuis)}>
        {t.colonnes.map((c) => (
          <div key={c.nom} style={{ margin: '0.6rem 0' }}>
            <label htmlFor={`c-${c.nom}`}>{c.libelle}{c.obligatoire && c.ecrivable ? ' *' : ''}</label>
            {estUnFichier(c) && ligne && !seModifie(t, ligne) ? <p className="attenue">{leNomDuFichier(ligne[c.nom]) ?? m.fichierAucun}</p>
              : estUnFichier(c) ? <LeChampDuFichier id={id} table={t.nom} ligne={ligneId} c={c} valeur={ligne?.[c.nom]} m={m} />
              : !c.ecrivable ? <p className="attenue">{ligne ? enTexte(c, ligne[c.nom], langue) : '—'} · {m.nonEcrit}</p>
              : c.type === 'booleen' ? <input id={`c-${c.nom}`} type="checkbox" name={c.nom} defaultChecked={ligne?.[c.nom] === true} />
              : c.type === 'texte_long' ? <textarea id={`c-${c.nom}`} name={c.nom} defaultValue={valeur(c)} rows={4} required={c.obligatoire} />
              : c.type === 'choix' ? <select id={`c-${c.nom}`} name={c.nom} defaultValue={valeur(c)} required={c.obligatoire}><option value="">{m.choisir}</option>{(c.valeurs ?? []).map((v) => <option key={v} value={v}>{v}</option>)}</select>
              : c.type === 'reference' ? <select id={`c-${c.nom}`} name={c.nom} defaultValue={valeur(c)} required={c.obligatoire}><option value="">{m.choisir}</option>{(references.get(c.table ?? '') ?? []).map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select>
              : <input id={`c-${c.nom}`} name={c.nom} defaultValue={valeur(c)} required={c.obligatoire}
                  type={c.type === 'date' ? 'date' : c.type === 'date_heure' ? 'datetime-local' : 'text'}
                  inputMode={c.type === 'nombre' || c.type === 'montant' ? 'decimal' : c.type === 'entier' ? 'numeric' : undefined} />}
          </div>
        ))}
        <div className="ligne"><button type="submit">{m.enregistrer}</button><Link className="bouton discret" href={annuler}>{m.annuler}</Link></div>
      </form>
      {ligneId && <form action={supprimer.bind(null, id, t.nom, '')} style={{ marginTop: '0.75rem' }}>
        <input type="hidden" name="seule" value={ligneId} />
        <details><summary>{m.supprimer}</summary><button type="submit" className="discret" style={{ marginTop: '0.5rem' }}>{m.supprimerQ}</button></details>
      </form>}
    </div>
  );
}

/** L'adresse où la console ouvre le fichier d'une ligne (`./fichier/route.ts`). */
const lienDuFichier = (id: string, table: string, ligne: string, colonne: string): string =>
  `/projets/${id}/donnees/fichier?${new URLSearchParams({ table, ligne, colonne })}`;

/**
 * Le fichier d'une ligne dans son formulaire (Antoine, 09/12 : « vavi ne doit pas empêcher de déposer des fichiers ») :
 * celui déposé, à ouvrir ou retirer, et le champ où en choisir un autre ; il part avec « Enregistrer ».
 */
function LeChampDuFichier({ id, table, ligne, c, valeur, m }: { id: string; table: string; ligne: string | null; c: Colonne; valeur: unknown; m: Mots }) {
  const nom = leNomDuFichier(valeur);
  const mo = OCTETS_D_UNE_PIECE / 1024 / 1024;
  return (
    <div>
      {nom && ligne ? <p className="ligne" style={{ margin: '0.25rem 0' }}>
        <span>{m.fichierActuel} <a href={lienDuFichier(id, table, ligne, c.nom)}>{nom}</a></span>
        <label className="ligne attenue"><input type="checkbox" name={`retirer.${c.nom}`} /> {m.fichierRetirer}</label>
      </p> : <p className="attenue" style={{ margin: '0.25rem 0' }}>{m.fichierAucun}</p>}
      <input id={`c-${c.nom}`} name={c.nom} type="file" accept={c.type === 'image' ? 'image/jpeg,image/png,image/webp' : undefined} />
      <p className="attenue" style={{ margin: '0.25rem 0' }}>{c.type === 'image' ? m.fichierAideImage(mo) : m.fichierAide(mo)}</p>
    </div>
  );
}

/** Les fermetures posées dans « Disponibilités » ; aucune quand la base ne les a pas encore (posée avant le 08/12). */
async function lesFermetures(id: string, schema: string, table: string): Promise<Fermeture[]> {
  const base = clientDeService();
  const servi = await leProjetServi(base, id);
  if (!servi.lu || !servi.valeur) return [];
  const d = await lesDisponibilitesTenues({ base, proprietaire: servi.valeur.proprietaire, schema, table });
  return d.lu ? d.valeur.fermetures.map((f) => ({ ressource: f.ressource, debut: f.debut, fin: f.fin })) : [];
}
