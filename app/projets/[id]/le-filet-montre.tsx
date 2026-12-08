/**
 * LE FILET AVANT « PUBLIER » (08/12), tel que la personne le lit : ce qui marchait sur le site en ligne et marche
 * encore, ou non, sur l'aperçu qu'elle s'apprête à publier (`lib/parcours/le-filet.ts`). Rien ne bloque.
 */
import type { Filet } from '@/lib/parcours/le-filet';
import { leFiletTient } from '@/lib/parcours/le-filet';

export function LeFiletMontre({ filet, fr, detail, date }: { filet: Filet; fr: boolean; detail?: boolean; date: (iso: string) => string }) {
  const tient = leFiletTient(filet);
  const n = filet.marchaient;
  return (
    <div data-filet={tient ? 'tient' : 'casse'} style={{ margin: '0 0 0.75rem' }}>
      <p style={{ margin: 0 }}>
        <span className={`etat ${tient ? 'vert' : 'rouge'}`}>{fr ? 'Depuis le site en ligne' : 'Since the online site'}</span>{' '}
        {n === 0 ? (fr ? 'aucun parcours ne passait sur le site en ligne : rien à comparer.' : 'no journey passed on the online site: nothing to compare.')
          : tient ? (fr ? `les ${n} parcours qui marchaient en ligne marchent encore sur cet aperçu.` : `the ${n} journeys that worked online still work on this preview.`)
          : (fr ? `${filet.marchentEncore} des ${n} parcours qui marchaient en ligne marchent encore sur cet aperçu.` : `${filet.marchentEncore} of the ${n} journeys that worked online still work on this preview.`)}
      </p>
      {!tient && (
        <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.1rem' }}>
          {filet.casses.map((x) => (
            <li key={`c-${x.role ?? ''}-${x.nom}`}><strong>{x.nom}</strong> {fr ? 'ne marche plus' : 'no longer works'}
              {detail && x.arret ? <span className="attenue"> — {fr ? `étape ${x.arret.n}` : `step ${x.arret.n}`} : {x.arret.etape}. {x.arret.pourquoi}</span> : null}</li>
          ))}
          {filet.disparus.map((x) => <li key={`d-${x}`}><strong>{x}</strong> {fr ? 'n’est plus vérifié (la page ou le parcours a été retiré)' : 'is no longer checked (the page or the journey was removed)'}</li>)}
          {filet.nonRejoues.map((x) => <li key={`n-${x}`}><strong>{x}</strong> {fr ? 'n’a pas pu être rejoué cette fois : rejouez la recette' : 'could not be replayed this time: replay the tests'}</li>)}
          {filet.gestesPerdus.map((x) => <li key={`g-${x}`}>{fr ? 'Ce geste était prouvé en ligne et ne l’est plus :' : 'This action was proven online and no longer is:'} <code>{x}</code></li>)}
        </ul>
      )}
      {detail && <p className="attenue" style={{ margin: '0.4rem 0 0', fontSize: '0.85rem' }}>{fr ? `Le site en ligne a été vérifié le ${date(filet.enLigne.le)}. Rien n’empêche de publier : c’est vous qui décidez.` : `The online site was checked on ${date(filet.enLigne.le)}. Nothing prevents publishing: you decide.`}</p>}
    </div>
  );
}
