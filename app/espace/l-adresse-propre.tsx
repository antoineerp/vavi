'use client';
/**
 * Après un geste, Next montre l'adresse interne de la page d'arrivée (`/projets/<id>/…`, `/espace/<id>`) : dans l'espace
 * du client, la barre d'adresse redit celle du site (`/manage/…`), sans recharger. Le middleware sert les deux.
 */
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

const ECRANS: Record<string, string> = { gerer: 'contenu', visites: 'visites', referencement: 'referencement' };

export function LAdressePropre() {
  const chemin = usePathname();
  useEffect(() => {
    const m = /^\/(espace|projets)\/[0-9a-f-]{36}(?:\/([a-z]+))?\/?$/.exec(location.pathname);
    if (!m) return;
    const ici = m[1] === 'espace' ? (m[2] ?? '') : ECRANS[m[2] ?? ''];
    if (ici === undefined) return;
    history.replaceState(history.state, '', `/manage${ici ? `/${ici}` : ''}${location.search}${location.hash}`);
  }, [chemin]);
  return null;
}
