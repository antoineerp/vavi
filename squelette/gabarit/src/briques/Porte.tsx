/**
 * La porte de l'app : entrer, créer un compte, recevoir un lien quand le mot de passe est oublié, et, entré par ce lien,
 * choisir le nouveau mot de passe (`ChoisirLeMotDePasse`) avant d'aller plus loin.
 * Servie par le cadre à `/connexion`. Une personne déjà entrée est conduite à sa première page. « Créer un compte » ne
 * s'offre que si l'on en obtient un ici : un visiteur qui s'inscrit ou achète, un invité (30/11 : seuls le
 * propriétaire et son équipe ont un compte sur la plupart des sites ; l'administration est à `/manage`).
 */
import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useSession } from '../lib/session';
import { arriveePour } from '../lib/navigation';
import { libellesPour } from '../lib/libelles';
import { langueCourante } from '../lib/langue';
import { APP } from '../lib/app';
import { lesVisiteursOntUnCompte } from '../lib/le-menu';
import { enApercu } from '../lib/env';
import { projetServi } from '../lib/plateforme';
import { entreeDuProprietaire } from '../lib/l-entree-du-proprietaire';
import { Patience, RolesIllisibles } from './etats';
import { Button } from '../ui/button';
import { Input } from '../ui/input';

type Mode = 'entrer' | 'inscrire' | 'oublie';

/** Un retour demandé par l'adresse (`?retour=/x`), seulement s'il reste dans l'app. */
function retourDemande(): string | null {
  if (typeof window === 'undefined') return null;
  const r = new URLSearchParams(window.location.search).get('retour');
  return r && /^\/(?!\/)\S*$/.test(r) ? r : null;
}

export function Porte() {
  const s = useSession();
  const L = libellesPour(langueCourante());
  const [mode, setMode] = useState<Mode>('entrer');
  const [courriel, setCourriel] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [message, setMessage] = useState<{ erreur: boolean; texte: string } | null>(null);
  const [envoi, setEnvoi] = useState(false);

  if (s.enChargement || (s.compte && !s.rolesLus)) return <Patience />;
  if (s.compte) {
    if (s.motDePasseAChoisir) return <ChoisirLeMotDePasse />;
    if (s.rolesIllisibles) return <RolesIllisibles relire={() => void s.relireLesRoles()} />;
    return <Navigate to={retourDemande() ?? arriveePour(s.roles)} replace />;
  }

  async function envoyer(ev: FormEvent) {
    ev.preventDefault();
    setEnvoi(true);
    setMessage(null);
    if (mode === 'oublie') {
      const r = await s.reinitialiserLeMotDePasse(courriel);
      setMessage(r.erreur ? { erreur: true, texte: r.erreur } : { erreur: false, texte: L.lienEnvoye });
    } else if (mode === 'entrer') {
      const r = await s.seConnecter(courriel, motDePasse);
      if (r.erreur) setMessage({ erreur: true, texte: r.erreur });
    } else {
      const r = await s.sInscrire(courriel, motDePasse);
      if (r.erreur) setMessage({ erreur: true, texte: r.erreur });
      else if (r.aConfirmer) { setMessage({ erreur: false, texte: L.aConfirmer }); setMode('entrer'); }
    }
    setEnvoi(false);
  }

  const changer = (m: Mode) => { setMessage(null); setMode(m); };
  const action = mode === 'entrer' ? L.seConnecter : mode === 'oublie' ? L.envoyerLeLien : L.creerUnCompte;

  const visiteurs = lesVisiteursOntUnCompte(APP.roles, APP.fonctions.panier);
  // Sans comptes de visiteurs, seule une personne invitée crée le sien ici (son rôle l'attend sur ce courriel) : la porte
  // le lui dit, au lieu d'offrir l'inscription à tous (30/11 : une app privée proposait « Créer un compte »).
  const inscription = visiteurs || APP.roles.some((r) => r.obtenu === 'invitation' || r.obtenu === 'habilitation');
  const proprietaire = entreeDuProprietaire({ apercu: enApercu(), console: typeof window === 'undefined' ? undefined : window.__VAVI_CONSOLE__, projet: projetServi() });

  return (
    <div data-cadre="porte" className="mx-auto grid w-full max-w-md gap-8 px-6 py-16">
      <h1 className="text-3xl font-semibold">{`${L.entrerDans} ${APP.nom}`}</h1>
      {proprietaire ? (
        <p data-cadre="entree-du-proprietaire" className="rounded-xl border border-border bg-card p-4 text-sm">
          {L.votreApp}{' '}
          <a href={proprietaire} target="_top" className="font-semibold underline underline-offset-4">{L.entrerDepuisVavi}</a>
        </p>
      ) : null}
      <form onSubmit={envoyer} className="space-y-4 rounded-xl border border-border bg-card p-6" aria-label={action}>
        <div>
          <label htmlFor="porte-courriel" className="block text-sm">{L.courriel}</label>
          <Input id="porte-courriel" type="email" autoComplete="email" required value={courriel}
            onChange={(e) => setCourriel(e.target.value)} className="mt-1" />
        </div>
        {mode === 'oublie' ? null : (
          <div>
            <div className="flex items-baseline justify-between gap-4">
              <label htmlFor="porte-mot-de-passe" className="block text-sm">{L.motDePasse}</label>
              {mode === 'entrer' ? (
                <button type="button" className="text-sm underline underline-offset-4" onClick={() => changer('oublie')}>{L.motDePasseOublie}</button>
              ) : null}
            </div>
            <Input id="porte-mot-de-passe" type="password" required minLength={mode === 'inscrire' ? 8 : undefined}
              autoComplete={mode === 'entrer' ? 'current-password' : 'new-password'} value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)} className="mt-1" />
          </div>
        )}
        {message ? <p role={message.erreur ? 'alert' : 'status'} className="text-sm">{message.texte}</p> : null}
        <Button type="submit" disabled={envoi} className="w-full">{envoi ? L.unInstant : action}</Button>
        {inscription || mode !== 'entrer' ? (
          <p className="text-sm">
            {mode === 'entrer' ? (visiteurs ? L.pasEncoreDeCompte : L.invite) : L.dejaUnCompte}{' '}
            <button type="button" className="underline" onClick={() => changer(mode === 'entrer' ? 'inscrire' : 'entrer')}>
              {mode === 'entrer' ? L.creerUnCompte : L.seConnecter}
            </button>
          </p>
        ) : null}
      </form>
    </div>
  );
}

/**
 * Entré par le lien « mot de passe oublié » : la session est ouverte, la personne choisit son mot de passe (saisi deux
 * fois), puis va à sa première page. « Plus tard » y va sans rien changer.
 */
function ChoisirLeMotDePasse() {
  const s = useSession();
  const L = libellesPour(langueCourante());
  const naviguer = useNavigate();
  const [motDePasse, setMotDePasse] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const continuer = () => { s.motDePasseChoisi(); naviguer(retourDemande() ?? arriveePour(s.roles), { replace: true }); };

  async function enregistrer(ev: FormEvent) {
    ev.preventDefault();
    if (motDePasse !== confirmation) { setErreur(L.motsDePasseDifferents); return; }
    setEnvoi(true);
    setErreur(null);
    const r = await s.changerLeMotDePasse(motDePasse);
    setEnvoi(false);
    if (r.erreur) { setErreur(r.erreur); return; }
    toast.success(L.motDePasseChange);
    continuer();
  }

  return (
    <div data-cadre="porte" data-etape="choisir-le-mot-de-passe" className="mx-auto grid w-full max-w-md gap-8 px-6 py-16">
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold">{L.choisirVotreMotDePasse}</h1>
        <p className="text-muted-foreground">{L.choisirVotreMotDePasseDetail}</p>
      </div>
      <form onSubmit={enregistrer} className="space-y-4 rounded-xl border border-border bg-card p-6" aria-label={L.choisirVotreMotDePasse}>
        <p className="text-sm">{s.compte?.email}</p>
        <div>
          <label htmlFor="porte-nouveau-mot-de-passe" className="block text-sm">{L.nouveauMotDePasse}</label>
          <Input id="porte-nouveau-mot-de-passe" type="password" required minLength={8} autoComplete="new-password" autoFocus
            value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} className="mt-1" />
        </div>
        <div>
          <label htmlFor="porte-confirmation" className="block text-sm">{L.confirmerLeMotDePasse}</label>
          <Input id="porte-confirmation" type="password" required minLength={8} autoComplete="new-password"
            value={confirmation} onChange={(e) => setConfirmation(e.target.value)} className="mt-1" />
        </div>
        {erreur ? <p role="alert" className="text-sm">{erreur}</p> : null}
        <Button type="submit" disabled={envoi} className="w-full">{envoi ? L.unInstant : L.enregistrerLeMotDePasse}</Button>
        <button type="button" className="w-full text-sm underline underline-offset-4" onClick={continuer}>{L.plusTard}</button>
      </form>
    </div>
  );
}
