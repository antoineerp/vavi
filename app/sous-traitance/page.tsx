/** /sous-traitance — l'accord de sous-traitance des données (RGPD art. 28) de vavi, dans la langue du navigateur. */
import type { Metadata } from 'next';
import { laLangue } from '@/app/_partage/la-langue';
import { SOUS_TRAITANCE } from './le-texte';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Sous-traitance des données · vavi', description: 'L’accord de sous-traitance RGPD (article 28) entre le propriétaire d’une app et vavi.' };

export default async function Page() {
  const p = SOUS_TRAITANCE[await laLangue()];
  return (
    <main className="console" style={{ maxWidth: 720 }}>
      <h1>{p.titre}</h1>
      <p className="attenue">{p.version}</p>
      {p.sections.map((s) => (
        <section key={s.titre}>
          <h2>{s.titre}</h2>
          {s.paragraphes?.map((t) => <p key={t}>{t}</p>)}
          {s.liste && <ul>{s.liste.map((t) => <li key={t}>{t}</li>)}</ul>}
        </section>
      ))}
    </main>
  );
}
