/** /commencer — brancher vavi dans Claude.ai : un bouton qui ouvre l'ajout du connecteur déjà rempli, puis le premier
 * message à coller. L'adresse à copier reste l'issue de secours. Publique : on la lit avant d'avoir un compte. */
import Link from 'next/link';
import { TEXTES } from '@/app/_partage/textes';
import { laLangue } from '@/app/_partage/la-langue';
import { LesEtapes } from './les-etapes';
import { BarreDuCompte } from '@/app/_partage/la-barre-du-compte';
import { LogoVavi } from '@/app/_partage/le-logo';
import { compteConnecte } from '@/lib/supabase/serveur';
import { VersClaude } from '@/app/_partage/vers-claude';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const langue = await laLangue();
  const t = TEXTES[langue].commencer;
  // Publique : connecté, la barre du compte ; sinon le logo et le lien pour se connecter ou créer son compte.
  const c = await compteConnecte().catch(() => ({ connecte: false as const }));
  return (
    <div className={c.connecte ? 'coquille' : 'accueil-console'}>
    {!c.connecte && <VersClaude langue={langue} />}
    {c.connecte ? <BarreDuCompte langue={langue} courriel={c.utilisateur.email ?? ''} ici="commencer" /> : (
      <header className="barre"><Link href="/" className="marque" aria-label="vavi"><LogoVavi /> vavi</Link>
        <nav className="barre-droite"><Link href="/connexion">{langue === 'fr' ? 'Se connecter ou créer son compte' : 'Sign in or create your account'}</Link></nav></header>
    )}
    <main className={c.connecte ? 'pilote' : 'console'}><div style={{ maxWidth: 760 }}>
      <h1>{t.titre}</h1>
      <p>{t.intro}</p>
      <LesEtapes langue={langue} />
      <p>{t.ensuite} <Link href="/projets">{TEXTES[langue].mesProjets}</Link></p>
      <p className="attenue"><Link href="/confidentialite">{t.confidentialite}</Link> · <Link href="/cgv">{t.conditions}</Link> · <Link href="/sous-traitance">{t.sousTraitance}</Link></p>
    </div></main>
    </div>
  );
}
