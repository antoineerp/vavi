/**
 * De bout en bout, avec le VRAI atelier (VAVI_BATIR=oui) : un blog dont Claude écrit la liste, la page d'article
 * (`contenu = 'articles'`) et un premier article dans `src/articles-du-site.json` ; puis un article AJOUTÉ PAR LA PERSONNE dans la
 * console (Antoine, 22/12), l'aperçu rebâti. Avec un navigateur sur ce serveur, chaque article est pré-rendu et le site en
 * ligne le sert lisible sans JavaScript, avec son titre, son texte et ses données structurées.
 *
 * INCIDENT 22/12 (blog de Teravelo) : sur le code d'avant, une page `$id` n'était jamais pré-rendue (« prerendered » ne
 * listait que `/` et `/blog`) : l'article n'était lu par aucun assistant IA.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lesPaquetsDuGabarit, type Refus } from '@/lib/consignes';
import { derive } from '@/squelette/poser';
import { schemaDuProjet } from '@/lib/relais/le-schema-d-une-app';
import { leNavigateurDuServeur, preRendre } from '@/lib/seo/le-pre-rendu';
import { servirLeSite } from '@/lib/seo/servir-le-site';
import { construireLApp } from '@/lib/atelier/construire';
import { racineDuBuild } from '@/lib/publication/publier';
import { appelerUnOutil } from '@/lib/mcp/les-outils';
import { construireLApercu, estUnRefus, type Contexte } from '@/lib/mcp/les-gestes';
import { changerLesArticles } from '@/lib/contenus/le-contenu';
import { avecLArticle } from '@/lib/contenus/les-articles';
import { desProjetsEnMemoire } from '../aides/des-projets-en-memoire';
import { unMagasinEnMemoire } from '../aides/un-magasin-en-memoire';
import { unManifeste } from '../aides/un-manifeste';

const CHROME = "import type { ChromeProps } from '@/briques/chrome';\nexport default function Chrome({ children }: ChromeProps) { return <main>{children}</main>; }\n";
const ACCUEIL = "import { PUBLIC } from '@/lib/acces';\nexport const acces = PUBLIC;\nexport default function Accueil() { return <h1>Bonjour</h1>; }\n";
const LISTE = `import { PUBLIC } from '@/lib/acces';
import { ARTICLES } from '@/lib/articles-du-site';
import { GrilleDArticles, enCarte } from '@/briques/editorial';
export const acces = PUBLIC;
export const titre = 'Blog';
export default function Blog() { return <section><h1>Le blog</h1><GrilleDArticles articles={ARTICLES.map((a) => enCarte(a))} /></section>; }
`;
const ARTICLE = `import { PUBLIC } from '@/lib/acces';
import { useArticle, minutesDeLecture } from '@/lib/articles-du-site';
import { CorpsDArticle, EnTeteDArticle, PhotoDArticle } from '@/briques/editorial';
import { Introuvable } from '@/briques/etats';
export const acces = PUBLIC;
export const contenu = 'articles';
export default function Article() {
  const a = useArticle();
  if (!a) return <Introuvable />;
  return <article><EnTeteDArticle titre={a.titre} chapeau={a.chapeau} meta={minutesDeLecture(a) + ' min'} photo={<PhotoDArticle article={a} />} /><CorpsDArticle article={a} /></article>;
}
`;
const PREMIER = { articles: [{ id: 'premier', titre: 'Le premier article', chapeau: 'Écrit par Claude.', date: '2026-12-20', texte: 'Un paragraphe.\n\n## Un intertitre\n\n- un point' }] };

describe.runIf(process.env.VAVI_BATIR === 'oui')('les articles du blog, pré-rendus', () => {
  it('Claude pose le blog, la personne ajoute un article dans la console : chacun a sa page lisible sans JavaScript', async () => {
    const magasin = unMagasinEnMemoire();
    const c: Contexte = {
      compte: 'aaaaaaaa-0000-4000-8000-00000000000b', projets: desProjetsEnMemoire(), magasin, adresse: 'https://vavi.test',
      permis: lesPaquetsDuGabarit(readFileSync(join(__dirname, '../../squelette/gabarit/package.json'), 'utf8')), refusPrecedents: new Map<string, Refus>(),
      scellerUnSecret: () => 's', construire: construireLApp,
      async preRendre(projet, dist, m) {
        const n = await leNavigateurDuServeur(['https://x.supabase.co']);
        return n ? preRendre(n, dist, { env: { supabaseUrl: 'https://x.supabase.co', cleAnonyme: 'k'.repeat(30), schema: 's', projet },
          app: { nom: m.nom, description: m.description, langue: m.langues.principale, autres: m.langues.autres, editeur: null } }) : null;
      },
      base: { rpc: async (f: string, a: Record<string, unknown>) => ({ data: f === 'create_app_schema' ? schemaDuProjet(String(a.project_id)) : null, error: null }) },
    };
    const jouer = async (nom: string, args: Record<string, unknown>) => {
      const r = await appelerUnOutil(c, nom, args);
      if (!r.connu || 'invalide' in r || 'refuse' in r.rendu) throw new Error(`${nom} : ${JSON.stringify(r)}`);
      return r.rendu as Record<string, unknown>;
    };
    const p = await jouer('create_project', { app_json: JSON.parse(derive('app.json', unManifeste({ nature: 'site', nom: 'Carnet' }))) });
    const id = String(p.project);
    const ch = await jouer('ouvrir_chantier', { project: id, intention: 'un blog' });
    const w = { project: id, work_session: ch.work_session };
    const ecrit = await jouer('apply_changes', { ...w, why: 'le blog', changes: [
      { path: 'src/Chrome.tsx', content: CHROME }, { path: 'src/pages/index.tsx', content: ACCUEIL }, { path: 'src/pages/blog.tsx', content: LISTE },
      { path: 'src/pages/blog/$id.tsx', content: ARTICLE }, { path: 'src/articles-du-site.json', content: JSON.stringify(PREMIER) }] });
    const b = ecrit.build as Record<string, unknown>;
    expect(b.green).toBe(true);
    await jouer('publish', w);

    // La personne ajoute un article dans la console, sans Claude : une version, l'aperçu rebâti.
    let empreinte = '';
    const r = await changerLesArticles({ compte: c.compte, projets: c.projets, construire: async (x) => {
      const y = await construireLApercu(c, { project: x });
      if (estUnRefus(y)) return { vert: false, detail: y.fait };
      empreinte = String(y.fingerprint);
      return { vert: true };
    } }, id, (avant) => avecLArticle(avant, { titre: 'Écrit dans la console', chapeau: 'Par la personne.', date: '2026-12-22', texte: 'Son texte, avec **du gras** et [les tarifs](/tarifs).' }), 'article ajouté dans la console');
    expect(r).toMatchObject({ change: true, apercu: 'a_jour' });
    const f = await c.projets.fichiers(c.compte, id);
    expect(f.lu && JSON.parse(f.valeur.get('src/articles-du-site.json')!).articles.map((a: { id: string }) => a.id)).toEqual(['ecrit-dans-la-console', 'premier']);

        if (b.prerendered && typeof b.prerendered === 'object') {
      expect((b.prerendered as { pages: string[] }).pages).toEqual(expect.arrayContaining(['/', '/blog', '/blog/premier']));
      const env = { supabaseUrl: 'https://x', cleAnonyme: 'k', schema: 's', base: `/s/${id}/`, projet: id };
      const servir = (segments: string[]) => servirLeSite(magasin, racineDuBuild(id, empreinte), segments, env, 'en_ligne', `https://vavi.test/s/${id}`).then((s) => s.corps.toString());
      const page = await servir(['blog', 'ecrit-dans-la-console']);
      expect(page).toMatch(/<h1[^>]*>Écrit dans la console<\/h1>/);
      expect(page).toContain('<strong>du gras</strong>');
      expect(page).toContain('"@type":"BlogPosting"');
      expect(page).toContain('<title>Écrit dans la console · Carnet</title>');
      expect(await servir(['blog'])).toContain('Écrit dans la console');
      expect(await servir(['sitemap.xml'])).toContain(`/s/${id}/blog/ecrit-dans-la-console`);
    } else {
      console.warn('[essai] aucun navigateur sur ce serveur : le pré-rendu des articles n’est pas vérifié ici');
    }
  }, 900_000);
});
