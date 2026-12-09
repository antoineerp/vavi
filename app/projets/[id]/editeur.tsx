'use client';
/**
 * L'aperçu dans la console, et ses textes réécrits par la personne : l'app encadrée souligne ce qui se survole et dit ce
 * qui est cliqué (`squelette/gabarit/src/lib/edition.ts`, son `data-texte`) ; la console montre ses passages, les
 * renvoie réécrits, puis recharge l'aperçu rebâti. Rien d'autre n'est écrit.
 */
import { useEffect, useRef, useState } from 'react';
import { laSituationDuTexte, lesTextes, reecrire } from './gestes';
import { fournirUnePhoto, reglerUneSection } from './contenu/gestes';
import { AXES, VARIANTES, leReglageRelu, type Axe, type ReglageDeSection } from '@/lib/contenus/les-sections';
import { lesLignesDuTexteClique } from './donnees/gestes';
import type { LigneDuTexte } from '@/lib/donnees/les-donnees';
import { laPhrasePourClaude, type Endroit } from '@/lib/contenus/la-phrase-pour-claude';
import { ChampPhoto } from '@/app/_partage/le-champ-photo';

export interface TextesDeLEditeur {
  readonly textes: string; readonly textesExplication: string; readonly textesActif: string; readonly textesChoisir: string; readonly textesPasIci: string;
  readonly enregistrer: string; readonly annuler: string; readonly enCours: string; readonly textesFait: string; readonly textesRouge: string;
  readonly textesRefus: Record<string, string>;
}

/** « Montrer à Claude » : la personne clique une zone, dit ce qu'elle veut, et copie la phrase pour Claude. */
const MONTRER = {
  fr: { bouton: 'Montrer à Claude', actif: 'Arrêter de montrer', choisir: 'Cliquez sur la zone à changer.', demande: 'Que faut-il changer ici ?',
    exemple: 'Par exemple : mets ce titre en plus gros, ajoute une photo du port à droite', phrase: 'À coller dans votre conversation avec Claude :', copier: 'Copier', copie: 'Copié' },
  en: { bouton: 'Show Claude', actif: 'Stop showing', choisir: 'Click the area to change.', demande: 'What should change here?',
    exemple: 'For example: make this title bigger, add a photo of the harbour on the right', phrase: 'To paste in your conversation with Claude:', copier: 'Copy', copie: 'Copied' },
} as const;

type Choix = { readonly situation: string; readonly passages: string[] };

/**
 * « Mise en page » (Antoine, 08/12) : la personne clique une section de l'aperçu et choisit, parmi les réglages que la page lui
 * ouvre, le côté du visuel, les colonnes, l'espacement (`lib/contenus/les-sections.ts`). Rien d'autre ne bouge.
 */
const MISE = {
  fr: { bouton: 'Mise en page', actif: 'Arrêter la mise en page', choisir: 'Cliquez sur une section de l’aperçu (elles sont entourées de pointillés).',
    pasIci: 'Cette zone n’a pas de mise en page réglable ici : montrez-la à Claude.', titre: (t?: string) => (t ? `Mise en page de « ${t} »` : 'Mise en page de cette section'),
    telephone: 'Au téléphone, la section reste empilée, texte au-dessus : ces réglages valent sur tablette et ordinateur.', commeLaPage: 'Revenir à la mise en page d’origine',
    axes: { visuel: 'Photo ou visuel', colonnes: 'Colonnes', espacement: 'Espace autour' } as Record<Axe, string>,
    valeurs: { gauche: 'À gauche', droite: 'À droite', 2: '2', 3: '3', 4: '4', serre: 'Serré', normal: 'Normal', ample: 'Ample' } as Record<string, string> },
  en: { bouton: 'Layout', actif: 'Stop layout', choisir: 'Click a section of the preview (they are outlined with dots).',
    pasIci: 'This area has no adjustable layout here: show it to Claude.', titre: (t?: string) => (t ? `Layout of “${t}”` : 'Layout of this section'),
    telephone: 'On a phone the section stays stacked, text on top: these settings apply on tablets and computers.', commeLaPage: 'Back to the original layout',
    axes: { visuel: 'Photo or visual', colonnes: 'Columns', espacement: 'Space around' } as Record<Axe, string>,
    valeurs: { gauche: 'Left', droite: 'Right', 2: '2', 3: '3', 4: '4', serre: 'Tight', normal: 'Normal', ample: 'Roomy' } as Record<string, string> },
} as const;

type SectionCliquee = { readonly nom: string; readonly titre?: string; readonly defauts: ReglageDeSection; readonly valeurs: ReglageDeSection };

/** Une photo cliquée dans l'aperçu : la sienne à la place, sur place (`fournirUnePhoto`), ou une autre de la banque plus bas. */
const PHOTO = {
  fr: { titre: 'Remplacer cette photo', fichier: 'Votre photo (JPEG, PNG ou WebP, 8 Mo au plus) ou votre vidéo (MP4 ou WebM, 60 Mo au plus, lue sans le son, en boucle) ; le lieu de la prise de vue est retiré',
    banque: 'Ou choisir une autre photo de la banque', pasIci: 'Cette image ne se remplace pas ici (elle est écrite dans la page) : montrez-la à Claude.',
    donnee: 'Ce texte vient de vos données :', modifierLigne: (champ: string, table: string) => `Modifier « ${champ} » dans ${table}` },
  en: { titre: 'Replace this photo', fichier: 'Your photo (JPEG, PNG or WebP, 8 MB at most) or your video (MP4 or WebM, 60 MB at most, played muted, in a loop); where it was taken is removed',
    banque: 'Or pick another bank photo', pasIci: 'This image cannot be replaced here (it is written in the page): show it to Claude.',
    donnee: 'This text comes from your data:', modifierLigne: (champ: string, table: string) => `Edit “${champ}” in ${table}` },
} as const;

/** `apercu` : l'adresse de l'aperçu, à son hôte (vague 0) ; les messages ne s'échangent qu'avec son origine. */
export function EditeurDeTextes({ id, apercu, t, projet, langue, photos = [], espace = false }: { readonly id: string; readonly apercu: string; readonly t: TextesDeLEditeur; readonly projet: string; readonly langue: 'fr' | 'en';
  /** L'espace du client (`/manage` du site, 30/11) : ni « Montrer à Claude », ni les données de l'app. */
  readonly espace?: boolean;
  /** Les photos de l'app (`src/images.json`) : cliquées dans l'aperçu, elles se remplacent sur place. */
  readonly photos?: readonly { readonly nom: string; readonly alt: string }[] }) {
  const origine = new URL(apercu, typeof window === 'undefined' ? 'http://localhost' : window.location.href).origin;
  const cadre = useRef<HTMLIFrameElement>(null);
  const [mode, setMode] = useState<'textes' | 'claude' | 'sections' | null>(null);
  const [section, setSection] = useState<SectionCliquee | null>(null);
  const ms = MISE[langue];
  const actif = mode !== null;
  const [endroit, setEndroit] = useState<Endroit | null>(null);
  const [demande, setDemande] = useState('');
  const [copie, setCopie] = useState(false);
  const m = MONTRER[langue];
  const [choix, setChoix] = useState<Choix | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [cle, setCle] = useState(0);
  const [photo, setPhoto] = useState<{ readonly nom: string; readonly alt: string } | null>(null);
  const [lignes, setLignes] = useState<{ readonly texte: string; readonly trouvees: readonly LigneDuTexte[] } | null>(null);
  const mp = PHOTO[langue];

  const dire = (a: boolean, quoi: typeof mode = mode) => cadre.current?.contentWindow?.postMessage({ type: 'EDITION_VISUELLE', actif: a, quoi: quoi === 'sections' ? 'sections' : 'textes' }, origine);
  useEffect(() => {
    const ecouter = async (e: MessageEvent) => {
      if (e.origin !== origine || e.source !== cadre.current?.contentWindow) return;
      const d = e.data as { type?: string; source?: string; image?: string; texte?: string; chemin?: string; titreDeLaPage?: string; section?: string; avant?: string; apres?: string } | null;
      if (d?.type === 'EDITION_DISPONIBLE' && actif) dire(true);
      if (d?.type === 'EDITION_SECTION' && mode === 'sections') {
        const x = e.data as { nom?: unknown; titre?: unknown; reglages?: { defauts?: unknown; valeurs?: unknown } };
        const defauts = leReglageRelu(x.reglages?.defauts);
        if (typeof x.nom !== 'string' || !x.nom || Object.keys(defauts).length === 0) { setSection(null); setMessage(ms.pasIci); return; }
        setMessage(null);
        setSection({ nom: x.nom.slice(0, 60), ...(typeof x.titre === 'string' && x.titre ? { titre: x.titre.slice(0, 120) } : {}), defauts, valeurs: { ...defauts, ...leReglageRelu(x.reglages?.valeurs) } });
        return;
      }
      if (d?.type !== 'EDITION_CIBLE' || mode === 'sections') return;
      if (mode === 'claude') {
        const texte = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : undefined);
        setEndroit({ chemin: texte(d.chemin, 300) ?? '/', titreDeLaPage: texte(d.titreDeLaPage, 200), section: texte(d.section, 200), texte: texte(d.texte, 500), source: texte(d.source, 300), image: texte(d.image, 100) });
        setCopie(false);
        setMessage(null);
        return;
      }
      if (d.image) {
        const trouvee = photos.find((x) => x.nom === d.image);
        setChoix(null); setPhoto(trouvee ?? null); setMessage(trouvee ? null : mp.pasIci);
        return;
      }
      setPhoto(null); setLignes(null);
      // UN PRIX, UN TITRE PASSÉ À UN COMPOSANT (Antoine, 02/12) : sans `data-texte`, l'attribut qui le porte, entre ses voisins.
      const source = d.source ?? (typeof d.texte === 'string' && d.texte
        ? await laSituationDuTexte(id, d.texte, typeof d.avant === 'string' ? d.avant : null, typeof d.apres === 'string' ? d.apres : null).catch(() => null) : null);
      if (!source) {
        setChoix(null);
        // Pas un texte de la page : peut-être une donnée de l'app, qui se modifie dans « Données de l'app ».
        const texte = typeof d.texte === 'string' ? d.texte : '';
        const trouvees = texte && !espace ? await lesLignesDuTexteClique(id, texte).catch(() => []) : [];
        if (trouvees.length) { setMessage(mp.donnee); setLignes({ texte, trouvees }); } else setMessage(t.textesPasIci);
        return;
      }
      const r = await lesTextes(id, source);
      if (!r.lu) { setChoix(null); setMessage(t.textesRefus[r.pourquoi] ?? t.textesPasIci); return; }
      setMessage(null);
      setChoix({ situation: source, passages: r.passages });
    };
    window.addEventListener('message', ecouter);
    return () => window.removeEventListener('message', ecouter);
  }, [actif, mode, id, t, origine, photos, mp, espace, ms]);

  const basculer = (vers: 'textes' | 'claude' | 'sections') => {
    const suivant = mode === vers ? null : vers;
    setMode(suivant); setChoix(null); setPhoto(null); setLignes(null); setEndroit(null); setDemande(''); setSection(null);
    setMessage(suivant === 'textes' ? t.textesChoisir : suivant === 'claude' ? m.choisir : suivant === 'sections' ? ms.choisir : null);
    dire(suivant !== null, suivant);
  };
  const reglerLaSection = async (reglage: ReglageDeSection | null) => {
    if (!section) return;
    setOccupe(true);
    setMessage(t.enCours);
    const r = await reglerUneSection(id, section.nom, reglage, section.defauts).catch(() => ({ change: false as const, pourquoi: 'panne' as const }));
    setOccupe(false);
    setSection(null);
    setMessage(r.change ? (r.apercu === 'build_rouge' ? t.textesRouge : t.textesFait) : (t.textesRefus[r.pourquoi] ?? ('detail' in r && r.detail ? r.detail : r.pourquoi)));
    if (r.change && r.apercu !== 'build_rouge') { setCle((k) => k + 1); setMode(null); }
  };
  const phrase = endroit && demande.trim() ? laPhrasePourClaude({ projet, endroit, demande, langue }) : null;
  const copier = async () => { if (!phrase) return; try { await navigator.clipboard.writeText(phrase); setCopie(true); } catch { setCopie(false); } };
  const envoyer = async (f: FormData) => {
    if (!choix) return;
    setOccupe(true);
    setMessage(t.enCours);
    const r = await reecrire(id, choix.situation, choix.passages.map((_, i) => String(f.get(`p${i}`) ?? '')));
    setOccupe(false);
    setChoix(null);
    setMessage(r.reecrit ? (r.apercu === 'build_rouge' ? t.textesRouge : t.textesFait) : (t.textesRefus[r.pourquoi] ?? r.pourquoi));
    if (r.reecrit && r.apercu === 'a_jour') { setCle((k) => k + 1); setMode(null); }
  };

  return (
    <div className="carte">
      <div className="ligne">
        <button type="button" className={mode === 'textes' ? undefined : 'discret'} onClick={() => basculer('textes')} disabled={occupe}>{mode === 'textes' ? t.textesActif : t.textes}</button>
        <button type="button" className={mode === 'sections' ? undefined : 'discret'} onClick={() => basculer('sections')} disabled={occupe}>{mode === 'sections' ? ms.actif : ms.bouton}</button>
        {!espace && <button type="button" className={mode === 'claude' ? undefined : 'discret'} onClick={() => basculer('claude')} disabled={occupe}>{mode === 'claude' ? m.actif : m.bouton}</button>}
        <span className="attenue">{t.textesExplication}</span>
      </div>
      {message && <p role="status">{message}</p>}
      {mode === 'claude' && endroit && (
        <div style={{ marginTop: '0.75rem' }}>
          <label style={{ fontWeight: 500, display: 'block' }}>{m.demande}
            <textarea value={demande} onChange={(e) => { setDemande(e.target.value); setCopie(false); }} rows={2} maxLength={1000} placeholder={m.exemple} style={{ width: '100%' }} />
          </label>
          {phrase && (
            <>
              <p className="attenue">{m.phrase}</p>
              <pre style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{phrase}</pre>
              <button type="button" onClick={copier}>{copie ? m.copie : m.copier}</button>
            </>
          )}
        </div>
      )}
      {mode === 'sections' && section && (
        <form style={{ marginTop: '0.75rem' }} action={(f) => reglerLaSection(Object.fromEntries(AXES.filter((a) => a in section.defauts).map((a) => [a, f.get(a)])) as ReglageDeSection)}>
          <strong>{ms.titre(section.titre)}</strong>
          {AXES.filter((a) => a in section.defauts).map((a) => (
            <fieldset key={`${section.nom}-${a}`} style={{ border: 0, padding: 0, margin: '0.5rem 0' }}>
              <legend style={{ fontWeight: 500 }}>{ms.axes[a]}</legend>
              <div className="ligne">
                {(VARIANTES[a] as readonly (string | number)[]).map((v) => (
                  <label key={String(v)} style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center' }}>
                    <input type="radio" name={a} value={String(v)} defaultChecked={section.valeurs[a] === v} />{ms.valeurs[String(v)] ?? String(v)}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <p className="attenue" style={{ fontSize: '0.85rem' }}>{ms.telephone}</p>
          <div className="ligne">
            <button type="submit" disabled={occupe}>{t.enregistrer}</button>
            <button type="button" className="discret" onClick={() => reglerLaSection(null)} disabled={occupe}>{ms.commeLaPage}</button>
            <button type="button" className="discret" onClick={() => setSection(null)} disabled={occupe}>{t.annuler}</button>
          </div>
        </form>
      )}
      {mode === 'textes' && lignes && (
        <ul style={{ margin: '0.25rem 0 0', paddingLeft: '1.1rem' }}>
          {lignes.trouvees.map((x) => (
            <li key={`${x.table}:${x.ligne}`}>
              <a href={`/projets/${id}/donnees?${new URLSearchParams({ table: x.table, ligne: x.ligne, q: lignes.texte.replace(/\s+/g, ' ').trim().slice(0, 200) })}`}>{mp.modifierLigne(x.champ, x.libelle)}</a>
              {lignes.trouvees.length > 1 && <span className="attenue"> ({x.nom})</span>}
            </li>
          ))}
        </ul>
      )}
      {mode === 'textes' && photo && (
        <form action={fournirUnePhoto.bind(null, id, photo.nom)} style={{ marginTop: '0.75rem' }}>
          <strong>{mp.titre}</strong>
          <label htmlFor="photo-cliquee" className="attenue" style={{ display: 'block', fontSize: '0.85rem' }}>{mp.fichier}</label>
          <ChampPhoto id="photo-cliquee" langue={langue} required auChoix video />
          <div className="ligne">
            <a className="bouton discret" href={`#photo-${photo.nom}`}>{mp.banque}</a>
            <button type="button" className="discret" onClick={() => setPhoto(null)}>{t.annuler}</button>
          </div>
        </form>
      )}
      {choix && (
        <form action={envoyer}>
          {choix.passages.map((p, i) => (
            <textarea key={`${choix.situation}-${i}`} name={`p${i}`} defaultValue={p} rows={Math.min(8, Math.max(2, Math.ceil(p.length / 70)))} maxLength={2000} required style={{ width: '100%' }} />
          ))}
          <div className="ligne">
            <button type="submit" disabled={occupe}>{t.enregistrer}</button>
            <button type="button" className="discret" onClick={() => setChoix(null)} disabled={occupe}>{t.annuler}</button>
          </div>
        </form>
      )}
      <iframe key={cle} ref={cadre} src={apercu} title="aperçu" style={{ width: '100%', height: '70vh', border: '1px solid currentColor', borderRadius: 8, marginTop: '0.75rem' }} />
    </div>
  );
}
