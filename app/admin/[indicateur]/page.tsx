/** /admin/<chiffre> — le détail d'une tuile du tableau de bord (`lib/administration/le-detail.ts`, Antoine 07/12), sans les comptes administrateurs. */
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { lAdministrateur } from '@/app/_partage/l-administration-reelle';
import { BarreDuCompte } from '@/app/_partage/la-barre-du-compte';
import { Aire } from '@/app/_partage/les-graphiques';
import { estAdministrateur, leTableau, sansLesAdministrateurs, VARIABLE_DES_ADMINISTRATEURS } from '@/lib/administration/le-tableau';
import { estUnIndicateur, leDetail, LES_INDICATEURS } from '@/lib/administration/le-detail';
import { schemaDuProjet } from '@/lib/relais/le-schema-d-une-app';
import { date, euros, lEtat } from '../les-mots';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Détail — Administration — vavi', robots: { index: false, follow: false } };

const JOURS = 30;
const JOUR_MS = 86_400_000;

export default async function Page({ params }: { params: Promise<{ indicateur: string }> }) {
  const { indicateur } = await params;
  if (!estUnIndicateur(indicateur)) notFound();
  const { sur, courriel: moi } = await lAdministrateur();
  const maintenant = Date.now();
  const depuis = new Date(maintenant - JOURS * JOUR_MS).toISOString();
  const debut = new Date(maintenant - (JOURS - 1) * JOUR_MS).toISOString();
  const jours = Array.from({ length: JOURS }, (_, i) => new Date(maintenant - (JOURS - 1 - i) * JOUR_MS).toISOString().slice(0, 10));
  const [lu, comptesLus, activite, accueil, builds, visites] = await Promise.all([sur.leTableauBrut(depuis), sur.lesComptes(), sur.lActiviteBrute(debut), sur.lAccueilBrut(debut),
    sur.lesBuilds(debut.slice(0, 10)), sur.lesVisitesDesSites(debut)]);
  const coquille = (corps: React.ReactNode) => <div className="coquille"><BarreDuCompte langue="fr" courriel={moi} ici="admin" /><main className="pilote"><div className="console">{corps}</div></main></div>;
  if (!lu.lu || !comptesLus.lu) return coquille(<><h1>{LES_INDICATEURS[indicateur]}</h1><p role="alert">Je n’ai pas pu lire la base : {!lu.lu ? lu.pourquoi : !comptesLus.lu ? comptesLus.pourquoi : ''}</p></>);
  // Même règle que le tableau de bord : les comptes administrateurs et leurs projets n'y sont pas.
  const admins = new Set(comptesLus.valeur.filter((c) => estAdministrateur(process.env[VARIABLE_DES_ADMINISTRATEURS], { id: c.id, courriel: c.courriel, confirme: true })).map((c) => c.id));
  const t = leTableau(sansLesAdministrateurs(lu.valeur, admins), comptesLus.valeur.filter((c) => !admins.has(c.id)), maintenant, schemaDuProjet);
  const d = leDetail(indicateur, { t, jours, admins, activite: activite.lu ? activite.valeur : null, accueil: accueil.lu ? accueil.valeur : null,
    builds: builds.lu ? builds.valeur : null, visites: visites.lu ? visites.valeur : null, dire: { etat: (c) => lEtat(c.etat), date, euros } });
  return coquille(<>
    <p><Link href="/admin">← Tableau de bord</Link></p>
    <div className="entete"><h1>{d.titre}</h1><span className="attenue">{JOURS} derniers jours · sans les comptes administrateurs</span></div>
    <nav className="onglets-du-detail" aria-label="Les autres chiffres">{Object.entries(LES_INDICATEURS).map(([k, titre]) => <Link key={k} href={`/admin/${k}`} aria-current={k === indicateur ? 'page' : undefined}>{titre}</Link>)}</nav>
    {d.serie && <div className="carte"><Aire serie={d.serie} langue="fr" /></div>}
    {d.tableaux.map((tab) => <section key={tab.titre}>
      <h2>{tab.titre}</h2>
      {tab.lignes.length === 0 ? <p className="carte attenue">{tab.vide}</p> : <div className="defile carte"><table className="tableau">
        <thead><tr>{tab.colonnes.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>{tab.lignes.map((l, i) => <tr key={i}>{l.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table></div>}
    </section>)}
    {d.notes.map((n) => <p key={n} className="attenue">{n}</p>)}
  </>);
}
