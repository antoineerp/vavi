/**
 * LES PIÈCES D'UN SITE QUI PUBLIE (articles, actualités, recettes, carnets) — 27/11 : « j'ai demandé un blog et je
 * le trouve très commun ». Ce qu'elles remplacent : rien ; Claude composait une liste d'articles de cartes identiques. Ici :
 * l'article à la une (grande photo, titre très grand), la carte d'article (couverture, rubrique, date, temps de lecture),
 * l'en-tête et le corps d'un article à largeur de lecture, et l'inscription à la lettre, qui part par le formulaire de la
 * plateforme (jugé, gardé dans les Messages de la console, exportable). Les textes sont ceux de la page.
 *
 * Les articles eux-mêmes vivent dans `src/articles-du-site.json` (`@/lib/articles-du-site`, 22/12) : la personne en ajoute dans la console,
 * et chacun est pré-rendu. `enCarte(article)` les met en carte, `<CorpsDArticle article={…} />` en montre le texte.
 */
import { Fragment, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowRight, Check } from 'lucide-react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { cn } from '../ui/cn';
import { useEnvoiDuFormulaire } from '../lib/formulaire';
import { langueCourante } from '../lib/langue';
import { libellesPour } from '../lib/libelles';
import { blocsDuTexte, morceauxEnLigne } from '../lib/articles-lus';
import { adresseDeLArticle, minutesDeLecture, sourceDeLaPhoto, type ArticleDuSite } from '../lib/articles-du-site';
import { IMAGES, type NomDImage } from '../images';
import { Photo } from './Photo';

/** Les minutes de lecture d'un texte (220 mots par minute, au moins 1). */
export const tempsDeLecture = (texte: string): number => Math.max(1, Math.round((texte.trim().match(/\S+/g) ?? []).length / 220));

/** Une date dite dans la langue de l'app : « 27 novembre 2026 ». */
export const laDate = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(langueCourante(), { day: 'numeric', month: 'long', year: 'numeric' });
};

export interface Article {
  readonly vers: string;
  readonly titre: string;
  readonly chapeau?: string;
  /** Une `<Photo nom="…" />` ou une `<PhotoDeLaLigne … />`. */
  readonly photo?: ReactNode;
  readonly rubrique?: string;
  /** Ce qui se lit sous le titre, écrit par la page : « 27 novembre 2026 · 6 min ». */
  readonly meta?: string;
}

function Rubrique({ texte }: { readonly texte?: string }) {
  return texte ? <p className="surtitre">{texte}</p> : null;
}

/** L'article à la une : la photo à gauche sur deux tiers, le titre très grand à côté ; tout est un lien. */
export function ArticleALaUne({ article, action }: { readonly article: Article; readonly action?: string }) {
  return (
    <Link to={article.vers} data-piece="article-a-la-une" className="group grid items-center gap-8 py-10 md:grid-cols-[1.6fr_1fr] md:gap-12 md:py-16">
      {article.photo ? <div className="aspect-[4/3] overflow-hidden rounded-lg ombre-teintee [&_img]:size-full [&_img]:transition-transform [&_img]:duration-700 group-hover:[&_img]:scale-[1.03]">{article.photo}</div> : null}
      <div className="space-y-4">
        <Rubrique texte={article.rubrique} />
        <h2 className="titre-section">{article.titre}</h2>
        {article.chapeau ? <p className="chapeau">{article.chapeau}</p> : null}
        {article.meta ? <p className="text-sm text-muted-foreground">{article.meta}</p> : null}
        {action ? <span className="inline-flex items-center gap-2 font-medium underline-offset-4 group-hover:underline">{action}<ArrowRight className="size-4" /></span> : null}
      </div>
    </Link>
  );
}

/** Une carte d'article : sa couverture, sa rubrique, son titre, sa ligne de date ; `grande` la fait tenir deux colonnes. */
export function CarteDArticle({ article, grande = false }: { readonly article: Article; readonly grande?: boolean }) {
  return (
    <Link to={article.vers} data-piece="carte-d-article" className={cn('group flex flex-col gap-4', grande && 'md:col-span-2')}>
      {article.photo ? <div className={cn('overflow-hidden rounded-lg [&_img]:size-full [&_img]:transition-transform [&_img]:duration-500 group-hover:[&_img]:scale-[1.04]', grande ? 'aspect-[16/9]' : 'aspect-[4/3]')}>{article.photo}</div> : null}
      <div className="space-y-2">
        <Rubrique texte={article.rubrique} />
        <h3 className={cn('text-balance font-titre leading-snug tracking-tight underline-offset-4 group-hover:underline', grande ? 'text-3xl' : 'text-xl')}>{article.titre}</h3>
        {article.chapeau ? <p className="line-clamp-3 text-pretty text-muted-foreground">{article.chapeau}</p> : null}
        {article.meta ? <p className="text-sm text-muted-foreground">{article.meta}</p> : null}
      </div>
    </Link>
  );
}

/** Les articles en grille, le premier plus grand : jamais une rangée de cartes toutes pareilles. */
export function GrilleDArticles({ articles, premierEnGrand = true }: { readonly articles: readonly Article[]; readonly premierEnGrand?: boolean }) {
  if (articles.length === 0) return null;
  return (
    <div data-piece="grille-d-articles" className="grid gap-x-8 gap-y-12 py-10 sm:grid-cols-2 lg:grid-cols-3">
      {articles.map((a, i) => <CarteDArticle key={a.vers} article={a} grande={premierEnGrand && i === 0} />)}
    </div>
  );
}

/** Le haut d'un article : rubrique, titre très grand, chapeau, auteur et date, puis la couverture pleine largeur. */
export function EnTeteDArticle({ titre, chapeau, rubrique, meta, photo }: Omit<Article, 'vers'>) {
  return (
    <header data-piece="en-tete-d-article" className="pt-10 md:pt-16">
      <div className="mx-auto max-w-3xl space-y-5 text-center">
        <Rubrique texte={rubrique} />
        <h1 className="titre-ouverture">{titre}</h1>
        {chapeau ? <p className="text-pretty text-xl text-muted-foreground">{chapeau}</p> : null}
        {meta ? <p className="text-sm text-muted-foreground">{meta}</p> : null}
      </div>
      {photo ? <div className="mx-auto mt-10 aspect-[21/9] max-w-6xl overflow-hidden rounded-lg [&_img]:size-full">{photo}</div> : null}
    </header>
  );
}

/** Une ligne d'un article : `**gras**`, `*italique*`, `[lien](/page)` (`morceauxEnLigne`). */
function EnLigne({ texte }: { readonly texte: string }) {
  return <>{morceauxEnLigne(texte).map((m, i) => m.type === 'gras' ? <strong key={i}>{m.texte}</strong> : m.type === 'italique' ? <em key={i}>{m.texte}</em>
    : m.type === 'lien' ? (m.vers.startsWith('/') ? <Link key={i} to={m.vers}>{m.texte}</Link> : <a key={i} href={m.vers} {...(m.vers.startsWith('https:') ? { target: '_blank', rel: 'noreferrer' } : {})}>{m.texte}</a>)
    : <Fragment key={i}>{m.texte}</Fragment>)}</>;
}

/** Les données structurées d'un article (BlogPosting), lues par Google et les assistants IA dans la page pré-rendue. */
function DonneesDeLArticle({ article }: { readonly article: ArticleDuSite }) {
  const image = sourceDeLaPhoto(article);
  const json = JSON.stringify({ '@context': 'https://schema.org', '@type': 'BlogPosting', headline: article.titre, description: article.description ?? article.chapeau,
    datePublished: article.date, inLanguage: langueCourante(), ...(image ? { image } : {}), ...(article.rubrique ? { articleSection: article.rubrique } : {}) }).replace(/</g, '\\u003c');
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}

/**
 * Le corps d'un article, à largeur de lecture : paragraphes aérés, intertitres, citations en exergue, listes, images
 * légendées. `article` : un article de `src/articles-du-site.json` (`@/lib/articles-du-site`), son texte et ses données structurées ;
 * `texte` : un texte écrit à la main (paragraphes séparés d'une ligne vide, `## ` un intertitre, `- ` une liste, `> ` une
 * citation, `**gras**`, `[lien](/page)`) ; ou `children` pour un article écrit dans la page.
 */
export function CorpsDArticle({ article, texte, children }: { readonly article?: ArticleDuSite; readonly texte?: string; readonly children?: ReactNode }) {
  const blocs = blocsDuTexte(article?.texte ?? texte ?? '');
  return (
    <div data-piece="corps-d-article" className="mx-auto max-w-[68ch] py-10 text-lg leading-[1.75] md:py-14
      [&_h2]:mb-4 [&_h2]:mt-12 [&_h2]:font-titre [&_h2]:text-3xl [&_h2]:leading-tight [&_h2]:tracking-tight [&_h3]:mb-3 [&_h3]:mt-10 [&_h3]:font-titre [&_h3]:text-2xl [&_h3]:leading-snug
      [&_p]:mb-6 [&_p:first-child]:first-letter:float-left [&_p:first-child]:first-letter:mr-2 [&_p:first-child]:first-letter:font-titre [&_p:first-child]:first-letter:text-6xl [&_p:first-child]:first-letter:leading-[0.9]
      [&_blockquote]:my-10 [&_blockquote]:border-l-2 [&_blockquote]:border-primary [&_blockquote]:pl-6 [&_blockquote]:font-titre [&_blockquote]:text-2xl [&_blockquote]:italic
      [&_ul]:mb-6 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:mb-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:mb-2
      [&_figure]:my-10 [&_figcaption]:mt-2 [&_figcaption]:text-sm [&_figcaption]:text-muted-foreground [&_a]:underline [&_a]:underline-offset-4">
      {blocs.map((b, i) => b.type === 'intertitre' ? (b.niveau === 2 ? <h2 key={i}><EnLigne texte={b.texte} /></h2> : <h3 key={i}><EnLigne texte={b.texte} /></h3>)
        : b.type === 'citation' ? <blockquote key={i}><EnLigne texte={b.texte} /></blockquote>
        : b.type === 'liste' ? (b.ordonnee ? <ol key={i}>{b.elements.map((e, j) => <li key={j}><EnLigne texte={e} /></li>)}</ol> : <ul key={i}>{b.elements.map((e, j) => <li key={j}><EnLigne texte={e} /></li>)}</ul>)
        : <p key={i}><EnLigne texte={b.texte} /></p>)}
      {children}
      {article ? <DonneesDeLArticle article={article} /> : null}
    </div>
  );
}

/** La photo d'un article de `src/articles-du-site.json` : une photo du site (`<Photo>`) ou celle que la personne a envoyée ; rien sans photo. */
export function PhotoDArticle({ article, className, tailles = '100vw', prioritaire = false }: { readonly article: ArticleDuSite; readonly className?: string; readonly tailles?: string; readonly prioritaire?: boolean }) {
  const p = article.photo;
  if (!p) return null;
  if (typeof p === 'string') return p in IMAGES ? <Photo nom={p as NomDImage} className={className} tailles={tailles} prioritaire={prioritaire} /> : null;
  return <img src={p.source} alt={p.alt} width={p.largeur} height={p.hauteur} loading={prioritaire ? 'eager' : 'lazy'} decoding="async" className={className} />;
}

/** Un article de `src/articles-du-site.json` mis en carte pour `<ArticleALaUne>` ou `<GrilleDArticles>` : son adresse, sa photo, sa date et son temps de lecture. */
export function enCarte(a: ArticleDuSite, tailles = '(min-width: 768px) 33vw, 100vw'): Article {
  return { vers: adresseDeLArticle(a) ?? '/', titre: a.titre, chapeau: a.chapeau, rubrique: a.rubrique ?? undefined,
    meta: `${laDate(a.date)} · ${minutesDeLecture(a)} min`, photo: a.photo ? <PhotoDArticle article={a} tailles={tailles} className="size-full object-cover" /> : undefined };
}

const COURRIEL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * L'inscription à la lettre : une adresse, un bouton. L'envoi passe par le formulaire de la plateforme (`formKey`), qui
 * le juge et le garde dans les Messages de la console, exportable : le propriétaire y retrouve chaque inscrit.
 */
export function InscriptionALaLettre({ formKey = 'lettre', titre, chapeau, bouton, merci, className }: {
  readonly formKey?: string; readonly titre: string; readonly chapeau?: string; readonly bouton: string; readonly merci: string; readonly className?: string;
}) {
  const L = libellesPour(langueCourante());
  const { etat, envoyer } = useEnvoiDuFormulaire();
  const [erreur, poserLErreur] = useState<string | null>(null);
  const soumettre = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const courriel = String(new FormData(e.currentTarget).get('courriel') ?? '').trim();
    const pourquoi = !courriel ? L.champObligatoire : courriel.length > 200 || !COURRIEL.test(courriel) ? L.courrielInvalide : null;
    poserLErreur(pourquoi);
    if (!pourquoi) void envoyer({ formKey, donnees: { courriel } });
  };
  return (
    <section data-piece="inscription-a-la-lettre" className={cn('my-14 rounded-lg border border-border/60 fondu px-6 py-10 md:my-20 md:px-12 md:py-14', className)}>
      <div className="mx-auto grid max-w-5xl items-center gap-8 md:grid-cols-[1.2fr_1fr]">
        <div className="space-y-3">
          <h2 className="titre-section">{titre}</h2>
          {chapeau ? <p className="text-pretty text-muted-foreground">{chapeau}</p> : null}
        </div>
        {etat.forme === 'envoye' ? <p role="status" className="flex items-start gap-2 text-lg"><Check className="mt-1 size-5 shrink-0 text-accent-texte" />{merci}</p> : (
          <form noValidate onSubmit={soumettre} className="space-y-2">
            <div className="flex flex-col gap-3 sm:flex-row">
              <Input name="courriel" type="email" autoComplete="email" aria-label={L.courriel} placeholder={L.courriel} aria-invalid={erreur ? true : undefined} className="rounded-bouton" />
              <Button type="submit" disabled={etat.forme === 'envoi'} className="h-11 rounded-bouton px-6">{bouton}</Button>
            </div>
            {erreur ? <p className="text-sm text-destructive">{erreur}</p> : etat.forme === 'refus' ? <p className="text-sm text-destructive">{etat.raison}</p> : null}
          </form>
        )}
      </div>
    </section>
  );
}
