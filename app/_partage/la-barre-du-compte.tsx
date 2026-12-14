/**
 * Le menu du compte, le même sur toutes les pages (Mes projets, Mon compte, chaque projet, Commencer) : une barre bleu nuit
 * en haut (Antoine, 03/12 : l'esprit d'une console d'affaires), la page ouverte soulignée, puis un panneau latéral blanc pour
 * ce que la page ajoute (le menu d'un projet, les projets du compte). Remplace la colonne fixe du 25/11.
 */
import type { ReactNode } from 'react';
import Link from 'next/link';
import { LogoVavi } from './le-logo';
import { Icone } from './les-icones';
import { seDeconnecter } from './se-deconnecter';
import { VersClaude } from './vers-claude';
import { estAdministrateur, VARIABLE_DES_ADMINISTRATEURS } from '@/lib/administration/le-tableau';

export type Ici = 'projets' | 'compte' | 'commencer' | 'admin' | null;
export type EtatDuProjet = 'en_ligne' | 'a_publier' | 'apercu' | 'vide';
export interface ProjetDuMenu { readonly id: string; readonly nom: string; readonly etat: EtatDuProjet; readonly claude: boolean }

const MOTS = {
  fr: { projets: 'Mes projets', compte: 'Mon compte', commencer: 'Brancher Claude', deconnexion: 'Se déconnecter', admin: 'Administration', menu: 'Menu du compte', console: 'Console', vosProjets: 'Vos projets' },
  en: { projets: 'My projects', compte: 'My account', commencer: 'Connect Claude', deconnexion: 'Sign out', admin: 'Administration', menu: 'Account menu', console: 'Console', vosProjets: 'Your projects' },
} as const;

export function BarreDuCompte({ langue, courriel, ici, projets, projetOuvert, children, marque }: {
  readonly langue: 'fr' | 'en'; readonly courriel: string; readonly ici: Ici;
  /** La marque de l'agence qui a invité ce compte (`lib/projets/la-marque.ts`, 30/11) : à la place de vavi. */
  readonly marque?: string | null;
  readonly projets?: readonly ProjetDuMenu[]; readonly projetOuvert?: string; readonly children?: ReactNode;
}) {
  const m = MOTS[langue];
  // Le lien n'est qu'un raccourci : la page d'administration revérifie le compte à chaque affichage.
  const admin = estAdministrateur(process.env[VARIABLE_DES_ADMINISTRATEURS], { id: '', courriel, confirme: true });
  const lien = (vers: string, cle: Exclude<Ici, null>, icone: 'projets' | 'compte' | 'prise' | 'courbe') => (
    <Link href={vers} className={ici === cle ? 'actif' : undefined} aria-current={ici === cle ? 'page' : undefined}><Icone nom={icone} />{m[cle]}</Link>
  );
  // La barre du haut, bleu nuit (Antoine, 03/12, sur l'exemple d'une console d'affaires) : la marque, le menu du compte, la
  // personne. Le panneau latéral, blanc, ne porte que ce que la page ajoute (le menu d'un projet, ou les projets du compte).
  const panneau = children || (projets && projets.length > 0);
  return (
    <>
      <VersClaude langue={langue} />
      <header className="barre-haute">
        {marque ? <Link href="/projets" className="marque" aria-label={marque}>{marque}</Link>
          : <Link href="/projets" className="marque" aria-label="vavi"><LogoVavi taille={26} /> vavi <span className="marque-console">{m.console}</span></Link>}
        <nav className="colonne-menu" aria-label={m.menu}>
          {lien('/projets', 'projets', 'projets')}
          {lien('/abonnement', 'compte', 'compte')}
          {lien('/commencer', 'commencer', 'prise')}
          {admin && lien('/admin', 'admin', 'courbe')}
        </nav>
        <div className="colonne-pied">
          <span className="avatar" aria-hidden="true">{[...courriel][0]?.toUpperCase() ?? '·'}</span>
          <span className="colonne-courriel" title={courriel}>{courriel}</span>
          <form action={seDeconnecter}><button type="submit" className="discret icone-seule" aria-label={m.deconnexion} title={m.deconnexion}><Icone nom="sortie" /></button></form>
        </div>
      </header>
      {panneau && (
        <aside className="colonne">
          {children}
          {projets && projets.length > 0 && (
            <div className="colonne-projets">
              <p className="colonne-titre">{m.vosProjets}</p>
              {projets.slice(0, 12).map((p) => (
                <Link key={p.id} href={`/projets/${p.id}`} className={projetOuvert === p.id ? 'actif' : undefined}>
                  <span className={`diode ${p.etat}`} aria-hidden="true" /><span className="colonne-nom">{p.nom}</span>{p.claude && <Icone nom="eclair" taille={14} />}
                </Link>
              ))}
            </div>
          )}
        </aside>
      )}
    </>
  );
}

/** L'en-tête d'une page de la console : le fil (où suis-je), le titre, et l'action principale. */
export function EnTeteDePilotage({ fil, titre, sousTitre, children }: { readonly fil: readonly string[]; readonly titre: string; readonly sousTitre?: string; readonly children?: ReactNode }) {
  return (
    <header className="en-tete">
      <div>
        <p className="fil">{fil.map((x, i) => <span key={i}>{x}</span>)}</p>
        <h1>{titre}</h1>
        {sousTitre && <p className="attenue">{sousTitre}</p>}
      </div>
      {children && <div className="en-tete-actions">{children}</div>}
    </header>
  );
}
