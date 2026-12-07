'use client';
/**
 * Ce que la console montre quand l'erreur échappe à tout écran (un geste du serveur qui échoue remonte jusqu'au routeur,
 * au-dessus de `app/error.tsx`), au lieu de « Application error: a client-side exception has occurred » (Antoine, 07/12).
 * L'erreur part au journal du serveur ; la page se recharge en un clic ; rien n'a été enregistré.
 */
import { useEffect } from 'react';
import { unstable_isUnrecognizedActionError as estUnGesteInconnu } from 'next/navigation';
import { signalerAuServeur } from './_partage/le-temoin-des-erreurs';

export default function ErreurGlobale({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => { console.error(error); signalerAuServeur('racine', error); }, [error]);
  const fr = typeof navigator === 'undefined' || !navigator.language?.toLowerCase().startsWith('en');
  const misAJour = estUnGesteInconnu(error);
  return (
    <html lang={fr ? 'fr' : 'en'}>
      <body style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 560, margin: '15vh auto', padding: '0 1.5rem', color: '#1a1a1a' }}>
        <h1 style={{ fontSize: '1.3rem' }}>{fr ? 'Rien n’a été enregistré' : 'Nothing was saved'}</h1>
        <p>{misAJour
          ? (fr ? 'vavi a été mis à jour pendant que cette page était ouverte. Rechargez-la, puis refaites votre geste.' : 'vavi was updated while this page was open. Reload it, then do it again.')
          : (fr ? 'Le geste n’a pas abouti, et l’erreur a été transmise à vavi. Rechargez la page, puis réessayez.' : 'This did not go through, and the error was sent to vavi. Reload the page, then try again.')}</p>
        <button type="button" onClick={() => window.location.reload()} style={{ padding: '0.6rem 1.1rem', borderRadius: 8, border: '1px solid #ccc', background: '#fff', cursor: 'pointer' }}>{fr ? 'Recharger la page' : 'Reload the page'}</button>
      </body>
    </html>
  );
}
