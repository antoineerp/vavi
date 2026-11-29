/**
 * /projets/<id>/plan — « Plan » (Antoine, 29/11 : un plan marketing et un plan d'action commercial, réalisés par des agents,
 * leurs retombées suivies). Le plan que Claude a écrit avec le propriétaire (`src/plan.json`, `lib/resultats/le-plan.ts`) :
 * l'offre et les cibles ; chaque objectif face au réel du mois en cours et au rythme attendu ; chaque action, qui la fait,
 * et pour un agent sa dernière course ; pour une campagne, ses visites du mois. Lecture seule : le plan se change avec Claude.
 *
 * Ce qu'il remplace : rien ; un plan marketing restait un document à part, jamais confronté aux chiffres.
 */
import Link from 'next/link';
import { leProjet } from '../le-projet';
import { leManifesteStocke } from '@/lib/projets/l-arbre-d-un-projet';
import { CHEMIN_DU_PLAN, lAvancement, lireLePlan, type Mesure } from '@/lib/resultats/le-plan';
import { lesResultats } from '@/lib/resultats/les-resultats';
import { lesDonneesDesResultats } from '@/lib/resultats/sur-supabase';

export const dynamic = 'force-dynamic';

const MOTS = {
  fr: {
    titre: 'Plan', explication: 'Le plan marketing et commercial que vous avez arrêté avec Claude, confronté au réel du mois. Pour le changer, demandez-le à Claude.',
    sansPlan: 'Pas encore de plan. Dans Claude, demandez : « Sois mon directeur marketing et commercial : fais-moi un plan pour trouver des clients. » Claude vous pose ses questions, écrit le plan avec vous, puis les agents qui le réalisent.',
    ecarts: 'Ce que Claude doit corriger dans le plan :', offre: 'L’offre', cibles: 'Les cibles', objectifs: 'Les objectifs de ce mois', actions: 'Les actions', canaux: 'Les canaux',
    mesures: { visites: 'Visites du site', messages: 'Messages reçus', ventes: 'Ventes', chiffre_affaires: 'Chiffre d’affaires', envoyes: 'Messages de démarchage envoyés' } as Record<Mesure, string>,
    surObjectif: (r: string, o: string, p: number) => `${r} sur ${o} (${p} %)`, attendu: (a: string) => `rythme attendu à ce jour : ${a}`, enAvance: 'en avance', enRetard: 'en retard',
    moi: 'vous', agent: (a: string) => `l’agent « ${a} »`, derniere: 'dernière course', jamais: 'pas encore lancé', ok: 'réussie', ko: 'arrêtée', visites: (n: number) => `${n} visite(s) ce mois-ci`,
    budget: (b: string) => `Budget : ${b} par mois`, voir: 'Voir les résultats détaillés',
  },
  en: {
    titre: 'Plan', explication: 'The marketing and sales plan you agreed with Claude, against this month’s reality. To change it, ask Claude.',
    sansPlan: 'No plan yet. In Claude, ask: “Be my marketing and sales director: make me a plan to find clients.” Claude asks its questions, writes the plan with you, then the agents that carry it out.',
    ecarts: 'What Claude must fix in the plan:', offre: 'The offer', cibles: 'The targets', objectifs: 'This month’s objectives', actions: 'The actions', canaux: 'The channels',
    mesures: { visites: 'Site visits', messages: 'Messages received', ventes: 'Sales', chiffre_affaires: 'Revenue', envoyes: 'Outreach messages sent' } as Record<Mesure, string>,
    surObjectif: (r: string, o: string, p: number) => `${r} of ${o} (${p}%)`, attendu: (a: string) => `expected pace to date: ${a}`, enAvance: 'ahead', enRetard: 'behind',
    moi: 'you', agent: (a: string) => `the agent “${a}”`, derniere: 'last run', jamais: 'not run yet', ok: 'done', ko: 'stopped', visites: (n: number) => `${n} visit(s) this month`,
    budget: (b: string) => `Budget: ${b} per month`, voir: 'See the detailed results',
  },
} as const;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { c, t, date } = await leProjet(id, 'plan');
  const m = MOTS[c.langue];
  const l = c.langue;
  const fmt = (n: number) => n.toLocaleString(l === 'fr' ? 'fr-FR' : 'en-US', { maximumFractionDigits: 1 });
  const f = await c.projets.fichiers(c.compte, id);
  if (!f.lu) return <main className="console"><h1>{m.titre}</h1><p role="alert">{t.erreur} {f.pourquoi}</p></main>;
  const man = leManifesteStocke(f.valeur.get('app.json'));
  const agents = man.lu ? man.manifeste.agents.map((a) => a.nom) : [];
  const lu = lireLePlan(f.valeur.get(CHEMIN_DU_PLAN), agents);
  if (!lu) return <main className="console"><h1>{m.titre}</h1><p className="attenue">{m.explication}</p><section className="carte"><p>{m.sansPlan}</p></section></main>;
  const { plan, ecarts } = lu;
  const maintenant = new Date();
  const jour = maintenant.getUTCDate();
  const joursDuMois = new Date(Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth() + 1, 0)).getUTCDate();
  const [d, courses] = await Promise.all([
    lesDonneesDesResultats(c.base, id, jour, maintenant),
    c.base.from('vavi_agents_courses').select('agent, cree_le, ok, fini_le').eq('projet', id).order('id', { ascending: false }).limit(200)
      .returns<{ agent: string; cree_le: string; ok: boolean | null; fini_le: string | null }[]>(),
  ]);
  const r = d.lu ? lesResultats(d.valeur) : null;
  const devise = r?.ventes[0]?.devise ?? (man.lu ? man.manifeste.vente?.devise : undefined) ?? 'EUR';
  const reel: Record<Mesure, number> | null = r ? {
    visites: r.visites, messages: r.messages, ventes: r.nombreDeVentes, envoyes: r.demarchage.envoyes,
    chiffre_affaires: (r.ventes.find((v) => v.devise === devise)?.centimes ?? 0) / 100,
  } : null;
  const valeur = (mesure: Mesure, n: number) => (mesure === 'chiffre_affaires' ? n.toLocaleString(l === 'fr' ? 'fr-FR' : 'en-US', { style: 'currency', currency: devise }) : fmt(n));
  const derniere = (agent: string) => (courses.data ?? []).find((x) => x.agent === agent);
  return (
    <main className="console">
      <h1>{m.titre}</h1>
      <p className="attenue">{m.explication}</p>
      {ecarts.length > 0 && <div className="carte" role="alert"><strong>{m.ecarts}</strong><ul>{ecarts.map((e) => <li key={e} className="mono">{e}</li>)}</ul></div>}
      {(plan.offre || plan.budget_par_mois !== null) && (
        <section className="carte">
          {plan.offre && <><h2>{m.offre}</h2><p>{plan.offre}</p></>}
          {plan.budget_par_mois !== null && <p className="attenue">{m.budget(valeur('chiffre_affaires', plan.budget_par_mois))}</p>}
        </section>
      )}
      {plan.objectifs.length > 0 && (
        <section className="carte">
          <h2>{m.objectifs}</h2>
          {!reel ? <p role="alert">{t.erreur} {d.lu ? '' : d.pourquoi}</p> : (
            <ul className="liste">
              {plan.objectifs.map((o) => {
                const a = lAvancement(o, reel[o.mesure], jour, joursDuMois);
                return (
                  <li key={o.mesure} style={{ display: 'block' }}>
                    <strong>{m.mesures[o.mesure]}</strong> · {m.surObjectif(valeur(o.mesure, a.reel), valeur(o.mesure, o.par_mois), a.part)}
                    <div aria-hidden style={{ height: '0.5rem', background: 'var(--bord)', borderRadius: 999, overflow: 'hidden', margin: '0.35rem 0' }}>
                      <div style={{ height: '100%', width: `${Math.min(100, a.part)}%`, background: a.enAvance ? 'var(--vert)' : 'var(--ambre)' }} />
                    </div>
                    <span className="attenue">{m.attendu(valeur(o.mesure, a.attendu))} · {a.enAvance ? m.enAvance : m.enRetard}</span>
                  </li>
                );
              })}
            </ul>
          )}
          <p><Link href={`/projets/${id}/resultats`}>{m.voir}</Link></p>
        </section>
      )}
      {plan.actions.length > 0 && (
        <section className="carte">
          <h2>{m.actions}</h2>
          <ul className="liste">
            {plan.actions.map((a, i) => {
              const course = a.qui === 'moi' ? null : derniere(a.qui.agent);
              const visites = a.campagne ? r?.campagnes.find((x) => x.campagne === a.campagne)?.visites ?? 0 : null;
              return (
                <li key={i} style={{ display: 'block' }}>
                  <strong>{a.titre}</strong> <span className="attenue">· {a.qui === 'moi' ? m.moi : m.agent(a.qui.agent)}{a.canal ? ` · ${a.canal}` : ''}{a.quand ? ` · ${a.quand}` : ''}</span>
                  {a.qui !== 'moi' && <div className="attenue">{course ? `${m.derniere} : ${date(course.cree_le)} · ${course.fini_le === null ? '…' : course.ok ? m.ok : m.ko}` : m.jamais}</div>}
                  {visites !== null && <div className="attenue"><span className="mono">{a.campagne}</span> · {m.visites(visites)}</div>}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {(plan.cibles.length > 0 || plan.canaux.length > 0) && (
        <section className="carte">
          {plan.cibles.length > 0 && <><h2>{m.cibles}</h2><ul>{plan.cibles.map((x) => <li key={x.nom}><strong>{x.nom}</strong>{x.pourquoi ? ` — ${x.pourquoi}` : ''}</li>)}</ul></>}
          {plan.canaux.length > 0 && <><h2>{m.canaux}</h2><p>{plan.canaux.join(' · ')}</p></>}
        </section>
      )}
    </main>
  );
}
