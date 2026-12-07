'use client';
/**
 * LE TÉMOIN DES ERREURS DU NAVIGATEUR : toute erreur non rattrapée d'un écran de la console (exception, promesse rejetée,
 * geste du serveur qui échoue) part au journal du serveur (`/api/journal-du-navigateur`), pour qu'un échec vu par la
 * personne ne reste jamais sans trace (Antoine, 07/12). Rien n'est montré ; aucune donnée saisie n'est envoyée.
 */
import { useEffect } from 'react';

export function signalerAuServeur(quoi: string, erreur: unknown) {
  try {
    const e = erreur instanceof Error ? erreur : new Error(String(erreur));
    const corps = JSON.stringify({ ou: location.pathname, quoi, message: `${e.name}: ${e.message}${(e as { digest?: string }).digest ? ` (digest ${(e as { digest?: string }).digest})` : ''}`, pile: e.stack ?? '' });
    if (!navigator.sendBeacon?.('/api/journal-du-navigateur', new Blob([corps], { type: 'application/json' }))) {
      void fetch('/api/journal-du-navigateur', { method: 'POST', body: corps, keepalive: true }).catch(() => {});
    }
  } catch { /* le témoin ne casse jamais la page */ }
}

export function TemoinDesErreurs() {
  useEffect(() => {
    const surErreur = (ev: ErrorEvent) => signalerAuServeur('erreur', ev.error ?? ev.message);
    const surRejet = (ev: PromiseRejectionEvent) => signalerAuServeur('promesse', ev.reason);
    window.addEventListener('error', surErreur);
    window.addEventListener('unhandledrejection', surRejet);
    return () => { window.removeEventListener('error', surErreur); window.removeEventListener('unhandledrejection', surRejet); };
  }, []);
  return null;
}
