/**
 * /projets/<id>/agents — « Agents » (Antoine, 29/11 : « une page pour que l'utilisateur puisse piloter les agents de son site
 * et suivre sa consommation réelle de tokens et mettre un plafond »). Chaque agent d'app.json : quand il se réveille, en pause
 * ou non, « Lancer maintenant » pour un agent à heure fixe ; les jetons d'IA du mois par agent (lus des réponses d'Anthropic)
 * et leur coût estimé ; le plafond de jetons du mois pour toute l'app ; les dernières courses, leur issue et leurs jetons ;
 * l'adresse des agents qu'un logiciel du propriétaire appelle (n8n, Make, Zapier) et la clé de ces appels (01/12).
 *
 * Ce qu'il remplace : rien ; la console ne montrait des agents que leurs adresses internet (« Fonctions »).
 */
import { leProjet, ERREURS } from '../le-projet';
import { leManifesteStocke } from '@/lib/projets/l-arbre-d-un-projet';
import type { Agent } from '@/lib/backend/app/les-agents';
import { laConsoDUnAgent, leCoutDuMois, lireLaConso, PRIX_PAR_MILLION } from '@/lib/agents/la-conso';
import { creerLaCleDesAppels, lancerMaintenant, mettreEnPause, poserLePlafond } from './gestes';
import { lAdresseDuWebhook, SECRET_DES_APPELS_ENTRANTS } from '@/lib/agents/l-appel-entrant';
import { leSecretScelle } from '@/lib/projets/les-projets';
import { ouvrirUnSecret } from '@/lib/mcp/les-jetons';
import { adresseDeLaPlateforme } from '@/lib/mcp/l-adresse';
import { sansLaPlateforme } from '@/lib/projets/l-espace-du-client';

export const dynamic = 'force-dynamic';

const JOURS = { fr: ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'], en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] } as const;

const MOTS = {
  fr: {
    titre: 'Agents',
    explication: 'Vos agents travaillent sans personne devant l’écran. Ici, vous les mettez en pause, vous suivez ce qu’ils consomment en IA ce mois-ci, et vous fixez un plafond pour toute l’app.',
    sansAgent: 'Cette app n’a pas encore d’agent. Demandez-en un à Claude : « chaque lundi, relance les factures en retard ».',
    illisible: 'app.json ne se lit pas : les agents ne s’affichent pas.',
    reveil: (r: Agent['reveil']): string => r.type === 'horaire'
      ? (r.cadence === 'horaire' ? 'chaque heure' : r.cadence === 'quotidien' ? `chaque jour à ${r.heure ?? 0} h` : `chaque ${JOURS.fr[r.jour ?? 1]} à ${r.heure ?? 0} h`)
      : r.type === 'evenement' ? `à chaque nouvelle ligne de « ${r.table} »` : r.type === 'bouton' ? 'depuis un bouton de l’app' : r.type === 'webhook' ? 'quand votre logiciel l’appelle (n8n, Make, Zapier)' : 'à chaque appel reçu au numéro de l’app',
    enPause: 'En pause', actif: 'Actif', pause: 'Mettre en pause', reprendre: 'Reprendre', lancer: 'Lancer maintenant',
    pauseDit: 'En pause, il ne se réveille plus : ni à son heure, ni sur une ligne, ni par un bouton, ni au téléphone. Un essai de Claude et « Lancer maintenant » passent quand même.',
    pasPublie: 'Cet agent n’est pas encore dans la version publiée : publiez-la d’abord.',
    ceMois: 'Ce mois-ci', courses: (n: number) => `${n} course${n > 1 ? 's' : ''}`, jetons: (e: number, s: number) => `${fmt('fr', e + s)} jetons (${fmt('fr', e)} lus, ${fmt('fr', s)} écrits)`,
    cout: (x: number | null) => (x === null ? 'coût : —' : `≈ ${x.toLocaleString('fr-FR', { style: 'currency', currency: 'USD', maximumFractionDigits: x < 1 ? 3 : 2 })}`),
    plafondTitre: 'Plafond du mois, pour toute l’app',
    plafondAide: 'Au-delà, chaque appel à l’IA d’un agent est refusé jusqu’au mois prochain (l’agent le lit comme une erreur et le journal le dit). Laissez vide pour aucun plafond. Exemples : 2000000, 2M, 500k.',
    plafondActuel: (p: number | null, j: number) => (p === null ? `Aucun plafond. ${fmt('fr', j)} jetons utilisés ce mois-ci.` : `${fmt('fr', j)} jetons utilisés sur ${fmt('fr', p)} (${Math.min(100, Math.round((j / Math.max(p, 1)) * 100))} %).`),
    poser: 'Enregistrer',
    estimation: 'Le coût est une estimation au prix public d’Anthropic (dollars, sans le cache ni les remises). La facture réelle arrive chez Anthropic, sur votre clé ANTHROPIC_API_KEY. Chaque agent garde aussi son plafond d’appels par jour (ia_par_jour).',
    recentes: 'Dernières courses', aucune: 'Aucune course pour l’instant.', ok: 'réussie', ko: 'arrêtée', enCours: 'en cours',
    declencheur: (d: Record<string, unknown>) => d.console ? 'lancée depuis la console' : d.type === 'horaire' ? 'à son heure' : d.type === 'evenement' ? 'nouvelle ligne' : d.type === 'bouton' ? 'bouton' : d.type === 'appel' ? (d.essai ? 'essai (appel feint)' : 'appel reçu') : d.type === 'webhook' ? (d.essai ? 'essai (appel feint)' : 'appelé par votre logiciel') : d.type === 'essai' ? 'essai de Claude' : String(d.type ?? ''),
    fait: { cle: 'La clé est prête : copiez-la dans votre logiciel.', pause: (a: string) => `« ${a} » est en pause.`, reprise: (a: string) => `« ${a} » reprend.`, plafond: 'Le plafond est enregistré.', sans_plafond: 'Plus de plafond.', lance: (a: string) => `« ${a} » est lancé : sa course apparaît ci-dessous dans un instant.` },
    prix: 'Prix utilisés (par million de jetons, lus / écrits)',
    entrants: 'Appels de votre logiciel (n8n, Make, Zapier)',
    entrantsAide: 'Votre logiciel réveille un agent en appelant son adresse (POST, corps JSON), avec l’en-tête Authorization: Bearer suivi de la clé. Dans n8n : un nœud « HTTP Request », Authentication « Header Auth », nom Authorization, valeur « Bearer » puis la clé. vavi répond aussitôt et l’agent tourne juste après, sur la version publiée.',
    adresse: 'Adresse', voirCle: 'Voir la clé', sansCle: 'Aucune clé pour l’instant : sans elle, les appels sont refusés.', creerCle: 'Créer la clé', renouveler: 'Renouveler la clé',
    renouvelerDit: 'Renouveler arrête aussitôt l’ancienne clé : collez la nouvelle dans votre logiciel.', cleIllisible: 'La clé ne se lit pas : renouvelez-la.',
  },
  en: {
    titre: 'Agents',
    explication: 'Your agents work without anyone in front of the screen. Here you pause them, follow what they use in AI this month, and set a cap for the whole app.',
    sansAgent: 'This app has no agent yet. Ask Claude for one: “every Monday, remind the late invoices”.',
    illisible: 'app.json cannot be read: the agents are not shown.',
    reveil: (r: Agent['reveil']): string => r.type === 'horaire'
      ? (r.cadence === 'horaire' ? 'every hour' : r.cadence === 'quotidien' ? `every day at ${r.heure ?? 0}:00` : `every ${JOURS.en[r.jour ?? 1]} at ${r.heure ?? 0}:00`)
      : r.type === 'evenement' ? `on each new row of “${r.table}”` : r.type === 'bouton' ? 'from a button of the app' : r.type === 'webhook' ? 'when your software calls it (n8n, Make, Zapier)' : 'on each call to the app’s number',
    enPause: 'Paused', actif: 'Active', pause: 'Pause', reprendre: 'Resume', lancer: 'Run now',
    pauseDit: 'Paused, it no longer wakes up: not at its time, not on a row, not from a button, not on the phone. A try by Claude and “Run now” still go through.',
    pasPublie: 'This agent is not in the published version yet: publish it first.',
    ceMois: 'This month', courses: (n: number) => `${n} run${n > 1 ? 's' : ''}`, jetons: (e: number, s: number) => `${fmt('en', e + s)} tokens (${fmt('en', e)} in, ${fmt('en', s)} out)`,
    cout: (x: number | null) => (x === null ? 'cost: —' : `≈ ${x.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: x < 1 ? 3 : 2 })}`),
    plafondTitre: 'Monthly cap, for the whole app',
    plafondAide: 'Beyond it, each AI call of an agent is refused until next month (the agent reads it as an error and the log says so). Leave empty for no cap. Examples: 2000000, 2M, 500k.',
    plafondActuel: (p: number | null, j: number) => (p === null ? `No cap. ${fmt('en', j)} tokens used this month.` : `${fmt('en', j)} tokens used of ${fmt('en', p)} (${Math.min(100, Math.round((j / Math.max(p, 1)) * 100))}%).`),
    poser: 'Save',
    estimation: 'The cost is an estimate at Anthropic’s public price (dollars, without caching or discounts). The real bill comes from Anthropic, on your ANTHROPIC_API_KEY. Each agent also keeps its daily cap of calls (ia_par_jour).',
    recentes: 'Recent runs', aucune: 'No run yet.', ok: 'done', ko: 'stopped', enCours: 'running',
    declencheur: (d: Record<string, unknown>) => d.console ? 'run from the console' : d.type === 'horaire' ? 'at its time' : d.type === 'evenement' ? 'new row' : d.type === 'bouton' ? 'button' : d.type === 'appel' ? (d.essai ? 'try (feigned call)' : 'call received') : d.type === 'webhook' ? (d.essai ? 'try (feigned call)' : 'called by your software') : d.type === 'essai' ? 'try by Claude' : String(d.type ?? ''),
    fait: { cle: 'The key is ready: copy it into your software.', pause: (a: string) => `“${a}” is paused.`, reprise: (a: string) => `“${a}” resumes.`, plafond: 'The cap is saved.', sans_plafond: 'No cap any more.', lance: (a: string) => `“${a}” is running: its run shows below in a moment.` },
    prix: 'Prices used (per million tokens, in / out)',
    entrants: 'Calls from your software (n8n, Make, Zapier)',
    entrantsAide: 'Your software wakes an agent by calling its address (POST, JSON body), with the header Authorization: Bearer followed by the key. In n8n: an “HTTP Request” node, Authentication “Header Auth”, name Authorization, value “Bearer ” then the key. vavi answers at once and the agent runs right after, on the published version.',
    adresse: 'Address', voirCle: 'Show the key', sansCle: 'No key yet: without it, calls are refused.', creerCle: 'Create the key', renouveler: 'Renew the key',
    renouvelerDit: 'Renewing stops the old key at once: paste the new one in your software.', cleIllisible: 'The key cannot be read: renew it.',
  },
} as const;

function fmt(langue: 'fr' | 'en', n: number): string { return n.toLocaleString(langue === 'fr' ? 'fr-FR' : 'en-US'); }

interface CourseLue {
  id: number; agent: string; declencheur: Record<string, unknown> | null; cree_le: string; fini_le: string | null; ok: boolean | null;
  resultat: string | null; erreur: string | null; jetons_entree: number | null; jetons_sortie: number | null;
}

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const q = await searchParams;
  // Sert aussi l'espace du client (07/12), à qui en a le droit : ni vavi ni Claude dans ses mots.
  const { c, t, date } = await leProjet(id, 'agents', { droit: 'agents' });
  const m = c.espace ? sansLaPlateforme(MOTS[c.langue], c.qui, c.langue) : MOTS[c.langue];
  const f = await c.projets.fichiers(c.compte, id);
  const man = f.lu ? leManifesteStocke(f.valeur.get('app.json')) : null;
  if (!man?.lu) return <main className="console"><h1>{m.titre}</h1><p role="alert">{m.illisible}</p></main>;
  const agents = man.manifeste.agents;
  if (agents.length === 0) return <main className="console"><h1>{m.titre}</h1><p>{m.sansAgent}</p></main>;
  const [conso, courses, reveils] = await Promise.all([
    c.base.rpc('vavi_conso_des_agents', { p_projet: id }).then((r) => (r.error ? { lu: false as const, pourquoi: r.error.message } : lireLaConso(r.data))),
    c.base.from('vavi_agents_courses').select('id, agent, declencheur, cree_le, fini_le, ok, resultat, erreur, jetons_entree, jetons_sortie')
      .eq('projet', id).order('id', { ascending: false }).limit(30).returns<CourseLue[]>(),
    c.base.from('vavi_agents_reveils').select('agent').eq('projet', id).returns<{ agent: string }[]>(),
  ]);
  const publies = new Set((reveils.data ?? []).map((x) => x.agent));
  // Les agents qu'un logiciel du propriétaire appelle (01/12) : leur adresse, et LA clé de l'app, lue ici seulement.
  // Dans l'espace du client : jamais (cette clé se lit en clair ; une clé ne s'y montre pas).
  const appeles = c.espace ? [] : agents.filter((a) => a.reveil.type === 'webhook');
  const scellee = appeles.length ? await leSecretScelle(c.base, id, SECRET_DES_APPELS_ENTRANTS) : null;
  const cle = scellee?.lu && scellee.valeur ? ouvrirUnSecret(id, SECRET_DES_APPELS_ENTRANTS, scellee.valeur) : null;
  const agent = q.agent ?? '';
  const message = q.fait === 'cle' ? m.fait.cle : q.fait === 'pause' ? m.fait.pause(agent) : q.fait === 'reprise' ? m.fait.reprise(agent) : q.fait === 'plafond' ? m.fait.plafond
    : q.fait === 'sans_plafond' ? m.fait.sans_plafond : q.fait === 'lance' ? m.fait.lance(agent)
      : q.erreur === 'pas_publie' ? m.pasPublie
        : q.erreur ? `${t.erreur} ${ERREURS[q.erreur]?.[c.langue] ?? q.erreur}${q.detail ? ` ${q.detail}` : ''}` : null;
  const libelle = (nom: string) => agents.find((a) => a.nom === nom)?.libelle ?? nom;
  return (
    <main className="console">
      <h1>{m.titre}</h1>
      <p className="attenue">{m.explication}</p>
      {message && <div className="carte" role={q.erreur ? 'alert' : 'status'}>{message}</div>}
      {!conso.lu && <p role="alert">{t.erreur} {conso.pourquoi}</p>}

      <section className="carte">
        <ul className="liste">
          {agents.map((a) => {
            const enPause = conso.lu && conso.valeur.enPause.includes(a.nom);
            const s = conso.lu ? laConsoDUnAgent(conso.valeur, a.nom) : null;
            return (
              <li key={a.nom} style={{ alignItems: 'flex-start' }}>
                <span style={{ flex: '1 1 18rem' }}>
                  <strong>{a.libelle}</strong> <span style={{ color: enPause ? 'var(--ambre)' : 'var(--vert)', fontWeight: 600 }}>{enPause ? m.enPause : m.actif}</span><br />
                  <span className="attenue">{a.dit}</span><br />
                  <span className="attenue">{m.reveil(a.reveil)}</span>
                  {s && <><br /><span>{m.ceMois} : {m.courses(s.courses)} · {m.jetons(s.jetons.entree, s.jetons.sortie)} · {m.cout(s.cout)}</span></>}
                </span>
                <span style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {a.reveil.type === 'horaire' && publies.has(a.nom) && <form action={lancerMaintenant.bind(null, id, a.nom)}><button type="submit">{m.lancer}</button></form>}
                  <form action={mettreEnPause.bind(null, id, a.nom, !enPause)}><button type="submit">{enPause ? m.reprendre : m.pause}</button></form>
                </span>
              </li>
            );
          })}
        </ul>
        <p className="attenue">{m.pauseDit}</p>
      </section>

      {appeles.length > 0 && (
        <section className="carte">
          <h2>{m.entrants}</h2>
          <p className="attenue">{m.entrantsAide}</p>
          <ul className="liste">
            {appeles.map((a) => (
              <li key={a.nom} style={{ display: 'block' }}>
                <strong>{a.libelle}</strong>{!publies.has(a.nom) && <span className="attenue"> · {m.pasPublie}</span>}<br />
                <span className="attenue">{m.adresse} : </span><code className="mono" style={{ wordBreak: 'break-all' }}>{lAdresseDuWebhook(adresseDeLaPlateforme(), id, a.nom)}</code>
              </li>
            ))}
          </ul>
          {cle?.lu ? <details><summary>{m.voirCle}</summary><code className="mono" style={{ wordBreak: 'break-all' }}>{cle.valeur}</code></details>
            : <p className="attenue">{cle ? m.cleIllisible : m.sansCle}</p>}
          <form action={creerLaCleDesAppels.bind(null, id)} style={{ marginTop: '0.6rem' }}><button type="submit">{cle ? m.renouveler : m.creerCle}</button></form>
          {cle && <p className="attenue">{m.renouvelerDit}</p>}
        </section>
      )}

      <section className="carte">
        <h2>{m.plafondTitre}</h2>
        {conso.lu && <p>{m.plafondActuel(conso.valeur.plafond, conso.valeur.jetons)} {m.cout(leCoutDuMois(conso.valeur))}</p>}
        {conso.lu && conso.valeur.plafond !== null && (
          <div aria-hidden="true" style={{ height: '0.5rem', background: 'var(--bord)', borderRadius: '999px', overflow: 'hidden', marginBottom: '0.8rem' }}>
            <div style={{ height: '100%', width: `${Math.min(100, (conso.valeur.jetons / Math.max(conso.valeur.plafond, 1)) * 100)}%`, background: conso.valeur.jetons >= conso.valeur.plafond ? 'var(--alerte)' : 'var(--accent)' }} />
          </div>
        )}
        <form action={poserLePlafond.bind(null, id)} autoComplete="off" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <label style={{ flex: '1 1 14rem' }}>{m.plafondTitre}
            <input name="plafond" inputMode="numeric" maxLength={40} defaultValue={conso.lu && conso.valeur.plafond !== null ? String(conso.valeur.plafond) : ''} placeholder="2M" style={{ width: '100%' }} />
          </label>
          <button type="submit">{m.poser}</button>
        </form>
        <p className="attenue">{m.plafondAide}</p>
        <p className="attenue">{m.estimation}</p>
        <details><summary className="attenue">{m.prix}</summary>
          <ul className="attenue">{Object.entries(PRIX_PAR_MILLION).map(([mod, p]) => <li key={mod}><span className="mono">{mod}</span> : {p.entree} $ / {p.sortie} $</li>)}</ul>
        </details>
      </section>

      <section className="carte">
        <h2>{m.recentes}</h2>
        {courses.error ? <p role="alert">{t.erreur} {courses.error.message}</p> : (courses.data ?? []).length === 0 ? <p className="attenue">{m.aucune}</p> : (
          <ul className="liste">
            {(courses.data ?? []).map((x) => {
              const j = (x.jetons_entree ?? 0) + (x.jetons_sortie ?? 0);
              return (
                <li key={x.id} style={{ display: 'block' }}>
                  <strong>{libelle(x.agent)}</strong> <span className="attenue">· {date(x.cree_le)} · {m.declencheur(x.declencheur ?? {})} · {x.fini_le === null ? m.enCours : x.ok ? m.ok : m.ko}{j > 0 ? ` · ${fmt(c.langue, j)} ${c.langue === 'fr' ? 'jetons' : 'tokens'}` : ''}</span>
                  {(x.ok ? x.resultat : x.erreur) && <div className={x.ok ? 'attenue' : undefined} style={{ whiteSpace: 'pre-wrap', fontSize: '0.9em', marginTop: '0.25rem' }}>{(x.ok ? x.resultat : x.erreur)!.slice(0, 400)}</div>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
