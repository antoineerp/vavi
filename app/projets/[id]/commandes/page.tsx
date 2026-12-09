/**
 * /projets/<id>/commandes — « Commandes » (Antoine, 07/12 : le client du freelance suit seul les commandes de sa boutique).
 * Les commandes de l'app qui vend, les plus récentes d'abord, filtrées par état : l'acheteur, les articles, le montant,
 * la facture ; « Marquer expédiée » (avec une note de suivi envoyée à l'acheteur), « Marquer livrée », « Annuler la
 * commande », les gestes que la table `commande` déclare (`lib/backend/app/la-commande.ts`). Sert aussi l'espace du client,
 * à qui a le droit `commandes`.
 *
 * Ce qu'il remplace : rien ; la console ne montrait pas les commandes (elles ne se géraient que dans l'app, avec un
 * compte de gérant).
 */
import { notFound } from 'next/navigation';
import { leProjet, ERREURS } from '../le-projet';
import { leManifesteStocke } from '@/lib/projets/l-arbre-d-un-projet';
import { laCommande, TABLE_DE_LA_COMMANDE, TRANSITION_DU_PAIEMENT } from '@/lib/backend/app/la-commande';
import { schemaDuProjet } from '@/lib/relais/le-schema-d-une-app';
import { donneesSurSupabase, type Ligne } from '@/lib/donnees/sur-supabase';
import { faireUnGeste, masquerOuRemontrerUnAvis, rembourser } from './gestes';
import { ceQuiResteARembourser, ETATS_REMBOURSABLES } from '@/lib/vente/le-remboursement';

export const dynamic = 'force-dynamic';

const MOTS = {
  fr: {
    titre: 'Commandes', explication: 'Les commandes de la boutique, les plus récentes d’abord. Quand vous marquez une commande expédiée, livrée ou annulée, l’acheteur est prévenu par courriel ; une note (le numéro de suivi, par exemple) part avec.',
    toutes: 'Toutes', aucune: 'Aucune commande pour l’instant.', aucuneIci: 'Aucune commande dans cet état.', note: 'Note pour l’acheteur (facultatif : numéro de suivi…)',
    total: 'Total', livraison: 'dont livraison', facture: 'Facture', retrait: 'Retrait sur place', expedition: 'Livraison', facturation: 'Facturation', sansNom: 'Acheteur sans nom',
    fait: 'C’est fait.', averti: 'C’est fait ; l’acheteur est prévenu par courriel.', refuse: 'Ce geste n’a pas pu se faire :', plus: (n: number) => `Les ${n} plus récentes sont affichées.`,
    paiements: 'Les virements vers votre banque se voient dans votre tableau de bord Stripe. Un remboursement fait directement dans Stripe n’apparaît pas ici : faites-les depuis cet écran.',
    rembourser: 'Rembourser', montant: (r: string) => `Montant (vide : tout le reste, ${r})`, motif: 'Un mot pour l’acheteur (facultatif)',
    restock: 'Remettre les articles en stock (remboursement du reste entier)', rembourse: 'Remboursé', rembourseOk: 'Le remboursement est fait.', rembourseAverti: 'Le remboursement est fait ; l’acheteur est prévenu par courriel.',
    avis: 'Avis de l’acheteur', masque: 'masqué', masquer: 'Masquer', remontrer: 'Remontrer', motifDuMasque: 'Motif (obligatoire : propos injurieux, hors sujet…)',
    avisMasque: 'L’avis est masqué ; le site dit combien d’avis la boutique a masqués.', avisRemontre: 'L’avis est de nouveau publié.',
  },
  en: {
    titre: 'Orders', explication: 'The shop’s orders, most recent first. When you mark an order shipped, delivered or cancelled, the buyer is told by email; a note (the tracking number, say) goes with it.',
    toutes: 'All', aucune: 'No order yet.', aucuneIci: 'No order in this state.', note: 'Note for the buyer (optional: tracking number…)',
    total: 'Total', livraison: 'incl. delivery', facture: 'Invoice', retrait: 'Pickup', expedition: 'Delivery', facturation: 'Billing', sansNom: 'Unnamed buyer',
    fait: 'Done.', averti: 'Done; the buyer is told by email.', refuse: 'This could not be done:', plus: (n: number) => `The ${n} most recent are shown.`,
    paiements: 'Payouts to your bank are in your Stripe dashboard. A refund made directly in Stripe does not show here: make them from this screen.',
    rembourser: 'Refund', montant: (r: string) => `Amount (empty: the whole rest, ${r})`, motif: 'A word for the buyer (optional)',
    restock: 'Put the items back in stock (refund of the whole rest)', rembourse: 'Refunded', rembourseOk: 'The refund is done.', rembourseAverti: 'The refund is done; the buyer is told by email.',
    avis: 'Buyer’s review', masque: 'hidden', masquer: 'Hide', remontrer: 'Show again', motifDuMasque: 'Reason (required: abusive, off-topic…)',
    avisMasque: 'The review is hidden; the site says how many reviews the shop has hidden.', avisRemontre: 'The review is published again.',
  },
} as const;

const AFFICHEES = 200;

/** PURE — les avis que l'acheteur a déposés sur la commande (`lib/vente/les-avis.ts`), relus. */
const lesAvisDeposes = (v: unknown): { table: string; id: string; ligne: string; note: number; texte: string; masque: string | null }[] => {
  const avis = v && typeof v === 'object' ? (v as { avis?: unknown }).avis : null;
  return (Array.isArray(avis) ? avis as Record<string, unknown>[] : [])
    .filter((a) => typeof a.table === 'string' && typeof a.id === 'string' && typeof a.note === 'number')
    .map((a) => ({ table: String(a.table), id: String(a.id), ligne: String(a.ligne ?? ''), note: Math.max(1, Math.min(5, Math.round(a.note as number))), texte: String(a.texte ?? ''),
      masque: a.masque && typeof a.masque === 'object' ? String((a.masque as { motif?: unknown }).motif ?? '') : null }));
};

/** PURE — un montant en centimes, dans la devise de la commande ; `null` : « — ». */
const leMontant = (centimes: unknown, devise: unknown, langue: 'fr' | 'en'): string => {
  if (typeof centimes !== 'number') return '—';
  try { return (centimes / 100).toLocaleString(langue === 'fr' ? 'fr-FR' : 'en-GB', { style: 'currency', currency: typeof devise === 'string' && devise ? devise.toUpperCase() : 'EUR' }); }
  catch { return `${(centimes / 100).toFixed(2)} ${typeof devise === 'string' ? devise.toUpperCase() : ''}`; }
};

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const q = await searchParams;
  const { c, t, date } = await leProjet(id, 'commandes', { droit: 'commandes' });
  const m = MOTS[c.langue];
  const f = await c.projets.fichiers(c.compte, id);
  const man = f.lu ? leManifesteStocke(f.valeur.get('app.json')) : null;
  const table = man?.lu ? laCommande(man.manifeste) : null;
  const schema = schemaDuProjet(id);
  if (!table || !schema) notFound();
  const cycle = table.cycle!;
  const lues = await donneesSurSupabase(c.base).lire(schema, TABLE_DE_LA_COMMANDE, { limite: AFFICHEES });
  const toutes: readonly Ligne[] = lues.lu ? lues.valeur.lignes : [];
  const etat = q.etat && cycle.etats.includes(q.etat) ? q.etat : null;
  const vues = etat ? toutes.filter((x) => x.etat === etat) : toutes;
  const libelle = (e: unknown) => (typeof e === 'string' ? cycle.libelles?.[e] ?? e : '');
  const message = q.fait === 'averti' ? m.averti : q.fait === 'fait' ? m.fait : q.fait === 'rembourse-averti' ? m.rembourseAverti : q.fait === 'rembourse' ? m.rembourseOk
    : q.fait === 'avis-masque' ? m.avisMasque : q.fait === 'avis-remontre' ? m.avisRemontre
    : q.erreur === 'geste' ? `${m.refuse} ${q.detail ?? ''}` : q.erreur ? `${t.erreur} ${ERREURS[q.erreur]?.[c.langue] ?? q.erreur}` : null;
  return (
    <main className="console">
      <h1>{m.titre}</h1>
      <p className="attenue">{m.explication}</p>
      {message && <div className="carte" role={q.erreur ? 'alert' : 'status'}>{message}</div>}
      {!lues.lu ? <p role="alert">{t.erreur} {lues.pourquoi}</p> : toutes.length === 0 ? <div className="carte"><p className="attenue">{m.aucune}</p></div> : (
        <>
          <nav className="ligne" aria-label={m.titre} style={{ margin: '1rem 0', flexWrap: 'wrap' }}>
            <a href="?" className={`bouton petit${etat ? ' discret' : ''}`} aria-current={etat ? undefined : 'page'}>{m.toutes} ({toutes.length})</a>
            {cycle.etats.map((e) => (
              <a key={e} href={`?etat=${e}`} className={`bouton petit${e === etat ? '' : ' discret'}`} aria-current={e === etat ? 'page' : undefined}>{libelle(e)} ({toutes.filter((x) => x.etat === e).length})</a>
            ))}
          </nav>
          {vues.length === 0 ? <div className="carte"><p className="attenue">{m.aucuneIci}</p></div> : (
            <ul className="liste carte">
              {vues.map((x) => {
                const lignes = Array.isArray(x.vente_lignes) ? (x.vente_lignes as { libelle?: string; quantite?: number }[]) : [];
                const facture = (x.vente_facture ?? null) as { numero?: string } | null;
                const enLigne = (o: unknown): string => (o && typeof o === 'object' && !Array.isArray(o)
                  ? ['line1', 'line2', 'postal_code', 'city', 'country'].map((k) => (o as Record<string, unknown>)[k]).filter((v): v is string => typeof v === 'string' && v !== '').join(', ') : '');
                const adresse = enLigne(x.vente_adresse);
                const facturation = enLigne((x.vente_adresse as { facturation?: unknown } | null)?.facturation);
                const gestes = (cycle.transitions ?? []).filter((g) => g.nom !== TRANSITION_DU_PAIEMENT && g.de.includes(String(x.etat)));
                const { deja, reste } = ceQuiResteARembourser(x);
                const remboursable = (!c.espace || (c.droits as readonly string[]).includes('paiements')) && ETATS_REMBOURSABLES.includes(String(x.etat)) && typeof x.vente_session === 'string' && reste > 0;
                return (
                  <li key={String(x.id)} style={{ display: 'block' }}>
                    <div className="ligne" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                      <span><strong>{typeof x.vente_nom === 'string' && x.vente_nom ? x.vente_nom : m.sansNom}</strong>{typeof x.vente_courriel === 'string' ? <span className="attenue"> · {x.vente_courriel}</span> : null}{typeof (x.vente_adresse as { telephone?: unknown } | null)?.telephone === 'string' ? <span className="attenue"> · {String((x.vente_adresse as { telephone: string }).telephone)}</span> : null}
                        <span className="attenue"> · {typeof x.created_at === 'string' ? date(x.created_at) : ''}{facture?.numero ? ` · ${m.facture} ${facture.numero}` : ''}</span></span>
                      <span className={`etat${x.etat === 'payee' ? ' ambre' : x.etat === 'livree' || x.etat === 'expediee' ? ' vert' : x.etat === 'annulee' ? ' rouge' : ''}`}>{libelle(x.etat)}</span>
                    </div>
                    <p style={{ margin: '0.4rem 0' }}>{lignes.map((l) => `${l.quantite ?? 1} × ${l.libelle ?? ''}`).join(' · ')}</p>
                    <p className="attenue" style={{ margin: '0.2rem 0' }}>
                      {m.total} : <strong>{leMontant(x.vente_montant_centimes, x.vente_devise, c.langue)}</strong>
                      {typeof x.vente_livraison_centimes === 'number' && x.vente_livraison_centimes > 0 ? ` (${m.livraison} ${leMontant(x.vente_livraison_centimes, x.vente_devise, c.langue)})` : ''}
                      {x.vente_mode === 'retrait' ? ` · ${m.retrait}` : adresse ? ` · ${m.expedition} : ${adresse}` : ''}
                      {facturation ? ` · ${m.facturation} : ${facturation}` : ''}
                      {deja > 0 ? <> · <span className="etat rouge">{m.rembourse} {leMontant(deja, x.vente_devise, c.langue)}</span></> : null}
                    </p>
                    {lesAvisDeposes(x.vente_avis).map((a) => (
                      <div key={`${a.table}:${a.id}`} style={{ margin: '0.4rem 0', paddingLeft: '0.75rem', borderLeft: '3px solid var(--bordure, #ddd)' }}>
                        <p style={{ margin: 0 }}><span aria-label={`${a.note} / 5`}>{'★'.repeat(a.note)}{'☆'.repeat(5 - a.note)}</span> <span className="attenue">{m.avis} · {a.ligne}</span>
                          {a.masque ? <> · <span className="etat rouge">{m.masque} : {a.masque}</span></> : null}</p>
                        {a.texte ? <p style={{ margin: '0.2rem 0', whiteSpace: 'pre-line' }}>{a.texte}</p> : null}
                        <form action={masquerOuRemontrerUnAvis.bind(null, id, String(x.id), a.table, a.id)} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                          {a.masque ? <button type="submit" className="discret">{m.remontrer}</button> : (
                            <details><summary>{m.masquer}</summary>
                              <label>{m.motifDuMasque}<input name="motif" required minLength={3} maxLength={300} style={{ width: '100%' }} /></label>
                              <button type="submit">{m.masquer}</button>
                            </details>
                          )}
                        </form>
                      </div>
                    ))}
                    {remboursable && (
                      <details style={{ marginTop: '0.4rem' }}>
                        <summary>{m.rembourser}</summary>
                        <form action={rembourser.bind(null, id, String(x.id))} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'flex-end', marginTop: '0.4rem' }}>
                          <label style={{ flex: '0 1 14rem' }}>{m.montant(leMontant(reste, x.vente_devise, c.langue))}<input name="montant" inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" style={{ width: '100%' }} /></label>
                          <label style={{ flex: '1 1 16rem' }}>{m.motif}<input name="motif" maxLength={500} style={{ width: '100%' }} /></label>
                          <label className="ligne" style={{ gap: '0.4rem' }}><input type="checkbox" name="restock" value="oui" />{m.restock}</label>
                          <button type="submit">{m.rembourser}</button>
                        </form>
                      </details>
                    )}
                    {gestes.length > 0 && (
                      <form action={faireUnGeste.bind(null, id, String(x.id), gestes[0]!.nom)} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'flex-end', marginTop: '0.4rem' }}>
                        <label style={{ flex: '1 1 16rem' }}>{m.note}<input name="note" maxLength={500} style={{ width: '100%' }} /></label>
                        {gestes.map((g, i) => <button key={g.nom} type="submit" className={i === 0 ? undefined : 'discret'} formAction={i === 0 ? undefined : faireUnGeste.bind(null, id, String(x.id), g.nom)}>{g.libelle}</button>)}
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {toutes.length >= AFFICHEES && <p className="attenue">{m.plus(AFFICHEES)}</p>}
        </>
      )}
      {!c.espace && <p className="attenue">{m.paiements}</p>}
    </main>
  );
}
