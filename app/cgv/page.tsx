/** /cgv — les conditions générales d'utilisation et de vente de vavi, dans la langue du navigateur. */
import type { Metadata } from 'next';
import { laLangue } from '@/app/_partage/la-langue';
import { CONDITIONS } from './le-texte';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Conditions générales · vavi', description: 'Les conditions d’utilisation et de vente de vavi : offres, résiliation, export, responsabilité, recours.' };

export default async function Page() {
  const p = CONDITIONS[await laLangue()];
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
