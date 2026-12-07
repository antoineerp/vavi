import type { ReactNode } from 'react';
import { connection } from 'next/server';
import { leScriptDeLaConfiguration } from '@/lib/supabase/configuration';
import { laLangue } from './_partage/la-langue';
import { TemoinDesErreurs } from './_partage/le-temoin-des-erreurs';
import './console.css';

const DESCRIPTIONS = {
  fr: 'Vos apps et vos sites, construits avec Claude, hébergés et publiés par Vavi.',
  en: 'Your apps and websites, built with Claude, hosted and published by Vavi.',
} as const;

/** L'icône de l'onglet : la prise du logo (`public/icone`), à un chemin à elle, jamais `/favicon.ico`, que l'hôte d'une
 * app ne réécrit pas vers son site (`middleware.ts`) : un site publié garde sa propre icône (04/12). */
const ICONES = {
  icon: [{ url: '/icone/favicon.svg', type: 'image/svg+xml' }, { url: '/icone/favicon-32.png', type: 'image/png', sizes: '32x32' }],
  apple: [{ url: '/icone/apple-touch-icon.png', sizes: '180x180' }],
};

/** La console se dit dans la langue du navigateur : sa description et l'attribut `lang`, lu par les lecteurs d'écran. */
export async function generateMetadata() {
  return { title: 'Vavi', description: DESCRIPTIONS[await laLangue()], icons: ICONES };
}

export default async function Racine({ children }: { children: ReactNode }) {
  // Lu à chaque requête (jamais au build) : la configuration publique vient des secrets de l'hébergeur.
  await connection();
  const script = leScriptDeLaConfiguration(process.env);
  return (
    <html lang={await laLangue()}>
      <head>
        {/* La police de la console, la même que la page d'accueil (03/12). */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap" />
        {script && <script dangerouslySetInnerHTML={{ __html: script }} />}
      </head>
      <body><TemoinDesErreurs />{children}</body>
    </html>
  );
}
