'use client';
/**
 * RESTER À JOUR (Antoine, 02/12 : « ce n'est pas très intuitif ») : la page d'un projet suit ce que Claude y fait. Tant
 * qu'elle est affichée, elle relit l'état du projet (`lEtatDeLaPage`) toutes les quelques secondes et se redessine dès
 * qu'une version, l'aperçu, le site en ligne ou le travail en cours change : « Publier » s'active sans recharger.
 * Une page cachée (autre onglet) ne relit rien ; elle relit au retour.
 */
import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { lEtatDeLaPage } from './gestes';

const TOUTES_LES_MS = 6000;

export function ResterAJour({ id, etat }: { readonly id: string; readonly etat: string }) {
  const router = useRouter();
  const connu = useRef(etat);
  useEffect(() => { connu.current = etat; }, [etat]);
  useEffect(() => {
    let fini = false;
    const relire = async () => {
      if (fini || document.visibilityState === 'hidden') return;
      const maintenant = await lEtatDeLaPage(id).catch(() => null);
      if (!fini && maintenant && maintenant !== connu.current) { connu.current = maintenant; router.refresh(); }
    };
    const minuteur = window.setInterval(relire, TOUTES_LES_MS);
    document.addEventListener('visibilitychange', relire);
    return () => { fini = true; window.clearInterval(minuteur); document.removeEventListener('visibilitychange', relire); };
  }, [id, router]);
  return null;
}
