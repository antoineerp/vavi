/**
 * LES SECTIONS PRÊTES D'UNE PAGE PUBLIQUE — galerie, tarifs, avis, plan, contact, questions, onglets. Habillées par la direction
 * de l'app (ses jetons), montées et écrites par Claude, qui reste libre d'écrire les siennes. Chacune tient ce qu'une page
 * réécrite à la main oublie : les tarifs et les avis lus EN BASE (jamais écrits dans la page, rien d'inventé ; sans ligne,
 * la section ne s'affiche pas), le plan chargé chez Google seulement sur le geste du visiteur (aucun traceur posé
 * d'avance), le contact envoyé à la boîte du projet avec sa validation, la galerie qui s'agrandit au clavier.
 *
 * `section` (sinon le titre) nomme chacune : la personne en règle l'espacement dans la console, et les colonnes de la galerie
 * (`lib/sections`).
 *
 * Ce qu'elles remplacent : chaque site réécrivait ces sections à neuf (26/11 : « Claude les assemble et les
 * habille au lieu de tout réécrire »), et les tarifs ou les avis finissaient en dur dans la page.
 */
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Check, Mail, MapPin, Phone, Star, X } from 'lucide-react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '../ui/accordion';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import { buttonVariants } from '../ui/button';
import { cn } from '../ui/cn';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { APP } from '../lib/app';
import { useLecture, type DemandeDeLecture, type Ligne, type NomDeTable } from '../lib/donnees';
import { useEnvoiDuFormulaire } from '../lib/formulaire';
import { langueCourante } from '../lib/langue';
import { libellesPour } from '../lib/libelles';
import { enDevise } from '../lib/panier';
import { Panne, Patience } from './etats';
import type { Geste } from './vitrine';
import { COLONNES_DE_MOSAIQUE, ESPACEMENT, laSection, type Colonnes } from '../lib/sections';

/**
 * Une section prête montée seule dans la page, enfant direct de `<main>` (INCIDENT 23/12 : le titre de `<Contact>` collé
 * au bord gauche de l'écran sur deux sites d'essai), prend le conteneur des autres sections ; posée dans le conteneur de la
 * page, elle n'y ajoute rien.
 */
const SEULE_DANS_LA_PAGE = '[main>&]:mx-auto [main>&]:w-full [main>&]:max-w-6xl [main>&]:px-4';

/** L'espacement réglable d'une section prête : son nom, sa classe. */
function lEspacement(nom: string): { readonly attributs: Readonly<Record<string, string>>; readonly classe: string } {
  const s = laSection(nom, { espacement: 'normal' });
  return { attributs: s.attributs, classe: ESPACEMENT[s.espacement] };
}

/** Le haut d'une section : surtitre, titre, une phrase. */
function TeteDeSection({ surtitre, titre, chapeau }: { readonly surtitre?: string; readonly titre: string; readonly chapeau?: string }) {
  return (
    <div className="mb-10 max-w-2xl space-y-3">
      {surtitre ? <p className="surtitre">{surtitre}</p> : null}
      <h2 className="titre-section">{titre}</h2>
      {chapeau ? <p className="chapeau">{chapeau}</p> : null}
    </div>
  );
}

/** Les lignes d'une table publique ; rien tant qu'elles se lisent, rien du tout sans ligne : une section vide ne s'affiche pas. */
function useLignesMontrees<T extends NomDeTable>(table: T, demande?: DemandeDeLecture<T>): { readonly rendu: ReactNode } | { readonly lignes: readonly Ligne<T>[] } {
  const lecture = useLecture(table, demande);
  const L = libellesPour(langueCourante());
  if (lecture.forme === 'attente') return { rendu: <Patience quoi={L.chargement} /> };
  if (lecture.forme === 'refus') return { rendu: <Panne quoi={L.connexionImpossible} detail={`${lecture.raison} — ${lecture.geste}`} /> };
  return { lignes: lecture.donnee.lignes };
}

export interface PhotoDeGalerie { readonly photo: ReactNode; readonly legende?: string }

/** La galerie : des photos en colonnes de hauteurs libres ; un clic agrandit, Échap ou la croix referme. */
export function Galerie({ surtitre, titre, chapeau, photos, colonnes = 3, section }: {
  readonly surtitre?: string; readonly titre: string; readonly chapeau?: string; readonly photos: readonly PhotoDeGalerie[];
  readonly colonnes?: Colonnes; readonly section?: string;
}) {
  const s = laSection(section ?? titre, { colonnes, espacement: 'normal' });
  const L = libellesPour(langueCourante());
  const [ouverte, ouvrir] = useState<number | null>(null);
  const vue = ouverte === null ? null : photos[ouverte];
  return (
    <section data-piece="galerie" {...s.attributs} className={cn('apparait', SEULE_DANS_LA_PAGE, ESPACEMENT[s.espacement])}>
      <TeteDeSection surtitre={surtitre} titre={titre} chapeau={chapeau} />
      <div className={cn('columns-2 gap-3 md:gap-4 [&>*]:mb-3 md:[&>*]:mb-4', COLONNES_DE_MOSAIQUE[s.colonnes])}>
        {photos.map((p, i) => (
          <figure key={i} className="break-inside-avoid">
            <button type="button" onClick={() => ouvrir(i)} aria-label={`${L.agrandirLaPhoto}${p.legende ? ` : ${p.legende}` : ''}`}
              className="group block w-full overflow-hidden rounded-lg bg-muted [&_img]:w-full [&_img]:transition-transform [&_img]:duration-500 group-hover:[&_img]:scale-[1.03]">{p.photo}</button>
            {p.legende ? <figcaption className="mt-2 text-sm text-muted-foreground">{p.legende}</figcaption> : null}
          </figure>
        ))}
      </div>
      {vue ? (
        <div role="dialog" aria-modal="true" aria-label={vue.legende ?? titre} tabIndex={-1} onKeyDown={(e) => { if (e.key === 'Escape') ouvrir(null); }}
          ref={(n) => n?.focus()} onClick={() => ouvrir(null)} className="fixed inset-0 z-50 grid place-items-center bg-foreground/85 p-4">
          <button type="button" onClick={() => ouvrir(null)} aria-label={L.fermer} className="absolute right-4 top-4 grid size-10 place-items-center rounded-full bg-background text-foreground"><X className="size-5" /></button>
          <figure onClick={(e) => e.stopPropagation()} className="max-h-full max-w-5xl space-y-3 text-background [&_img]:max-h-[82svh] [&_img]:w-auto [&_img]:rounded-lg [&_img]:object-contain">
            {vue.photo}
            {vue.legende ? <figcaption className="text-center">{vue.legende}</figcaption> : null}
          </figure>
        </div>
      ) : null}
    </section>
  );
}

export interface Formule { readonly nom: string; readonly prix: number | null; readonly periode?: string; readonly points?: readonly string[]; readonly geste?: Geste; readonly misEnAvant?: boolean }

/**
 * Les tarifs, LUS EN BASE : `formule` dit, pour chaque ligne de `table`, son nom, son prix (le `montant` de la ligne) et ce
 * qu'elle comprend. Une page n'écrit jamais un prix. `misEnAvant` souligne une formule. Sans ligne, rien ne s'affiche.
 */
export function Tarifs<T extends NomDeTable>({ table, demande, formule, surtitre, titre, chapeau, devise, section }: {
  readonly table: T; readonly demande?: DemandeDeLecture<T>; readonly formule: (ligne: Ligne<T>) => Formule;
  readonly surtitre?: string; readonly titre: string; readonly chapeau?: string; readonly devise?: string; readonly section?: string;
}) {
  const lu = useLignesMontrees(table, demande);
  if ('rendu' in lu) return <>{lu.rendu}</>;
  if (lu.lignes.length === 0) return null;
  const langue = langueCourante();
  const monnaie = devise ?? APP.vente?.devise ?? 'EUR';
  return (
    <section data-piece="tarifs" {...lEspacement(section ?? titre).attributs} className={cn('apparait', SEULE_DANS_LA_PAGE, lEspacement(section ?? titre).classe)}>
      <TeteDeSection surtitre={surtitre} titre={titre} chapeau={chapeau} />
      <div className="grid gap-5 md:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]">
        {lu.lignes.map((l, i) => {
          const f = formule(l);
          return (
            <article key={i} className={cn('flex flex-col gap-6 rounded-lg border p-7', f.misEnAvant ? 'border-primary bg-primary text-primary-foreground shadow-lg' : 'border-border bg-card')}>
              <div className="space-y-2">
                <h3 className="titre-bloc">{f.nom}</h3>
                {f.prix === null ? null : (
                  <p className="text-4xl font-semibold tabular-nums">{enDevise(Math.round(f.prix * 100), monnaie, langue)}{f.periode ? <span className="text-base font-normal opacity-80"> {f.periode}</span> : null}</p>
                )}
              </div>
              {f.points && f.points.length > 0 ? (
                <ul className="space-y-2">{f.points.map((p) => <li key={p} className="flex items-start gap-2"><Check className="mt-1 size-4 shrink-0" />{p}</li>)}</ul>
              ) : null}
              {f.geste ? (
                <Link to={f.geste.vers} className={cn(buttonVariants({ size: 'lg', variant: f.misEnAvant ? 'outline' : 'default' }), 'mt-auto rounded-bouton', f.misEnAvant && 'border-transparent bg-background text-foreground hover:bg-background/90')}>{f.geste.libelle}</Link>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}

export interface UnAvis { readonly texte: string; readonly auteur: string; readonly note?: number | null; readonly detail?: string }

/**
 * Les avis, LUS EN BASE : `avis` dit, pour chaque ligne de `table`, son texte, son auteur, sa note sur cinq. Jamais un avis
 * écrit dans la page, jamais inventé ; sans ligne, rien ne s'affiche.
 */
export function Avis<T extends NomDeTable>({ table, demande, avis, surtitre, titre, chapeau, section }: {
  readonly table: T; readonly demande?: DemandeDeLecture<T>; readonly avis: (ligne: Ligne<T>) => UnAvis;
  readonly surtitre?: string; readonly titre: string; readonly chapeau?: string; readonly section?: string;
}) {
  const lu = useLignesMontrees(table, demande);
  const L = libellesPour(langueCourante());
  if ('rendu' in lu) return <>{lu.rendu}</>;
  if (lu.lignes.length === 0) return null;
  return (
    <section data-piece="avis" {...lEspacement(section ?? titre).attributs} className={cn('apparait', SEULE_DANS_LA_PAGE, lEspacement(section ?? titre).classe)}>
      <TeteDeSection surtitre={surtitre} titre={titre} chapeau={chapeau} />
      <div className="columns-1 gap-5 md:columns-2 lg:columns-3 [&>*]:mb-5">
        {lu.lignes.map((l, i) => {
          const a = avis(l);
          const note = typeof a.note === 'number' ? Math.max(0, Math.min(5, Math.round(a.note))) : null;
          return (
            <figure key={i} className="break-inside-avoid space-y-4 rounded-lg bg-secondary p-6">
              {note === null ? null : (
                <div className="flex gap-0.5" role="img" aria-label={L.noteSur.replace('{n}', String(note))}>
                  {[1, 2, 3, 4, 5].map((n) => <Star key={n} aria-hidden className={cn('size-4', n <= note ? 'fill-accent-texte text-accent-texte' : 'text-border')} />)}
                </div>
              )}
              <blockquote className="text-pretty text-lg leading-relaxed">« {a.texte} »</blockquote>
              <figcaption className="text-sm"><span className="font-semibold">{a.auteur}</span>{a.detail ? <span className="text-muted-foreground"> · {a.detail}</span> : null}</figcaption>
            </figure>
          );
        })}
      </div>
    </section>
  );
}

/**
 * Le plan d'une adresse : l'adresse, les horaires, le lien « Ouvrir dans Google Maps » ; le plan lui-même ne se charge
 * chez Google qu'au clic du visiteur, prévenu de ce que Google reçoit (aucun traceur posé d'avance).
 */
export function Plan({ adresse, horaires, titre }: { readonly adresse: string; readonly horaires?: readonly string[]; readonly titre?: string }) {
  const L = libellesPour(langueCourante());
  const [montre, montrer] = useState(false);
  const q = encodeURIComponent(adresse);
  return (
    <section data-piece="plan" className={cn('grid gap-6 section md:grid-cols-[1fr_1.6fr]', SEULE_DANS_LA_PAGE)}>
      <div className="space-y-5">
        <h2 className="titre-section">{titre ?? L.nousTrouver}</h2>
        <p className="flex items-start gap-2 text-lg"><MapPin className="mt-1 size-5 shrink-0 text-accent-texte" />{adresse}</p>
        {horaires && horaires.length > 0 ? (
          <div className="space-y-1"><p className="font-semibold">{L.horaires}</p>{horaires.map((h) => <p key={h} className="text-muted-foreground">{h}</p>)}</div>
        ) : null}
        <a href={`https://www.google.com/maps/search/?api=1&query=${q}`} target="_blank" rel="noopener noreferrer" className="inline-block font-medium underline decoration-primary decoration-2 underline-offset-8">{L.ouvrirDansMaps}</a>
      </div>
      <div className="relative min-h-72 overflow-hidden rounded-lg border border-border bg-muted bg-[linear-gradient(var(--bordure)_1px,transparent_1px),linear-gradient(90deg,var(--bordure)_1px,transparent_1px)] bg-[size:40px_40px]">
        {montre ? (
          <iframe title={adresse} src={`https://www.google.com/maps?q=${q}&output=embed`} loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 size-full border-0" />
        ) : (
          <div className="absolute inset-0 grid place-items-center p-6 text-center">
            <div className="max-w-sm space-y-4 rounded-lg bg-background/90 p-6 ombre-teintee">
              <MapPin className="mx-auto size-10 text-accent-texte" aria-hidden />
              <button type="button" onClick={() => montrer(true)} className={cn(buttonVariants({ size: 'lg' }), 'rounded-bouton')}>{L.afficherLePlan}</button>
              <p className="text-sm text-muted-foreground">{L.planChezGoogle}</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

type ChampDuContact = 'nom' | 'courriel' | 'telephone' | 'message';
const COURRIEL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const LONGUEUR: Readonly<Record<ChampDuContact, number>> = { nom: 120, courriel: 200, telephone: 30, message: 4000 };

/**
 * Le contact : un formulaire envoyé à la boîte du projet (`formKey`), validé avant l'envoi (nom, courriel et message
 * obligatoires, `telephone` facultatif s'il est demandé), et les coordonnées que la demande donne. « Envoyé » ne se dit
 * que sur la réponse de la plateforme ; un refus montre sa raison et son geste.
 *
 * Sa `forme` se choisit pour le site (Antoine, 23/12 : « oui » à « plusieurs formes de page Contact ») : `cote` (le titre
 * et les coordonnées à côté du formulaire), `coordonnees` (l'adresse, le téléphone et les horaires en grand, le
 * formulaire dessous), `lettre` (une colonne étroite, des champs soulignés), `photo` (une photo du lieu, `visuel`, à côté
 * du formulaire). Ce qu'elle remplace : une seule mise en page, la même carte blanche et le même bouton pleine largeur sur
 * chaque site, et un titre posé hors du conteneur quand la page montait la brique seule.
 */
export function Contact({ formKey, titre, chapeau, telephone: avecTelephone = false, coordonnees, section, forme = 'cote', visuel }: {
  readonly formKey: string; readonly titre: string; readonly chapeau?: string; readonly telephone?: boolean;
  readonly coordonnees?: { readonly adresse?: string; readonly telephone?: string; readonly courriel?: string; readonly horaires?: readonly string[] };
  readonly section?: string;
  readonly forme?: 'cote' | 'coordonnees' | 'lettre' | 'photo';
  /** Pour `photo` : une `<Photo nom="…" />` du lieu ou des gens. */
  readonly visuel?: ReactNode;
}) {
  const L = libellesPour(langueCourante());
  const { etat, envoyer } = useEnvoiDuFormulaire();
  const [erreurs, poserLesErreurs] = useState<Partial<Record<ChampDuContact, string>>>({});
  const champs: readonly ChampDuContact[] = avecTelephone ? ['nom', 'courriel', 'telephone', 'message'] : ['nom', 'courriel', 'message'];
  const libelle: Readonly<Record<ChampDuContact, string>> = { nom: L.nomComplet, courriel: L.courriel, telephone: `${L.telephone} (${L.facultatif})`, message: L.votreMessage };
  const soumettre = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const form = e.currentTarget;
    const donnees = Object.fromEntries(champs.map((c) => [c, String(new FormData(form).get(c) ?? '').trim()]));
    const vues: Partial<Record<ChampDuContact, string>> = {};
    for (const c of champs) {
      if (c !== 'telephone' && !donnees[c]) vues[c] = L.champObligatoire;
      else if ((donnees[c] ?? '').length > LONGUEUR[c]) vues[c] = `${LONGUEUR[c]} max.`;
    }
    if (!vues.courriel && donnees.courriel && !COURRIEL.test(donnees.courriel)) vues.courriel = L.courrielInvalide;
    poserLesErreurs(vues);
    if (Object.keys(vues).length === 0) void envoyer({ formKey, donnees }).then((r) => { if (r.forme === 'donnee') form.reset(); });
  };
  const espacement = lEspacement(section ?? titre);
  const souligne = forme === 'lettre';
  const enGrand = forme === 'coordonnees';
  const champ = souligne ? 'rounded-none border-0 border-b border-foreground/40 bg-transparent px-0 shadow-none focus-visible:ring-0 focus-visible:border-foreground' : '';
  const lesCoordonnees = coordonnees ? (
    <ul className={cn(enGrand ? 'grid gap-8 sm:grid-cols-2 lg:grid-cols-3' : 'space-y-3')}>
      {coordonnees.adresse ? <li className={cn('flex items-start gap-2', enGrand && 'titre-bloc')}><MapPin className="mt-1 size-4 shrink-0 text-accent-texte" />{coordonnees.adresse}</li> : null}
      {coordonnees.telephone ? <li className={cn('flex items-start gap-2', enGrand && 'titre-bloc')}><Phone className="mt-1 size-4 shrink-0 text-accent-texte" /><a href={`tel:${coordonnees.telephone.replace(/\s/g, '')}`} className="underline-offset-4 hover:underline">{coordonnees.telephone}</a></li> : null}
      {coordonnees.courriel ? <li className={cn('flex items-start gap-2 break-all', enGrand && 'titre-bloc')}><Mail className="mt-1 size-4 shrink-0 text-accent-texte" /><a href={`mailto:${coordonnees.courriel}`} className="underline-offset-4 hover:underline">{coordonnees.courriel}</a></li> : null}
      {coordonnees.horaires?.length ? <li className="grid gap-1 text-muted-foreground">{coordonnees.horaires.map((h) => <span key={h}>{h}</span>)}</li> : null}
    </ul>
  ) : null;
  const leFormulaire = etat.forme === 'envoye' ? (
    <p role="status" className="flex items-start gap-2 rounded-lg bg-secondary p-6 text-lg"><Check className="mt-1 size-5 shrink-0 text-accent-texte" />{L.messageEnvoye}</p>
  ) : (
    <form noValidate onSubmit={soumettre} className={cn('space-y-5', forme === 'cote' && 'rounded-lg border border-border bg-card p-6 md:p-8', enGrand && 'grid gap-5 space-y-0 md:grid-cols-2')}>
      {champs.map((c) => (
        <div key={c} className={cn('space-y-1.5', enGrand && c === 'message' && 'md:col-span-2')}>
          <Label htmlFor={`contact-${c}`}>{libelle[c]}</Label>
          {c === 'message'
            ? <Textarea id={`contact-${c}`} name={c} rows={5} maxLength={LONGUEUR[c]} aria-invalid={Boolean(erreurs[c])} className={champ} />
            : <Input id={`contact-${c}`} name={c} type={c === 'courriel' ? 'email' : c === 'telephone' ? 'tel' : 'text'} autoComplete={c === 'nom' ? 'name' : c === 'courriel' ? 'email' : 'tel'} maxLength={LONGUEUR[c]} aria-invalid={Boolean(erreurs[c])} className={champ} />}
          {erreurs[c] ? <p className="text-sm text-destructive">{erreurs[c]}</p> : null}
        </div>
      ))}
      {etat.forme === 'refus' ? <p role="alert" className={cn('text-sm text-destructive', enGrand && 'md:col-span-2')}>{etat.raison} — {etat.geste}</p> : null}
      <div className={cn(enGrand && 'md:col-span-2')}>
        <button type="submit" disabled={etat.forme === 'envoi'}
          className={cn(buttonVariants({ size: 'lg', variant: souligne ? 'outline' : 'default' }), 'rounded-bouton', forme === 'cote' ? 'w-full' : 'px-8')}>
          {etat.forme === 'envoi' ? L.envoiEnCours : L.envoyer}
        </button>
      </div>
    </form>
  );
  const entete = (
    <div className="space-y-5">
      <h2 className="titre-section">{titre}</h2>
      {chapeau ? <p className="chapeau">{chapeau}</p> : null}
    </div>
  );
  return (
    <section data-piece="contact" data-forme={forme} {...espacement.attributs} className={cn(SEULE_DANS_LA_PAGE, espacement.classe)}>
      {forme === 'coordonnees' ? (
        <div className="space-y-12">{entete}{lesCoordonnees}<div className="border-t border-border/60 pt-10">{leFormulaire}</div></div>
      ) : forme === 'lettre' ? (
        <div className="mx-auto max-w-xl space-y-10">{entete}{lesCoordonnees}{leFormulaire}</div>
      ) : forme === 'photo' ? (
        <div className="grid items-stretch gap-10 md:grid-cols-2">
          <div className="min-h-64 overflow-hidden rounded-lg [&_img]:size-full [&_img]:object-cover">{visuel}</div>
          <div className="space-y-8 self-center">{entete}{lesCoordonnees}{leFormulaire}</div>
        </div>
      ) : (
        <div className="grid gap-10 md:grid-cols-[1fr_1.4fr]"><div className="space-y-5">{entete}{lesCoordonnees}</div>{leFormulaire}</div>
      )}
    </section>
  );
}

/** Les questions fréquentes : chacune se déplie. Les réponses sont celles que la demande donne, jamais inventées. */
export function QuestionsFrequentes({ surtitre, titre, questions, section }: {
  readonly surtitre?: string; readonly titre: string; readonly questions: readonly { readonly question: string; readonly reponse: ReactNode }[]; readonly section?: string;
}) {
  return (
    <section data-piece="questions" {...lEspacement(section ?? titre).attributs} className={cn('grid gap-8 md:grid-cols-[1fr_1.6fr]', SEULE_DANS_LA_PAGE, lEspacement(section ?? titre).classe)}>
      <TeteDeSection surtitre={surtitre} titre={titre} />
      <Accordion type="single" collapsible className="border-t border-border">
        {questions.map((q) => (
          <AccordionItem key={q.question} value={q.question}>
            <AccordionTrigger className="text-left text-lg">{q.question}</AccordionTrigger>
            <AccordionContent className="text-pretty text-muted-foreground">{q.reponse}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}

export interface Onglet { readonly nom: string; readonly titre?: string; readonly texte: ReactNode; readonly points?: readonly string[]; readonly visuel?: ReactNode; readonly geste?: Geste }

/**
 * La section à onglets (02/12 : « les sections avec onglets, cela manque ») : plusieurs facettes d'un même sujet
 * (des formules, des publics, des étapes, des usages) montrées une à la fois, chacune avec son texte, ses points, son
 * visuel et son geste. Tous les panneaux sont dans la page (lus sans JS, par les moteurs) ; seul l'actif se voit. Le rang
 * des onglets défile sur un téléphone ; `cote` les range en colonne à gauche sur un grand écran. Ce qu'elle remplace :
 * l'onglet de base du kit (`@/ui/tabs`), posé nu en pilule grise, que les pages n'utilisaient pas.
 */
export function SectionAOnglets({ surtitre, titre, chapeau, onglets, cote = false, section }: {
  readonly surtitre?: string; readonly titre: string; readonly chapeau?: string; readonly onglets: readonly Onglet[]; readonly cote?: boolean; readonly section?: string;
}) {
  const premier = onglets[0]?.nom;
  if (!premier) return null;
  return (
    <section data-piece="onglets" {...lEspacement(section ?? titre).attributs} className={cn('apparait', SEULE_DANS_LA_PAGE, lEspacement(section ?? titre).classe)}>
      <TeteDeSection surtitre={surtitre} titre={titre} chapeau={chapeau} />
      <Tabs defaultValue={premier} orientation={cote ? 'vertical' : 'horizontal'} className={cn('gap-8', cote && 'md:grid md:grid-cols-[minmax(12rem,1fr)_3fr] md:gap-12')}>
        <TabsList className={cn('w-full justify-start gap-6 overflow-x-auto rounded-none border-0 border-b border-border bg-transparent p-0 [scrollbar-width:none]',
          cote && 'md:flex-col md:items-stretch md:gap-1 md:border-b-0 md:border-l')}>
          {onglets.map((o) => (
            <TabsTrigger key={o.nom} value={o.nom} className={cn('-mb-px shrink-0 rounded-none border-b-2 border-transparent px-0 pb-3 pt-1 text-base shadow-none',
              'data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none',
              cote && 'md:-ml-px md:mb-0 md:justify-start md:border-b-0 md:border-l-2 md:px-4 md:py-2.5 md:text-left')}>{o.nom}</TabsTrigger>
          ))}
        </TabsList>
        {onglets.map((o) => (
          <TabsContent key={o.nom} value={o.nom} forceMount className={cn('data-[state=inactive]:hidden',
            'grid items-center gap-8', o.visuel ? 'md:grid-cols-2 md:gap-12' : 'max-w-3xl')}>
            <div className="space-y-4">
              {o.titre ? <h3 className="titre-bloc">{o.titre}</h3> : null}
              <div className="text-pretty text-muted-foreground">{o.texte}</div>
              {o.points?.length ? (
                <ul className="grid gap-2.5">{o.points.map((p) => <li key={p} className="flex gap-3"><Check aria-hidden className="mt-1 size-4 shrink-0 text-primary" strokeWidth={1.5} />{p}</li>)}</ul>
              ) : null}
              {o.geste ? <Link to={o.geste.vers} className={cn(buttonVariants(), 'rounded-bouton')}>{o.geste.libelle}</Link> : null}
            </div>
            {o.visuel ? <div className="overflow-hidden rounded-lg bg-muted [&_img]:aspect-[4/3] [&_img]:w-full [&_img]:object-cover">{o.visuel}</div> : null}
          </TabsContent>
        ))}
      </Tabs>
    </section>
  );
}
