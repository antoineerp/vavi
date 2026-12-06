/**
 * Un formulaire de visiteur (contact, demande, réservation) : la plateforme juge l'envoi (un robot n'écrit rien), l'envoie
 * par e-mail au propriétaire de l'app (l'adresse de son compte, ou celle choisie dans sa console), le garde dans l'écran
 * Messages de sa console et répond. La publication lit
 * chaque `formKey` écrite en toutes lettres à l'appel pour régler sa boîte. Le succès ne vient que de la réponse. La page
 * d'où il part (`page`) relie la demande à la visite, au tableau de bord du propriétaire.
 */
import { useState } from 'react';
import { appelerLaPlateforme, projetServi } from './plateforme';
import { pageCourante } from './mesure';
import type { Resultat } from './resultat';
import { langueCourante } from './langue';
import { libellesPour } from './libelles';

declare global {
  /** Hors de vavi (un export hébergé ailleurs) : l'adresse qui reçoit les formulaires en JSON (`POST`), posée à la main. */
  interface Window { __FORMULAIRE_URL__?: string }
}

/**
 * Hors de vavi, aucun projet n'est servi : le formulaire part à `window.__FORMULAIRE_URL__` (un service de formulaires
 * ou le serveur du nouvel hébergeur, qui reçoit `{ formKey, page, ...champs }` en JSON) ; sans elle, l'envoi est refusé
 * en le disant, au lieu d'un « 404 » venu d'une route de vavi absente. Ce qu'il remplace : un export dont le formulaire
 * de contact répondait « 404 — Réessayez dans un instant » (essai du 06/12).
 */
async function envoyerHorsDeVavi(opts: { formKey: string; donnees: Record<string, unknown> }): Promise<Resultat<true>> {
  const L = libellesPour(langueCourante());
  const url = typeof window === 'undefined' ? undefined : window.__FORMULAIRE_URL__;
  if (!url) return { forme: 'refus', raison: L.envoiSansReponse, geste: L.gesteDeLEnvoi };
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ ...opts.donnees, formKey: opts.formKey, page: pageCourante() }) });
    return r.ok ? { forme: 'donnee', donnee: true } : { forme: 'refus', raison: `${L.envoiSansReponse} (${r.status})`, geste: L.gesteDeLEnvoi };
  } catch {
    return { forme: 'refus', raison: L.envoiSansReponse, geste: L.gesteDeLEnvoi };
  }
}

export async function envoyerLeFormulaire(opts: { formKey: string; donnees: Record<string, unknown> }): Promise<Resultat<true>> {
  const projectId = projetServi();
  if (!projectId && typeof window !== 'undefined' && window.__VAVI_API_URL__ === undefined) return envoyerHorsDeVavi(opts);
  const r = await appelerLaPlateforme<unknown>('forms/submit', { ...(projectId ? { projectId } : {}), formKey: opts.formKey, data: opts.donnees, page: pageCourante() });
  return r.forme === 'donnee' ? { forme: 'donnee', donnee: true } : r;
}

/** L'état d'un envoi, pour un formulaire : `envoyer` rend le résultat, `etat` dit où il en est. */
export function useEnvoiDuFormulaire() {
  const [etat, setEtat] = useState<{ readonly forme: 'pret' | 'envoi' | 'envoye' } | { readonly forme: 'refus'; readonly raison: string; readonly geste: string }>({ forme: 'pret' });
  const envoyer = async (opts: { formKey: string; donnees: Record<string, unknown> }): Promise<Resultat<true>> => {
    setEtat({ forme: 'envoi' });
    const r = await envoyerLeFormulaire(opts);
    setEtat(r.forme === 'donnee' ? { forme: 'envoye' } : r);
    return r;
  };
  return { etat, envoyer };
}
