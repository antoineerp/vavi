'use client';
/**
 * /oauth/autoriser (la partie dans le navigateur) — LA PAGE « AUTORISER CLAUDE » : la personne se connecte à vavi (Google, ou code par courriel), puis autorise
 * Claude à construire sur ses projets. La décision est prise par le serveur (`/api/oauth/autoriser`) ; la page ne fait
 * que porter la demande de Claude.ai et la session de la personne.
 */
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Connexion, type Session } from '@/app/_partage/connexion';
import { TEXTES as CONSOLE } from '@/app/_partage/textes';

const TEXTES = {
  fr: { titre: 'Autoriser Claude', intro: 'Claude pourra créer et modifier vos projets vavi. Il ne pourra pas mettre un site en ligne : vous seul le faites, avec le bouton Publier.',
    autoriser: 'Autoriser Claude', connecte: 'Connecté en tant que', attente: 'Un instant…',
    demande: (nom: string) => `Demandé par « ${nom} ».`, retour: 'Après votre accord, vous revenez sur :', inconnu: 'Cette demande ne vient pas d’un assistant inscrit : n’autorisez pas.',
    retirer: 'Vous pourrez retirer cet accès à tout moment depuis « Mes projets ».',
    portee: 'Ce que Claude pourra ouvrir', tous: 'Tous mes projets, et ceux qu’on m’a ouverts', nouveau: 'Un nouveau projet seulement (celui que Claude va créer ; aucun projet existant)', partage: 'partagé avec vous', un: 'Un seul projet :',
    porteeAide: 'Avec un seul projet, Claude ne voit, ne lit et ne modifie aucun autre de vos projets : le serveur de vavi le refuse.',
    lie: (nom: string | null) => nom ? `Ce connecteur n’ouvre que le projet « ${nom} ». Claude ne pourra voir aucun autre de vos projets.` : 'Ce connecteur n’ouvre qu’un seul projet : celui que Claude va créer. Claude ne pourra voir aucun autre de vos projets.',
    pret: 'C’est fait : Claude est relié à vavi.', ensuite: 'Dernière étape, dans Claude : ouvrez une nouvelle conversation et envoyez ce premier message, complété de votre projet en une phrase.',
    copierEtRevenir: 'Copier ce message et revenir à Claude', revenir: 'Revenir à Claude sans copier', copie: 'Message copié : collez-le dans une nouvelle conversation.',
    exemple: 'Par exemple : « … un site pour mon restaurant, avec la réservation en ligne ».', seul: (s: number) => `Retour automatique vers Claude dans ${s} s.` },
  en: { titre: 'Authorize Claude', intro: 'Claude will be able to create and change your vavi projects. It cannot put a site online: only you do, with the Publish button.',
    autoriser: 'Authorize Claude', connecte: 'Signed in as', attente: 'One moment…',
    demande: (nom: string) => `Requested by “${nom}”.`, retour: 'After you agree, you go back to:', inconnu: 'This request does not come from a registered assistant: do not authorize it.',
    retirer: 'You can remove this access at any time from “My projects”.',
    portee: 'What Claude will be able to open', tous: 'All my projects, and those shared with me', nouveau: 'One new project only (the one Claude will create; no existing project)', partage: 'shared with you', un: 'One project only:',
    porteeAide: 'With one project, Claude cannot see, read or change any of your other projects: vavi’s server refuses it.',
    lie: (nom: string | null) => nom ? `This connector opens the project “${nom}” only. Claude will not see any of your other projects.` : 'This connector opens one project only: the one Claude will create. Claude will not see any of your other projects.',
    pret: 'Done: Claude is connected to vavi.', ensuite: 'Last step, in Claude: open a new conversation and send this first message, with your project added in one sentence.',
    copierEtRevenir: 'Copy this message and go back to Claude', revenir: 'Go back to Claude without copying', copie: 'Message copied: paste it into a new conversation.',
    exemple: 'For example: “… a site for my restaurant, with online booking”.', seul: (s: number) => `Going back to Claude automatically in ${s} s.` },
} as const;

/** Ce que le serveur a lu de la demande : l'assistant inscrit et l'hôte où la personne revient (jamais deviné ici). */
export interface DemandeLue { readonly nom: string; readonly hote: string; readonly lie: { readonly nom: string | null } | null }

/** Le choix de ce que Claude ouvrira (06/12) ; la décision est prise par le serveur, qui crée le branchement. */
function LaPortee({ session, langue, choix, choisir }: { session: Session; langue: 'fr' | 'en'; choix: string; choisir: (x: string) => void }) {
  const t = TEXTES[langue];
  const [projets, setProjets] = useState<readonly { id: string; nom: string; partage?: boolean }[]>([]);
  const [un, setUn] = useState('');
  useEffect(() => {
    void fetch('/api/oauth/projets', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jeton: session.jeton }) })
      .then((r) => r.json()).then((d: { projets?: { id: string; nom: string; partage?: boolean }[] }) => { setProjets(d.projets ?? []); setUn(d.projets?.[0]?.id ?? ''); }).catch(() => undefined);
  }, [session.jeton]);
  return (
    <fieldset className="carte">
      <legend><strong>{t.portee}</strong></legend>
      <label><input type="radio" name="portee" checked={choix === 'tous'} onChange={() => choisir('tous')} /> {t.tous}</label>
      <label><input type="radio" name="portee" checked={choix === 'nouveau'} onChange={() => choisir('nouveau')} /> {t.nouveau}</label>
      {projets.length > 0 && <label><input type="radio" name="portee" checked={choix !== 'tous' && choix !== 'nouveau'} onChange={() => choisir(un)} /> {t.un}{' '}
        <select value={un} onChange={(e) => { setUn(e.target.value); choisir(e.target.value); }}>{projets.map((p) => <option key={p.id} value={p.id}>{p.partage ? `${p.nom} (${t.partage})` : p.nom}</option>)}</select></label>}
      <p className="attenue">{t.porteeAide}</p>
    </fieldset>
  );
}

/** Le premier pas après l'accord (29/12, `lib/administration/le-premier-pas.ts`) : au compte qui n'a encore aucun projet,
 * le premier message de « Commencer », copié en revenant vers Claude. Le retour se fait seul au bout de 30 s : le guide
 * ne doit jamais faire perdre l'accord (la fenêtre que Claude.ai a ouverte attend ce retour). */
const ATTENTE_DU_GUIDE_S = 30;
function LePremierPas({ langue, redirection }: { langue: 'fr' | 'en'; redirection: string }) {
  const t = TEXTES[langue];
  const premier = CONSOLE[langue].commencer.premierTexte;
  const [reste, setReste] = useState(ATTENTE_DU_GUIDE_S);
  const [copie, setCopie] = useState(false);
  useEffect(() => {
    if (reste <= 0) { window.location.assign(redirection); return; }
    const m = setTimeout(() => setReste((x) => x - 1), 1000);
    return () => clearTimeout(m);
  }, [reste, redirection]);
  const copierEtRevenir = async () => {
    try { await navigator.clipboard.writeText(premier); setCopie(true); } catch { /* presse-papiers refusé : on revient quand même */ }
    window.location.assign(redirection);
  };
  return (
    <div className="carte" role="status">
      <p><strong>{t.pret}</strong></p>
      <p>{t.ensuite}</p>
      <p><code>{premier}…</code></p>
      <p className="attenue">{t.exemple}</p>
      <p><button type="button" onClick={() => void copierEtRevenir()}>{t.copierEtRevenir}</button></p>
      {copie && <p>{t.copie}</p>}
      <p><a href={redirection}>{t.revenir}</a></p>
      <p className="attenue">{t.seul(reste)}</p>
    </div>
  );
}

function Autoriser({ demande }: { demande: DemandeLue | null }) {
  const q = useSearchParams();
  const langue = typeof navigator !== 'undefined' && navigator.language.startsWith('fr') ? 'fr' : 'en';
  const t = TEXTES[langue];
  const [message, setMessage] = useState<string | null>(null);
  const [choix, setChoix] = useState('tous');
  const [guide, setGuide] = useState<string | null>(null);

  const autoriser = async (session: Session) => {
    setMessage(t.attente);
    const r = await fetch('/api/oauth/autoriser', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        client_id: q.get('client_id'), redirect_uri: q.get('redirect_uri'), state: q.get('state'), code_challenge: q.get('code_challenge'),
        code_challenge_method: q.get('code_challenge_method'), resource: q.get('resource') ?? undefined, jeton: session.jeton, langue: navigator.language,
        ...(demande?.lie ? {} : { portee: choix }),
      }),
    });
    const d = (await r.json().catch(() => ({}))) as { redirection?: string; error?: string; premierPas?: boolean };
    if (d.redirection && d.premierPas) { setMessage(null); setGuide(d.redirection); }
    else if (d.redirection) window.location.assign(d.redirection);
    else setMessage(d.error ?? `HTTP ${r.status}`);
  };

  return (
    <main className="console etroite">
      <h1>{t.titre}</h1>
      <p>{t.intro}</p>
      {demande ? <p>{t.demande(demande.nom)} {t.retour} <strong>{demande.hote}</strong></p> : <p role="alert"><strong>{t.inconnu}</strong></p>}
      {demande?.lie && <p><strong>{t.lie(demande.lie.nom)}</strong></p>}
      <p className="attenue">{t.retirer}</p>
      {guide ? <LePremierPas langue={langue} redirection={guide} /> : demande && <Connexion langue={langue} connecte={(s) => (
        <div className="carte">
          <p>{t.connecte} <strong>{s.courriel}</strong></p>
          {!demande.lie && <LaPortee session={s} langue={langue} choix={choix} choisir={setChoix} />}
          <button type="button" onClick={() => void autoriser(s)}>{t.autoriser}</button>
        </div>
      )} />}
      {message && <p role="status">{message}</p>}
    </main>
  );
}

export default function LaPageDAutorisation({ demande }: { demande: DemandeLue | null }) {
  return <Suspense><Autoriser demande={demande} /></Suspense>;
}
