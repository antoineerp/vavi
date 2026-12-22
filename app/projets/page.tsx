/**
 * /projets — le poste de pilotage du compte (Antoine, 25/11 : « des écrans de pilotage modernes, plus soignés, plus high
 * tech ») : quatre indicateurs, le trafic des sites en ligne sur 30 jours, la répartition des projets par état, une tuile par
 * projet (vignette, états, version, visites de la semaine, Claude au travail), l'activité récente. Le 03/12 (Antoine, sur son
 * exemple d'une console d'affaires) : compteurs, barre d'outils, cartes à pastilles au centre, graphiques à barres à droite.
 */
import Link from 'next/link';
import { laConsole } from '@/app/_partage/la-console';
import { TEXTES } from '@/app/_partage/textes';
import { LogoVavi } from '@/app/_partage/le-logo';
import { adressePubliqueAvec } from '@/app/_partage/l-adresse-des-apps';
import { laCarteDesDomainesReelle } from '@/app/_partage/les-domaines-reels';
import { BarreDuCompte, EnTeteDePilotage, type EtatDuProjet } from '@/app/_partage/la-barre-du-compte';
import { Icone } from '@/app/_partage/les-icones';
import { BarresHorizontales, BarresVerticales } from '@/app/_partage/les-graphiques';
import { FILTRES, type Filtre, estPublie, leFiltre, lesProjetsDuFiltre, claudeYTravaille, ilYA, lActivite, lEtat, lEvolution, laTeinte, lesJours } from '@/app/_partage/le-pilotage';
import { lesVisites } from '@/lib/formulaires/sur-supabase';
import { resumerLAudience } from '@/lib/formulaires/l-audience';
import { retirerClaude } from './retirer-claude';
import { deplacerLeProjet, publier } from './[id]/gestes';
import { JOURS_DE_CORBEILLE, laCorbeille, lesJoursRestants } from '@/lib/projets/la-corbeille';
import { lesProjetsPartages } from '@/lib/projets/les-invites';
import { lienPourOuvrirDansClaude } from '@/lib/mcp/l-adresse';
import { branchementsSurSupabase } from '@/lib/mcp/la-portee';
import { LesBranchements } from './les-branchements';
import { MonClaudeSurUnProjetPartage } from './mon-claude-sur-un-projet-partage';
import { LesEtapes } from '@/app/commencer/les-etapes';
import { aBrancheClaude } from '@/lib/administration/sur-supabase';
import { lienDuPremierMessage } from '@/lib/administration/le-premier-pas';

export const dynamic = 'force-dynamic';

const MOTS = {
  fr: { sousTitre: 'Vos sites et vos apps, construits avec Claude : où en est chacun, en un coup d’œil.', nouveau: 'Nouveau projet dans Claude', console: 'Console',
    projets: 'Projets', avecApercu: (n: number) => `${n} avec un aperçu`, enLigne: 'En ligne', aPublierN: (n: number) => (n ? `${n} avec des changements à publier` : 'tout est publié'),
    visites: 'Visites · 30 j', evolution: 'sur 7 jours', pasDeBase: 'pas encore de semaine à comparer', claude: 'Claude au travail', claudeSous: (n: number) => (n ? 'conversation en cours' : 'aucune conversation en cours'),
    trafic: 'Trafic des sites en ligne', trafic30: '30 derniers jours, sans cookie, aperçus exclus', trafic4: 'Par semaine, 4 dernières semaines, sans cookie', parSite: 'Visites par site · 30 j', aucunTrafic: 'Aucun site en ligne pour l’instant : le trafic s’affichera après la première mise en ligne, depuis la page du projet.',
    traficIllisible: 'Les visites n’ont pas pu être lues ; réessayez dans un moment.',
    parc: 'État des projets', etats: { en_ligne: 'En ligne', a_publier: 'À publier', apercu: 'Aperçu seul', vide: 'Sans aperçu' } as Record<EtatDuProjet, string>,
    vosProjets: 'Vos projets', filtres: { tous: 'Tous', publies: 'Publiés', non_publies: 'Non publiés' } as Record<Filtre, string>,
    aucunFiltre: { tous: '', publies: 'Aucun projet publié pour l’instant : publiez-en un depuis sa page.', non_publies: 'Tous vos projets sont publiés.' } as Record<Filtre, string>, version: 'Version', semaine: 'Visites 7 j', modifie: 'Modifié', ouvrir: 'Ouvrir', dansClaude: 'Ouvrir dans Claude', publier: 'Publier', voirLeSite: 'Voir le site', voirLApercu: 'Aperçu',
    supprimer: 'Supprimer', mettreALaCorbeille: 'Mettre à la corbeille', supprimerQuoi: (n: string) => `${n} part à la corbeille et son site s’arrête. Vous pourrez le restaurer pendant ${JOURS_DE_CORBEILLE} jours, en bas de cette page.`,
    claudeTravaille: 'Claude travaille', activite: 'Activité récente', aucuneActivite: 'Rien encore.',
    evenements: { claude: 'Claude a travaillé sur', en_ligne: 'Mis en ligne :', version: 'Nouvelle version de' },
    pasTitre: 'Dernière étape : ajouter vavi dans Claude', pasTexte: 'Votre compte est prêt. C’est dans Claude que vous décrivez votre site ou votre app ; pour qu’il puisse le construire ici, ajoutez vavi une fois, en 2 minutes.',
    pretTitre: 'Claude est branché à votre compte', pretTexte: 'Ouvrez une nouvelle conversation dans Claude : le premier message est déjà écrit, complétez-le avec votre projet et envoyez-le. Votre projet apparaîtra ici dès son premier aperçu.',
    pretBouton: 'Commencer mon premier projet dans Claude', pretAstuce: 'Claude ne voit pas vavi ? Dans la conversation, vérifiez que vavi est activé dans le menu des outils, sous la zone de saisie.',
    claudeTitre: 'Claude et vavi', claudeConnecte: 'Claude se sert de vavi depuis vos conversations. Si vous le déconnectez, il perd tout accès à vos projets et devra redemander votre accord.' },
  en: { sousTitre: 'Your sites and apps, built with Claude: where each one stands, at a glance.', nouveau: 'New project in Claude', console: 'Console',
    projets: 'Projects', avecApercu: (n: number) => `${n} with a preview`, enLigne: 'Online', aPublierN: (n: number) => (n ? `${n} with changes to publish` : 'everything is published'),
    visites: 'Visits · 30 d', evolution: 'over 7 days', pasDeBase: 'no previous week to compare yet', claude: 'Claude at work', claudeSous: (n: number) => (n ? 'conversation in progress' : 'no conversation in progress'),
    trafic: 'Traffic of the online sites', trafic30: 'last 30 days, no cookies, previews excluded', trafic4: 'Per week, last 4 weeks, no cookies', parSite: 'Visits per site · 30 d', aucunTrafic: 'No site online yet: traffic will show after the first publish, from the project page.',
    traficIllisible: 'Visits could not be read; try again in a moment.',
    parc: 'Projects by status', etats: { en_ligne: 'Online', a_publier: 'To publish', apercu: 'Preview only', vide: 'No preview' } as Record<EtatDuProjet, string>,
    vosProjets: 'Your projects', filtres: { tous: 'All', publies: 'Published', non_publies: 'Not published' } as Record<Filtre, string>,
    aucunFiltre: { tous: '', publies: 'No published project yet: publish one from its page.', non_publies: 'All your projects are published.' } as Record<Filtre, string>, version: 'Version', semaine: 'Visits 7 d', modifie: 'Changed', ouvrir: 'Open', dansClaude: 'Open in Claude', publier: 'Publish', voirLeSite: 'View the site', voirLApercu: 'Preview',
    supprimer: 'Delete', mettreALaCorbeille: 'Move to the bin', supprimerQuoi: (n: string) => `${n} goes to the bin and its site stops. You can restore it for ${JOURS_DE_CORBEILLE} days, at the bottom of this page.`,
    claudeTravaille: 'Claude is working', activite: 'Recent activity', aucuneActivite: 'Nothing yet.',
    evenements: { claude: 'Claude worked on', en_ligne: 'Published:', version: 'New version of' },
    pasTitre: 'Last step: add vavi to Claude', pasTexte: 'Your account is ready. You describe your site or app in Claude; so that it can build it here, add vavi once, in 2 minutes.',
    pretTitre: 'Claude is connected to your account', pretTexte: 'Open a new conversation in Claude: the first message is already written, complete it with your project and send it. Your project will show here as soon as its first preview is ready.',
    pretBouton: 'Start my first project in Claude', pretAstuce: 'Claude does not see vavi? In the conversation, check that vavi is turned on in the tools menu, under the input box.',
    claudeTitre: 'Claude and vavi', claudeConnecte: 'Claude uses vavi from your conversations. If you disconnect it, it loses all access to your projects and will have to ask for your consent again.' },
} as const;

const nomDuJour = (j: string, langue: 'fr' | 'en') => new Date(`${j}T12:00:00Z`).toLocaleDateString(langue === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'short' });
const ICONE_D_EVENEMENT = { claude: 'eclair', en_ligne: 'globe', version: 'version' } as const;

export default async function Page({ searchParams }: { searchParams: Promise<{ claude?: string; fait?: string; erreur?: string; voir?: string; branchement?: string }> }) {
  const c = await laConsole('/projets');
  const carte = await laCarteDesDomainesReelle();
  const { claude, fait, erreur, voir, branchement } = await searchParams;
  // Les branchements liés à un projet (06/12) : illisibles tant que leur migration n'est pas posée, ils ne s'affichent pas.
  const branchements = await branchementsSurSupabase(c.base).lister(c.compte).catch(() => ({ lu: false as const, pourquoi: 'panne' }));
  const filtre = leFiltre(voir);
  const fr = c.langue === 'fr';
  // La corbeille (27/11) : illisible tant que sa migration n'est pas posée, elle ne s'affiche simplement pas.
  const corbeille = await laCorbeille(c.base, c.compte);
  // Les projets où le propriétaire a invité ce compte (30/11) : leurs textes et leurs images, rien d'autre.
  const partages = await lesProjetsPartages(c.base, c.courriel);
  const t = TEXTES[c.langue];
  const m = MOTS[c.langue];
  const l = await c.projets.lister(c.compte);
  const maintenant = Date.now();
  const projets = l.lu ? [...l.valeur].sort((a, b) => b.modifieLe.localeCompare(a.modifieLe)) : [];
  const enLigne = projets.filter(estPublie);
  const nombres = Object.fromEntries(FILTRES.map((f) => [f, lesProjetsDuFiltre(projets, f).length])) as Record<Filtre, number>;
  const montres = lesProjetsDuFiltre(projets, filtre);
  // Seul un site en ligne compte des visites : une lecture par site en ligne ; une lecture manquée ⇒ « — », jamais 0.
  const lues = await Promise.all(enLigne.map(async (p) => [p.id, await lesVisites(c.base, p.id, 30)] as const));
  const parProjet = new Map(lues.flatMap(([id, r]) => (r.lu ? [[id, lesJours(resumerLAudience(r.valeur).parJour, 30, maintenant)] as const] : [])));
  const toutLu = parProjet.size === enLigne.length;
  const serie = lesJours([...parProjet.values()].flat(), 30, maintenant);
  const total = serie.reduce((n, x) => n + x.visites, 0);
  const evolution = lEvolution(serie);
  const etats = projets.map(lEtat);
  const compter = (e: EtatDuProjet) => etats.filter((x) => x === e).length;
  const parts = (['en_ligne', 'a_publier', 'apercu', 'vide'] as const).map((e) => ({ nom: m.etats[e], valeur: compter(e), classe: e }));
  const actifs = projets.filter((p) => claudeYTravaille(p, maintenant)).length;
  // Sans projet : Claude est-il branché à ce compte ? Illisible (`null`) ⇒ les étapes, jamais une erreur.
  const branche = l.lu && projets.length === 0 ? (await aBrancheClaude(c.base, c.compte)) === true : false;
  const menu = projets.map((p) => ({ id: p.id, nom: p.nom, etat: lEtat(p), claude: claudeYTravaille(p, maintenant) }));
  return (
    <div className="coquille">
      <BarreDuCompte langue={c.langue} courriel={c.courriel} ici="projets" projets={menu} />
      <main className="pilote">
        <EnTeteDePilotage fil={[m.console, t.mesProjets]} titre={t.mesProjets} sousTitre={m.sousTitre} />
        {claude === 'retire' && <p className="carte" role="status">{t.claudeRetire}</p>}
        {claude === 'echec' && <p className="carte" role="alert">{t.claudeEchec}</p>}
        {fait === 'corbeille' && <p className="carte" role="status">{fr ? 'Projet mis à la corbeille : son site est arrêté. Vous pouvez le restaurer en bas de cette page pendant 30 jours.' : 'Project moved to the bin: its site is stopped. You can restore it at the bottom of this page for 30 days.'}</p>}
        {erreur && <p className="carte" role="alert">{erreur === 'introuvable' ? (fr ? 'Ce projet n’est plus dans votre corbeille (déjà restauré, ou effacé après 30 jours).' : 'This project is no longer in your bin (already restored, or erased after 30 days).') : t.erreur}</p>}
        {partages.lu && partages.valeur.length > 0 && (
          <section className="panneau" aria-labelledby="partages">
            <div className="panneau-tete"><div><h2 id="partages">{fr ? 'Projets partagés avec vous' : 'Projects shared with you'}</h2>
              <p className="attenue">{partages.valeur.some((x) => x.droits.includes('claude'))
                ? (fr ? 'Ouvrez-les comme vos projets. Là où le propriétaire vous l’a permis, toute la console du projet vous est ouverte, et votre Claude le modifie avec le connecteur vavi.' : 'Open them like your own projects. Where the owner allowed it, the whole project console is open to you, and your Claude changes it through the vavi connector.')
                : (fr ? 'Vous pouvez y modifier les textes et les images.' : 'You can edit their texts and images.')}</p></div></div>
            {branchement === 'echec' && <p role="alert">{fr ? 'Le branchement n’a pas pu être créé : le propriétaire ne vous a peut-être plus ouvert ce projet à Claude. Réessayez ou demandez-lui.' : 'The connection could not be created: the owner may no longer allow your Claude on this project. Try again or ask them.'}</p>}
            <ul className="liste">{partages.valeur.map((x) => (
              <li key={x.id} style={{ display: 'block' }}><Link href={x.droits.includes('claude') ? `/projets/${x.id}` : `/projets/${x.id}/gerer`}>{x.nom}</Link>
                {x.droits.includes('claude') && branchements.lu && <MonClaudeSurUnProjetPartage langue={c.langue} projet={x.id} nom={x.nom} branchements={branchements.valeur} />}</li>
            ))}</ul>
          </section>
        )}
        {!l.lu ? <p role="alert">{t.erreur} {l.pourquoi}</p> : projets.length === 0 && partages.lu && partages.valeur.length > 0 ? null : projets.length === 0 ? (
          branche ? (
            <div className="panneau vide"><LogoVavi taille={48} /><h2>{m.pretTitre}</h2><p>{m.pretTexte}</p>
              <p><a className="bouton" href={lienDuPremierMessage(t.commencer.premierTexte)} target="_blank" rel="noreferrer"><Icone nom="eclair" />{m.pretBouton}</a></p>
              <p className="attenue">{m.pretAstuce}</p></div>
          ) : (
            // Le premier pas (08/12) : sans branchement, les étapes elles-mêmes, pas une phrase qui renvoie ailleurs.
            <section className="panneau" aria-labelledby="premier-pas" style={{ maxWidth: 820 }}>
              <h2 id="premier-pas">{m.pasTitre}</h2>
              <p>{m.pasTexte}</p>
              <LesEtapes langue={c.langue} />
            </section>
          )
        ) : (
          <>
            {/* Les compteurs, la barre d'outils, les cartes au centre et les graphiques à droite (Antoine, 03/12 : l'esprit
                d'une console d'affaires, son exemple d'une base d'entreprises). Remplace les quatre indicateurs, l'aire et l'anneau. */}
            <section className="compteurs" aria-label={m.vosProjets}>
              <div className="compteur"><b>{m.projets}</b><div><span>{m.avecApercu(projets.length - compter('vide'))}</span><strong>{projets.length}</strong></div></div>
              <div className="compteur"><b>{m.enLigne}</b><div><span>{m.aPublierN(compter('a_publier'))}</span><strong>{enLigne.length}</strong></div></div>
              <div className="compteur"><b>{m.visites}</b><div><span>{evolution === null ? m.pasDeBase : <><span className={`evolution ${evolution >= 0 ? 'hausse' : 'baisse'}`}>{evolution >= 0 ? '▲' : '▼'} {Math.abs(evolution)} %</span> {m.evolution}</>}</span><strong>{enLigne.length && toutLu ? total : '—'}</strong></div></div>
              <div className="compteur"><b>{m.claude}</b><div><span>{m.claudeSous(actifs)}</span><strong>{actifs}</strong></div></div>
            </section>

            <div className="corps-a-droite">
              <div>
                <div className="barre-outils" id="vos-projets">
                  <a className="bouton" href="https://claude.ai/new" target="_blank" rel="noreferrer"><Icone nom="plus" />{m.nouveau}</a>
                  <nav className="onglets" aria-label={m.vosProjets}>
                    {FILTRES.map((f) => (
                      <Link key={f} href={f === 'tous' ? '/projets#vos-projets' : `/projets?voir=${f}#vos-projets`} scroll={false}
                        className={`onglet ${f === filtre ? 'actif' : ''}`} aria-current={f === filtre ? 'page' : undefined}>
                        {m.filtres[f]}<span className="onglet-nombre mono">{nombres[f]}</span>
                      </Link>
                    ))}
                  </nav>
                </div>
                {montres.length === 0 && <p className="panneau attenue">{m.aucunFiltre[filtre]}</p>}
                <ul className="cartes">
                  {montres.map((p) => {
                    const e = lEtat(p);
                    const semaine = parProjet.get(p.id)?.slice(-7);
                    const travaille = claudeYTravaille(p, maintenant);
                    return (
                      <li key={p.id} className="carte-p" style={{ ['--teinte' as string]: laTeinte(p.id) }}>
                        <Link href={`/projets/${p.id}`} className="carte-p-nom">{p.nom}</Link>
                        <div className="carte-p-ident">
                          <span className="carte-p-logo" aria-hidden="true">{[...p.nom.trim()][0]?.toUpperCase() ?? '·'}</span>
                          <div>
                            <p className="ligne-mesure"><span className={`diode ${e}`} aria-hidden="true" />{m.etats[e]}</p>
                            <div className="carte-p-liens">
                              {p.enLigneEmpreinte && <a href={adressePubliqueAvec(carte, p.id)} target="_blank" rel="noreferrer" title={m.voirLeSite} aria-label={`${m.voirLeSite} : ${p.nom}`}><Icone nom="globe" taille={18} /></a>}
                              {p.apercuEmpreinte && <a href={`/projets/${p.id}/entrer`} target="_blank" rel="noreferrer" title={m.voirLApercu} aria-label={`${m.voirLApercu} : ${p.nom}`}><Icone nom="oeil" taille={18} /></a>}
                              <a href={lienPourOuvrirDansClaude(p, c.langue)} target="_blank" rel="noreferrer" title={m.dansClaude} aria-label={`${m.dansClaude} : ${p.nom}`}><Icone nom="eclair" taille={18} /></a>
                            </div>
                          </div>
                        </div>
                        <div className="pastilles">
                          <span className="pastille-chiffre">{m.version} : v{p.version}</span>
                          <span className="pastille-chiffre">{m.semaine} : {semaine ? semaine.reduce((n, x) => n + x.visites, 0) : '—'}</span>
                          <span className="pastille-chiffre gris">{m.modifie} {ilYA(p.modifieLe, maintenant, c.langue)}</span>
                        </div>
                        {travaille && p.chantier && <p className="tuile-claude"><span className="pouls" aria-hidden="true" /><strong>{m.claudeTravaille}</strong> · {p.chantier.intention}</p>}
                        <div className="carte-p-actions">
                          <Link className="bouton petit" href={`/projets/${p.id}`}>{m.ouvrir}<Icone nom="fleche" taille={16} /></Link>
                          {/* PUBLIER D'ICI (Antoine, 02/12) : le même geste que la vue d'ensemble, qui s'ouvre ensuite sur le choix de l'adresse. */}
                          {(e === 'apercu' || e === 'a_publier') && <form action={publier.bind(null, p.id)}>
                            <button type="submit" className="petit"><Icone nom="envoi" taille={14} />{m.publier}</button></form>}
                          {/* Supprimer d'ici (Antoine, 29/11) : la même corbeille de 30 jours que la page du projet, confirmée d'un second clic. */}
                          <details className="tuile-supprimer">
                            <summary className="bouton discret petit" title={m.supprimer} aria-label={`${m.supprimer} : ${p.nom}`}><Icone nom="corbeille" taille={16} /></summary>
                            <form action={deplacerLeProjet.bind(null, p.id, 'corbeille')}>
                              <p>{m.supprimerQuoi(p.nom)}</p>
                              <button type="submit" className="danger">{m.mettreALaCorbeille}</button>
                            </form>
                          </details>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <div className="panneau" style={{ marginTop: '1rem' }}>
                  <div className="panneau-tete"><h2>{m.activite}</h2></div>
                  <ol className="fil-d-activite">
                    {lActivite(projets, 6).map((x) => (
                      <li key={`${x.projet.id}-${x.nature}`} className={x.nature}>
                        <span className="fil-icone"><Icone nom={ICONE_D_EVENEMENT[x.nature]} taille={15} /></span>
                        <span>{m.evenements[x.nature]} <Link href={`/projets/${x.projet.id}`}>{x.projet.nom}</Link>{x.nature === 'version' && <span className="mono attenue"> · v{x.projet.version}</span>}
                          {x.nature === 'claude' && x.projet.chantier && <span className="attenue fil-detail">{x.projet.chantier.intention}</span>}</span>
                        <time className="mono attenue" dateTime={x.quand}>{ilYA(x.quand, maintenant, c.langue)}</time>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>

              <aside className="a-droite" aria-label={m.trafic}>
                <div className="panneau">
                  <div className="panneau-tete"><div><h2>{m.trafic}</h2><p className="attenue">{m.trafic4}</p></div></div>
                  {enLigne.length === 0 ? <p className="attenue">{m.aucunTrafic}</p> : !toutLu ? <p role="alert">{m.traficIllisible}</p>
                    : <BarresVerticales barres={[0, 1, 2, 3].map((k) => { const s7 = serie.slice(serie.length - 28 + k * 7, serie.length - 21 + k * 7); return { nom: nomDuJour(s7[0]!.jour, c.langue), valeur: s7.reduce((n, x) => n + x.visites, 0) }; })} />}
                </div>
                {enLigne.length > 0 && toutLu && (
                  <div className="panneau">
                    <div className="panneau-tete"><h2>{m.parSite}</h2></div>
                    <BarresHorizontales parts={enLigne.map((p) => ({ nom: p.nom, valeur: (parProjet.get(p.id) ?? []).reduce((n, x) => n + x.visites, 0) }))} />
                  </div>
                )}
                <div className="panneau">
                  <div className="panneau-tete"><h2>{m.parc}</h2></div>
                  <BarresHorizontales parts={parts} />
                </div>
                <form action={retirerClaude} className="panneau bloc-claude">
                  <div className="panneau-tete"><h2>{m.claudeTitre}</h2></div>
                  <p className="attenue">{m.claudeConnecte}</p>
                  <button type="submit" className="discret danger">{t.retirerClaude}</button>
                </form>
              </aside>
            </div>
          </>
        )}
        {l.lu && branchements.lu && <LesBranchements langue={c.langue} branchements={branchements.valeur.filter((b) => !b.invite)} projets={projets.map((p) => ({ id: p.id, nom: p.nom }))} {...(branchement ? { etat: branchement } : {})} />}
        {corbeille.lu && corbeille.valeur.length > 0 && (
          <section className="panneau" style={{ marginTop: '1rem' }} aria-labelledby="corbeille">
            <div className="panneau-tete"><div><h2 id="corbeille">{fr ? 'Corbeille' : 'Bin'}</h2>
              <p className="attenue">{fr ? 'Ces projets ne sont plus en ligne ni visibles par Claude. Chacun est effacé pour de bon après 30 jours.' : 'These projects are no longer online nor visible to Claude. Each is erased for good after 30 days.'}</p></div></div>
            <ul className="liste">{corbeille.valeur.map((p) => {
              const j = lesJoursRestants(p.supprimeLe, maintenant);
              return <li key={p.id}><span>{p.nom} <span className="attenue">· {fr ? (j ? `effacé dans ${j} jour${j > 1 ? 's' : ''}` : 'effacé cette nuit') : (j ? `erased in ${j} day${j > 1 ? 's' : ''}` : 'erased tonight')}</span></span>
                <form action={deplacerLeProjet.bind(null, p.id, 'restaurer')}><button type="submit" className="discret">{fr ? 'Restaurer' : 'Restore'}</button></form></li>;
            })}</ul>
          </section>
        )}
      </main>
    </div>
  );
}
