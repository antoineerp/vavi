/**
 * La mise en page de l'espace du client (`/manage` d'un site, `lib/projets/l-espace-du-client.ts`, 30/11) : le nom et le
 * logo DU SITE, les seuls écrans que le propriétaire a ouverts à cette personne, et la sortie. Ni vavi, ni Claude, ni la
 * console : c'est ce qui remplace, pour le client, la barre du compte et le menu du projet.
 */
import type { ReactNode } from 'react';
import { clientDeService } from '@/lib/supabase/service';
import { projetsSurSupabase } from '@/lib/projets/les-projets';
import { leManifesteStocke } from '@/lib/projets/l-arbre-d-un-projet';
import { lesDroitsDansLEspace, laMarqueDuProprietaire } from '@/app/_partage/la-console';
import { laLangue } from '@/app/_partage/la-langue';
import { LAdressePropre } from './l-adresse-propre';
import { ECRANS_DE_L_ESPACE, type EcranDeLEspace } from '@/lib/projets/l-espace-du-client';

const MOTS = {
  fr: { contenu: 'Textes et photos', visites: 'Visites', referencement: 'Référencement', valider: 'À valider', agents: 'Agents', cles: 'Clés', connecteurs: 'Connecteurs', accueil: 'Accueil', sortir: 'Se déconnecter', avec: 'Espace géré par' },
  en: { contenu: 'Texts and photos', visites: 'Visits', referencement: 'Search (SEO)', valider: 'To approve', agents: 'Agents', cles: 'Keys', connecteurs: 'Connectors', accueil: 'Home', sortir: 'Sign out', avec: 'Space managed by' },
} as const;

/** PURE — les écrans de l'espace que ces droits ouvrent, dans l'ordre de `ECRANS_DE_L_ESPACE`. */
export const lesEcransOuverts = (droits: readonly string[]): readonly EcranDeLEspace[] =>
  (Object.keys(ECRANS_DE_L_ESPACE) as EcranDeLEspace[]).filter((e) => droits.includes(ECRANS_DE_L_ESPACE[e].droit));

/** Ce que l'espace sait du site : son nom, son logo, l'agence qui le gère (avec l'offre Agence), les droits de la personne. */
export async function leSiteDeLEspace(projet: string, courriel: string | null) {
  const base = clientDeService();
  const p = await base.from('vavi_projets').select('proprietaire, nom').eq('id', projet).is('supprime_le', null).maybeSingle<{ proprietaire: string; nom: string }>();
  if (p.error || !p.data) return null;
  const f = await projetsSurSupabase(base).fichiers(p.data.proprietaire, projet);
  const m = f.lu ? leManifesteStocke(f.valeur.get('app.json')) : null;
  const [agence, droits] = await Promise.all([laMarqueDuProprietaire(base, p.data.proprietaire), courriel ? lesDroitsDansLEspace(base, projet, courriel) : null]);
  return { base, proprietaire: p.data.proprietaire, nom: m?.lu ? m.manifeste.nom : p.data.nom, logo: m?.lu ? m.manifeste.direction.logo ?? null : null, agence, droits };
}

export async function MiseEnPageDeLEspace({ projet, courriel, ici, children }: { readonly projet: string; readonly courriel: string | null; readonly ici: string; readonly children: ReactNode }) {
  const [s, langue] = await Promise.all([leSiteDeLEspace(projet, courriel), laLangue()]);
  const m = MOTS[langue];
  const ecrans = s?.droits ? lesEcransOuverts(s.droits.droits) : [];
  return (
    <div className="espace" style={{ minHeight: '100svh', display: 'flex', flexDirection: 'column' }}>
      <LAdressePropre />
      <header style={{ borderBottom: '1px solid var(--bordure, #e5e5e5)', padding: '0.75rem 1rem' }}>
        <div style={{ maxWidth: 1100, margin: '0 auto', display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <a href="/manage" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem', fontWeight: 600, fontSize: '1.1rem', textDecoration: 'none', color: 'inherit' }}>
            {s?.logo ? <img src={s.logo} alt="" style={{ height: 32, width: 'auto', maxWidth: 160, objectFit: 'contain' }} /> : null}
            <span>{s?.nom ?? ''}</span>
          </a>
          {ecrans.length > 0 && (
            <nav aria-label={m.accueil} style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap', flex: 1 }}>
              {ecrans.map((e) => <a key={e} href={`/manage/${e}`} className={`bouton petit ${ici === e ? '' : 'discret'}`} aria-current={ici === e ? 'page' : undefined}>{m[e]}</a>)}
            </nav>
          )}
          {courriel && <a href="/manage/sortir" className="bouton discret petit" style={{ marginLeft: 'auto' }}>{m.sortir}</a>}
        </div>
      </header>
      <div style={{ flex: 1 }}>{children}</div>
      {s?.agence && <footer className="attenue" style={{ textAlign: 'center', padding: '1.5rem 1rem', fontSize: '0.85rem' }}>{m.avec} {s.agence}</footer>}
    </div>
  );
}
