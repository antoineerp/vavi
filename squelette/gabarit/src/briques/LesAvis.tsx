/**
 * Les avis d'acheteurs vérifiés d'un article (`vente.avis` dans app.json) : seuls les acheteurs d'une commande payée en
 * déposent, par le lien que la plateforme leur écrit ; la plateforme les lit en base et les rend ici. Aucun avis : rien ne
 * s'affiche (jamais d'avis d'exemple, jamais d'avis inventé). `table` et `id` : la ligne vendue, comme `<AjouterAuPanier>` ;
 * une variante achetée note son article. `className` : les classes du bloc, à l'allure du site.
 */
import { useQuery } from '@tanstack/react-query';
import { APP } from '../lib/app';
import { langueCourante } from '../lib/langue';
import { libellesPour } from '../lib/libelles';
import { appelerLaPlateforme } from '../lib/plateforme';

interface AvisPublie { readonly note: number; readonly texte: string; readonly nom: string; readonly le: string; readonly achat: string }
interface LesAvisLus { readonly nombre: number; readonly moyenne: number | null; readonly masques: number; readonly avis: readonly AvisPublie[] }

const remplir = (t: string, v: Record<string, string | number>): string => t.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));

function Etoiles({ note, taille = 'text-base' }: { readonly note: number; readonly taille?: string }) {
  const L = libellesPour(langueCourante());
  const pleines = Math.round(note);
  return (
    <span className={`${taille} tracking-wider`} role="img" aria-label={remplir(L.noteSurCinq, { note: String(note).replace('.', langueCourante() === 'en' ? '.' : ',') })}>
      <span aria-hidden="true" className="text-accent-texte">{'★'.repeat(pleines)}</span>
      <span aria-hidden="true" className="opacity-25">{'★'.repeat(5 - pleines)}</span>
    </span>
  );
}

export function LesAvis({ table, id, className }: { readonly table: string; readonly id: string; readonly className?: string }) {
  const L = libellesPour(langueCourante());
  const langue = langueCourante();
  const lus = useQuery({
    queryKey: ['avis', table, id],
    enabled: APP.vente?.avis === true && Boolean(id),
    queryFn: async () => {
      const r = await appelerLaPlateforme<LesAvisLus>('pay/<projet>/avis', { table, id });
      return r.forme === 'donnee' ? r.donnee : null;
    },
  });
  const d = lus.data;
  if (!d || d.nombre === 0 || d.moyenne === null) return null;
  return (
    <section data-avis className={className ?? 'space-y-6'} aria-labelledby={`avis-${id}`}>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 id={`avis-${id}`} className="text-xl font-semibold">{L.avisVerifies}</h2>
        <span className="flex items-baseline gap-2">
          <Etoiles note={d.moyenne} taille="text-lg" />
          <span className="tabular-nums font-medium">{d.moyenne.toLocaleString(langue)}</span>
          <span className="text-sm text-sur-fond-attenue">{remplir(L.nombreDAvis, { n: d.nombre })}</span>
        </span>
      </div>
      <ul className="space-y-5">
        {d.avis.map((a, i) => (
          <li key={i} className="space-y-1.5 border-t border-bordure pt-4">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <Etoiles note={a.note} />
              <span className="font-medium">{a.nom}</span>
              <span className="text-sm text-sur-fond-attenue">{a.le ? new Date(a.le).toLocaleDateString(langue) : ''}</span>
            </div>
            {a.texte ? <p className="whitespace-pre-line">{a.texte}</p> : null}
            <p className="text-xs text-sur-fond-attenue">{L.achatVerifie}{a.achat ? ` · ${a.achat}` : ''}</p>
          </li>
        ))}
      </ul>
      {d.masques > 0 ? <p className="text-xs text-sur-fond-attenue">{remplir(L.avisMasques, { n: d.masques })}</p> : null}
    </section>
  );
}
