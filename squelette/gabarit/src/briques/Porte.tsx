/**
 * La porte de l'app : entrer, créer un compte, recevoir un lien quand le mot de passe est oublié.
 * Servie par le cadre à `/connexion` (les visiteurs qui ont un compte) et à `/manage` (`administration` : le propriétaire,
 * conduit à sa console vavi, et son équipe, qui entre ici ; jamais liée du site public). Une personne déjà entrée est
 * conduite à sa première page.
 */
import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router';
import { useSession } from '../lib/session';
import { arriveePour, PAGES } from '../lib/navigation';
import { onEntreParUnCompte } from '../lib/le-menu';
import { laConsoleDuProjet } from '../lib/plateforme';
import { libellesPour } from '../lib/libelles';
import { langueCourante } from '../lib/langue';
import { APP } from '../lib/app';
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

export function Porte({ administration = false }: { readonly administration?: boolean } = {}) {
  const s = useSession();
  const L = libellesPour(langueCourante());
  const [mode, setMode] = useState<Mode>('entrer');
  const [courriel, setCourriel] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [message, setMessage] = useState<{ erreur: boolean; texte: string } | null>(null);
  const [envoi, setEnvoi] = useState(false);

  if (s.enChargement || (s.compte && !s.rolesLus)) return <Patience />;
  if (s.compte) {
    if (s.rolesIllisibles) return <RolesIllisibles relire={() => void s.relireLesRoles()} />;
    const arrivee = retourDemande() ?? arriveePour(s.roles);
    if (!administration || arrivee !== '/') return <Navigate to={arrivee} replace />;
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

  const laConsole = administration ? laConsoleDuProjet() : null;
  // L'équipe entre ici quand des écrans demandent un compte ; un invité y crée le sien.
  const formulaire = !s.compte && (!administration || onEntreParUnCompte(PAGES, APP.roles));
  const inscription = !administration || APP.roles.some((r) => r.obtenu === 'invitation' || r.obtenu === 'habilitation');

  return (
    <div data-cadre={administration ? 'administration' : 'porte'} className="mx-auto grid w-full max-w-md gap-8 px-6 py-16">
      <h1 className="text-3xl font-semibold">{`${administration ? L.administrer : L.entrerDans} ${APP.nom}`}</h1>
      {laConsole ? (
        <div className="space-y-4 rounded-xl border border-border bg-card p-6">
          <p className="text-sm">{L.consoleDuProprietaire}</p>
          <Button asChild className="w-full"><a href={laConsole} target="_top" rel="noopener">{L.ouvrirLaConsole}</a></Button>
        </div>
      ) : null}
      {formulaire && laConsole ? <p className="text-sm font-medium">{L.lEquipeEntre}</p> : null}
      {!formulaire ? null : <form onSubmit={envoyer} className="space-y-4 rounded-xl border border-border bg-card p-6" aria-label={action}>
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
            {mode === 'entrer' ? L.pasEncoreDeCompte : L.dejaUnCompte}{' '}
            <button type="button" className="underline" onClick={() => changer(mode === 'entrer' ? 'inscrire' : 'entrer')}>
              {mode === 'entrer' ? L.creerUnCompte : L.seConnecter}
            </button>
          </p>
        ) : null}
      </form>}
    </div>
  );
}
