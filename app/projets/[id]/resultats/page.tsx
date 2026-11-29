/**
 * /projets/<id>/resultats — « Résultats » (Antoine, 29/11 : suivre les retombées des actions marketing et commerciales).
 * Sur 7, 30 ou 90 jours, comparés à la période d'avant : l'entonnoir visites → messages → ventes, les campagnes, le
 * démarchage des agents, le coût de leur IA ce mois-ci, les indicateurs d'app.json ; le lien de campagne à fabriquer ; le
 * bilan du lundi, voulu ou non. Tout est relu en base (`lib/resultats`) ; ce qui ne se calcule pas se dit « — ».
 *
 * Ce qu'il remplace : rien ; visites, messages et paiements étaient trois écrans qui ne se reliaient pas.
 */
import Link from 'next/link';
import { leProjet, ERREURS } from '../le-projet';
import { leManifesteStocke } from '@/lib/projets/l-arbre-d-un-projet';
import { leLienDeCampagne, lesResultats } from '@/lib/resultats/les-resultats';
import { lesDonneesDesResultats, lesIndicateursCalcules } from '@/lib/resultats/sur-supabase';
import { poserLeBilan } from './gestes';

export const dynamic = 'force-dynamic';
const PERIODES = [7, 30, 90] as const;

const MOTS = {
  fr: {
    titre: 'Résultats', explication: 'Ce que vos actions rapportent : des visites aux messages, des messages aux ventes. Seul le site en ligne compte, sans cookie ; chaque chiffre est relu dans la base.',
    jours: 'jours', visites: 'Visites', messages: 'Messages reçus', ventes: 'Ventes', avant: (j: number) => `par rapport aux ${j} jours d’avant`,
    entonnoir: 'De la visite à la vente', contact: 'des visites écrivent', vente: 'des messages deviennent une vente',
    campagnes: 'Campagnes', sansCampagne: 'Aucune visite venue d’un lien de campagne. Fabriquez-en un ci-dessous pour chaque action (courriel, affiche, publication) et comparez-les ici.',
    demarchage: 'Démarchage des agents', prepares: 'préparés', envoyes: 'envoyés', ecartes: 'écartés', attente: 'à valider', desinscrits: 'désinscriptions',
    cout: 'Coût de l’IA des agents ce mois-ci', parVente: 'par vente ce mois-ci', estimation: 'Estimation au prix public d’Anthropic, en dollars ; la facture réelle arrive chez Anthropic.',
    indicateurs: 'Les indicateurs de l’app', sansIndicateur: 'L’app ne déclare pas d’indicateur. Demandez à Claude : « ajoute un indicateur des prospects par étape ».',
    lien: 'Fabriquer un lien de campagne', lienAide: 'Mettez ce lien dans un courriel, une publication ou un QR code : chaque visite qu’il amène est comptée sous le nom de la campagne.',
    adresse: 'Adresse de la page', source: 'Source (linkedin, newsletter, affiche…)', support: 'Support (courriel, social, print…) — facultatif', campagne: 'Nom de la campagne',
    fabriquer: 'Fabriquer le lien', lienFaux: { adresse: 'L’adresse doit commencer par https://', campagne: 'Donnez une source et un nom de campagne.' } as Record<string, string>,
    bilan: 'Le bilan du lundi', bilanOui: 'Chaque lundi matin, vous recevez par courriel le résumé de la semaine (seulement s’il s’est passé quelque chose).', bilanNon: 'Le bilan du lundi est désactivé.',
    activer: 'Recevoir le bilan', desactiver: 'Ne plus le recevoir',
  },
  en: {
    titre: 'Results', explication: 'What your actions bring: from visits to messages, from messages to sales. Only the online site counts, without cookies; every figure is read from the database.',
    jours: 'days', visites: 'Visits', messages: 'Messages received', ventes: 'Sales', avant: (j: number) => `vs the previous ${j} days`,
    entonnoir: 'From visit to sale', contact: 'of visits write', vente: 'of messages turn into a sale',
    campagnes: 'Campaigns', sansCampagne: 'No visit came from a campaign link. Make one below for each action (email, poster, post) and compare them here.',
    demarchage: 'Agents’ outreach', prepares: 'prepared', envoyes: 'sent', ecartes: 'set aside', attente: 'to approve', desinscrits: 'unsubscribes',
    cout: 'AI cost of the agents this month', parVente: 'per sale this month', estimation: 'Estimate at Anthropic’s public price, in dollars; the real bill comes from Anthropic.',
    indicateurs: 'The app’s indicators', sansIndicateur: 'The app declares no indicator. Ask Claude: “add an indicator of prospects by stage”.',
    lien: 'Make a campaign link', lienAide: 'Put this link in an email, a post or a QR code: each visit it brings is counted under the campaign name.',
    adresse: 'Page address', source: 'Source (linkedin, newsletter, poster…)', support: 'Medium (email, social, print…) — optional', campagne: 'Campaign name',
    fabriquer: 'Make the link', lienFaux: { adresse: 'The address must start with https://', campagne: 'Give a source and a campaign name.' } as Record<string, string>,
    bilan: 'The Monday report', bilanOui: 'Every Monday morning, you receive the summary of the week by email (only if something happened).', bilanNon: 'The Monday report is off.',
    activer: 'Receive the report', desactiver: 'Stop receiving it',
  },
} as const;

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const q = await searchParams;
  const jours = PERIODES.find((x) => String(x) === q.jours) ?? 30;
  const { c, t } = await leProjet(id, 'resultats');
  const m = MOTS[c.langue];
  const l = c.langue;
  const fmt = (n: number) => n.toLocaleString(l === 'fr' ? 'fr-FR' : 'en-US');
  const [d, ind, f, reglage] = await Promise.all([
    lesDonneesDesResultats(c.base, id, jours), lesIndicateursCalcules(c.base, id), c.projets.fichiers(c.compte, id),
    c.base.from('vavi_resultats_reglages').select('bilan').eq('projet', id).maybeSingle<{ bilan: boolean }>(),
  ]);
  const man = f.lu ? leManifesteStocke(f.valeur.get('app.json')) : null;
  const declares = man?.lu ? man.manifeste.indicateurs : [];
  const r = d.lu ? lesResultats(d.valeur) : null;
  const bilan = reglage.data?.bilan ?? true;
  const lien = q.campagne !== undefined ? leLienDeCampagne(q.adresse ?? '', q.source ?? '', q.support ?? '', q.campagne ?? '') : null;
  const ecart = (x: number | null) => (x === null ? null : <span className="attenue">{x > 0 ? '+' : ''}{x} % {m.avant(jours)}</span>);
  const pc = (x: number | null) => (x === null ? '—' : `${x.toLocaleString(l === 'fr' ? 'fr-FR' : 'en-US')} %`);
  const dollars = (x: number | null) => (x === null ? '—' : x.toLocaleString(l === 'fr' ? 'fr-FR' : 'en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: x < 1 ? 3 : 2 }));
  return (
    <main className="console">
      <h1>{m.titre}</h1>
      <p className="attenue">{m.explication}</p>
      {q.erreur && <div className="carte" role="alert">{t.erreur} {ERREURS[q.erreur]?.[l] ?? q.erreur}</div>}
      <div className="ligne">{PERIODES.map((x) => <Link key={x} className={`bouton ${x === jours ? '' : 'discret'}`} href={`/projets/${id}/resultats?jours=${x}`}>{x} {m.jours}</Link>)}</div>
      {!r ? <p role="alert">{t.erreur} {d.lu ? '' : d.pourquoi}</p> : (
        <>
          <div className="chiffres" style={{ marginTop: '1rem' }}>
            <div className="carte"><span className="attenue">{m.visites}</span><strong>{fmt(r.visites)}</strong>{ecart(r.ecarts.visites)}</div>
            <div className="carte"><span className="attenue">{m.messages}</span><strong>{fmt(r.messages)}</strong>{ecart(r.ecarts.messages)}</div>
            <div className="carte"><span className="attenue">{m.ventes}</span><strong>{fmt(r.nombreDeVentes)}</strong>
              {r.ventes.map((v) => <span key={v.devise} className="attenue">{(v.centimes / 100).toLocaleString(l === 'fr' ? 'fr-FR' : 'en-US', { style: 'currency', currency: v.devise })}</span>)}
              {ecart(r.ecarts.ventes)}</div>
          </div>

          <section className="carte">
            <h2>{m.entonnoir}</h2>
            <ul className="liste">
              {([[m.visites, r.visites, null], [m.messages, r.messages, `${pc(r.tauxDeContact)} ${m.contact}`], [m.ventes, r.nombreDeVentes, `${pc(r.tauxDeVente)} ${m.vente}`]] as const).map(([nom, n, dit]) => (
                <li key={nom} style={{ display: 'grid', gridTemplateColumns: 'minmax(9rem, 1fr) 2fr auto', gap: '0.75rem' }}>
                  <span>{nom}</span>
                  <span aria-hidden style={{ background: 'var(--accent-doux)', borderRadius: 4, height: 10, alignSelf: 'center', width: `${r.visites > 0 ? Math.max(2, Math.round((n / r.visites) * 100)) : 2}%` }} />
                  <span className="attenue">{fmt(n)}{dit ? ` · ${dit}` : ''}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="carte">
            <h2>{m.campagnes}</h2>
            {r.campagnes.length === 0 ? <p className="attenue">{m.sansCampagne}</p>
              : <ul className="liste">{r.campagnes.map((x) => <li key={x.campagne}><span className="mono">{x.campagne}</span><span className="attenue">{fmt(x.visites)}</span></li>)}</ul>}
          </section>

          <section className="carte">
            <h2>{m.demarchage}</h2>
            <p>{fmt(r.demarchage.prepares)} {m.prepares} · {fmt(r.demarchage.envoyes)} {m.envoyes} · {fmt(r.demarchage.ecartes)} {m.ecartes} · {fmt(r.demarchage.desinscrits)} {m.desinscrits}</p>
            {r.demarchage.attente > 0 && <p><Link href={`/projets/${id}/a-valider`}>{fmt(r.demarchage.attente)} {m.attente}</Link></p>}
            <p><strong>{m.cout}</strong> : {dollars(r.coutDuMois)} · {dollars(r.coutParVente)} {m.parVente}</p>
            <p className="attenue">{m.estimation}</p>
          </section>
        </>
      )}

      <section className="carte">
        <h2>{m.indicateurs}</h2>
        {!ind.lu ? <p role="alert">{t.erreur} {ind.pourquoi}</p> : !ind.valeur || declares.length === 0 ? <p className="attenue">{m.sansIndicateur}</p> : (
          <ul className="liste">
            {declares.map((i) => {
              const v = ind.valeur![i.nom];
              return (
                <li key={i.nom} style={{ display: 'block' }}>
                  <strong>{i.libelle}</strong>{' '}
                  {Array.isArray(v) ? (
                    <span className="attenue">{v.map((x) => { const o = x as { libelle?: unknown; cle?: unknown; valeur?: unknown }; return `${String(o.libelle ?? o.cle ?? '')} : ${o.valeur === null || o.valeur === undefined ? '—' : String(o.valeur)}`; }).join(' · ')}</span>
                  ) : <span>{v === null || v === undefined ? '—' : typeof v === 'number' ? fmt(v) : String(v)}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="carte">
        <h2>{m.lien}</h2>
        <p className="attenue">{m.lienAide}</p>
        <form method="get" action={`/projets/${id}/resultats`} autoComplete="off" style={{ display: 'grid', gap: '0.5rem' }}>
          <input type="hidden" name="jours" value={jours} />
          <label>{m.adresse}<input name="adresse" type="url" required maxLength={500} defaultValue={q.adresse ?? ''} placeholder="https://" style={{ width: '100%' }} /></label>
          <label>{m.source}<input name="source" required maxLength={60} defaultValue={q.source ?? ''} style={{ width: '100%' }} /></label>
          <label>{m.support}<input name="support" maxLength={60} defaultValue={q.support ?? ''} style={{ width: '100%' }} /></label>
          <label>{m.campagne}<input name="campagne" required maxLength={60} defaultValue={q.campagne ?? ''} style={{ width: '100%' }} /></label>
          <span><button type="submit">{m.fabriquer}</button></span>
        </form>
        {lien && (lien.lu ? <input readOnly value={lien.lien} aria-label={m.lien} style={{ width: '100%', marginTop: '0.75rem' }} className="mono" /> : <p role="alert">{m.lienFaux[lien.pourquoi]}</p>)}
      </section>

      <section className="carte">
        <h2>{m.bilan}</h2>
        <p>{bilan ? m.bilanOui : m.bilanNon}</p>
        <form action={poserLeBilan.bind(null, id, !bilan)}><button type="submit" className={bilan ? 'discret' : undefined}>{bilan ? m.desactiver : m.activer}</button></form>
      </section>
    </main>
  );
}
