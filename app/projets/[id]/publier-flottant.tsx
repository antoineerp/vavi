'use client';
/**
 * LE BOUTON « PUBLIER » FLOTTANT (Antoine, 14/12 : « un bouton flottant publier […] sur toutes les pages » d'un projet) :
 * dès que l'aperçu a des changements qui ne sont pas en ligne, il reste en bas de l'écran, quel que soit l'écran de la
 * console. L'état vient du serveur (`lEtatDeLaMiseEnLigne`, le même que la vue d'ensemble) et le geste est le même
 * `publier` : rien n'est décidé ici, il montre et il envoie.
 */
import Link from 'next/link';
import { useFormStatus } from 'react-dom';
import { Icone } from '@/app/_partage/les-icones';

type Textes = { readonly aPublier: string; readonly publier: string; readonly enCours: string; readonly offre: string };

function LeBouton({ t }: { readonly t: Textes }) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} aria-busy={pending}><Icone nom="envoi" taille={16} />{pending ? t.enCours : t.publier}</button>;
}

export function PublierFlottant({ publier, offre, t }: { readonly publier: () => Promise<void>; readonly offre: string | null; readonly t: Textes }) {
  return (
    <aside className="publier-flottant" aria-label={t.aPublier}>
      <span className="diode a_publier" aria-hidden="true" />
      <span className="publier-flottant-texte">{t.aPublier}</span>
      {offre ? <Link className="bouton" href={offre}>{t.offre}</Link> : <form action={publier}><LeBouton t={t} /></form>}
    </aside>
  );
}
