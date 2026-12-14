'use client';
/** Le script `leScriptVersClaude` joué dans une page de la console qui mène à claude.ai (`le-navigateur-integre.ts`, 14/12).
 * Posé au montage, pas en `<script>` rendu : après « Entrer », la console arrive sur « Mes projets » sans recharger, et un
 * script rendu n'y serait jamais joué. Il ne se joue qu'une fois par page ouverte. */
import { useEffect } from 'react';
import { leScriptVersClaude } from './le-navigateur-integre';

export function VersClaude({ langue }: { readonly langue: 'fr' | 'en' }) {
  useEffect(() => {
    const s = document.createElement('script');
    s.text = leScriptVersClaude(langue);
    document.head.appendChild(s);
  }, [langue]);
  return null;
}
