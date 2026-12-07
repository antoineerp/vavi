'use client';
/**
 * Ce que la console montre quand un geste échoue dans le navigateur, au lieu de l'écran blanc de Next. Le cas le plus
 * courant : vavi a été mis à jour pendant que la page était ouverte, et le bouton cliqué n'existe plus sur le serveur
 * (Antoine, 07/12 : « la page s'est rafraîchie mais la photo n'a pas changé et je ne vois aucun message »). La page se
 * recharge en un clic ; rien n'a été enregistré.
 */
import { useEffect } from 'react';
import { unstable_isUnrecognizedActionError as estUnGesteInconnu } from 'next/navigation';
import { signalerAuServeur } from './_partage/le-temoin-des-erreurs';

export default function Erreur({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); signalerAuServeur('ecran', error); }, [error]);
  const fr = typeof document === 'undefined' || document.documentElement.lang !== 'en';
  const misAJour = estUnGesteInconnu(error);
  return (
    <main className="console">
      <div className="carte" role="alert">
        <h1 style={{ fontSize: '1.25rem' }}>{fr ? 'Rien n’a été enregistré' : 'Nothing was saved'}</h1>
        <p>{misAJour
          ? (fr ? 'vavi a été mis à jour pendant que cette page était ouverte. Rechargez-la, puis refaites votre geste.' : 'vavi was updated while this page was open. Reload it, then do it again.')
          : (fr ? 'Le geste n’a pas abouti. Rechargez la page, puis réessayez.' : 'This did not go through. Reload the page, then try again.')}</p>
        <div className="ligne">
          <button type="button" onClick={() => window.location.reload()}>{fr ? 'Recharger la page' : 'Reload the page'}</button>
          {!misAJour && <button type="button" className="discret" onClick={reset}>{fr ? 'Réessayer' : 'Try again'}</button>}
        </div>
      </div>
    </main>
  );
}
