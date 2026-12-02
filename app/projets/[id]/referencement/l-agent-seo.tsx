/**
 * « Référencement » → l'agent SEO du site (`lib/veille-seo`) : ce qu'il a vu la semaine, l'historique, et ses propositions
 * à appliquer ou écarter. Composant serveur : les gestes sont ceux de `../contenu/gestes`.
 */
import type { Releve } from '@/lib/veille-seo/le-releve';
import { lesEcarts } from '@/lib/veille-seo/le-releve';
import { laPhrasePourClaude } from '@/lib/veille-seo/les-propositions';
import type { PropositionGardee, ReleveGarde } from '@/lib/veille-seo/sur-supabase';
import { deciderUnePropositionSeo, lancerLAgentSeo, reglerLAgentSeo } from '../contenu/gestes';

const MOTS = {
  fr: {
    titre: 'Agent SEO', explication: 'Chaque lundi, l’agent relève comment Google et les assistants IA trouvent le site, puis propose des corrections. Rien ne change sans vous : appliquez ou écartez chaque proposition.',
    actif: 'Agent actif', coupe: 'Agent coupé', couper: 'Couper l’agent', remettre: 'Remettre l’agent', lancer: 'Lancer maintenant',
    pasEnLigne: 'L’agent lit le site en ligne : publiez-le d’abord.',
    sansCle: 'Sans clé Anthropic (Secrets → ANTHROPIC_API_KEY), l’agent relève les chiffres mais ne rédige aucune proposition. L’IA est payée sur cette clé.',
    sansGoogle: 'Reliez Google Search Console (Connecteurs → Relier un compte) pour que l’agent voie ce que les gens tapent dans Google.',
    aucun: 'Pas encore de relevé : le premier arrive lundi matin, ou tout de suite avec « Lancer maintenant ».',
    semaine: (s: string) => `Semaine du ${s}`, resume: 'Ce qu’en dit l’agent',
    aValider: 'À valider', aucuneProposition: 'Aucune proposition en attente.',
    pageDe: (p: string) => `Page ${p}`, avant: 'Aujourd’hui', apres: 'Proposé', appliquer: 'Appliquer', ecarter: 'Écarter', fait: 'C’est fait',
    pourClaude: 'À demander à Claude (seul Claude écrit les pages) : copiez cette phrase dans votre conversation.',
    apresAppliquer: 'Appliquée, la proposition passe dans l’aperçu : « Publier » la met en ligne.',
    historique: 'Historique', colonnes: ['Semaine', 'Note', 'Lu par les IA', 'Visites depuis une IA', 'Visites depuis un moteur', 'Clics Google'],
    ecart: (n: number | null) => (n === null ? '' : ` (${n > 0 ? '+' : ''}${n} %)`),
  },
  en: {
    titre: 'SEO agent', explication: 'Every Monday, the agent checks how Google and AI assistants find the site, then proposes fixes. Nothing changes without you: apply or dismiss each proposal.',
    actif: 'Agent on', coupe: 'Agent off', couper: 'Turn the agent off', remettre: 'Turn the agent on', lancer: 'Run now',
    pasEnLigne: 'The agent reads the online site: publish it first.',
    sansCle: 'Without an Anthropic key (Secrets → ANTHROPIC_API_KEY), the agent records the figures but writes no proposal. The AI is paid on that key.',
    sansGoogle: 'Connect Google Search Console (Connectors → Connect an account) so the agent sees what people type in Google.',
    aucun: 'No report yet: the first one comes on Monday morning, or right now with “Run now”.',
    semaine: (s: string) => `Week of ${s}`, resume: 'What the agent says',
    aValider: 'To review', aucuneProposition: 'No proposal waiting.',
    pageDe: (p: string) => `Page ${p}`, avant: 'Today', apres: 'Proposed', appliquer: 'Apply', ecarter: 'Dismiss', fait: 'Done',
    pourClaude: 'To ask Claude (only Claude writes the pages): copy this sentence into your conversation.',
    apresAppliquer: 'Once applied, the proposal goes to the preview: “Publish” puts it online.',
    historique: 'History', colonnes: ['Week', 'Score', 'Read by AI', 'Visits from AI', 'Visits from search', 'Google clicks'],
    ecart: (n: number | null) => (n === null ? '' : ` (${n > 0 ? '+' : ''}${n}%)`),
  },
};

export function LAgentSeo({ id, langue, site, actif, enLigne, cleIA, searchConsole, releves, propositions }: {
  readonly id: string; readonly langue: 'fr' | 'en'; readonly site: string; readonly actif: boolean | null; readonly enLigne: boolean;
  readonly cleIA: boolean; readonly searchConsole: boolean; readonly releves: readonly ReleveGarde[] | null; readonly propositions: readonly PropositionGardee[] | null;
}) {
  const m = MOTS[langue];
  const dernier = releves?.[0] ?? null;
  const ecarts = dernier ? lesEcarts(dernier.releve, releves?.[1]?.releve ?? null) : null;
  const cellule = (r: Releve) => [r.semaine, r.note ?? '—', r.lectures.assistant, r.visites.assistants, r.visites.moteurs, r.google ? r.google.clics : '—'];
  return (
    <section className="carte" id="agent-seo">
      <h2>{m.titre}</h2>
      <p className="attenue">{m.explication}</p>
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <strong>{actif === false ? m.coupe : m.actif}</strong>
        <form action={reglerLAgentSeo.bind(null, id)}><input type="hidden" name="actif" value={actif === false ? 'oui' : 'non'} /><button type="submit" className="secondaire">{actif === false ? m.remettre : m.couper}</button></form>
        {actif !== false && enLigne && <form action={lancerLAgentSeo.bind(null, id)}><button type="submit">{m.lancer}</button></form>}
      </div>
      {!enLigne && <p className="attenue">{m.pasEnLigne}</p>}
      {!cleIA && <p className="attenue">{m.sansCle}</p>}
      {!searchConsole && <p className="attenue">{m.sansGoogle}</p>}

      {dernier === null ? <p className="attenue">{m.aucun}</p> : (
        <>
          <h3>{m.semaine(dernier.releve.semaine)}</h3>
          {ecarts && (
            <p style={{ margin: 0 }}>
              <strong>{ecarts.lecturesIa.apres}</strong> {m.colonnes[2]!.toLowerCase()}{m.ecart(ecarts.lecturesIa.ecart)} · <strong>{ecarts.visitesIa.apres}</strong> {m.colonnes[3]!.toLowerCase()}{m.ecart(ecarts.visitesIa.ecart)} · <strong>{ecarts.visitesMoteurs.apres}</strong> {m.colonnes[4]!.toLowerCase()}{m.ecart(ecarts.visitesMoteurs.ecart)}
              {dernier.releve.google && <> · <strong>{dernier.releve.google.clics}</strong> {m.colonnes[5]!.toLowerCase()}</>}
            </p>
          )}
          {dernier.resume && <p><em>{m.resume} :</em> {dernier.resume}</p>}
        </>
      )}

      <h3>{m.aValider}</h3>
      {propositions === null ? null : propositions.length === 0 ? <p className="attenue">{m.aucuneProposition}</p> : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {propositions.map((g) => {
            const p = g.proposition;
            return (
              <li key={g.id} style={{ borderTop: '1px solid var(--bordure)', padding: '0.75rem 0' }}>
                <strong>{m.pageDe(p.page)}</strong> <span className="attenue">— {p.raison}</span>
                {p.genre === 'referencement' ? (
                  <div style={{ display: 'grid', gap: '0.25rem', marginTop: '0.4rem' }}>
                    <span className="attenue">{m.avant} : {p.avant.titre || '—'} · {p.avant.description || '—'}</span>
                    <span>{m.apres} : <strong>{p.apres.titre}</strong> · {p.apres.description}</span>
                  </div>
                ) : (
                  <div style={{ marginTop: '0.4rem' }}>
                    <span className="attenue">{m.pourClaude}</span>
                    <textarea readOnly rows={3} defaultValue={laPhrasePourClaude(site, p)} style={{ width: '100%' }} />
                  </div>
                )}
                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.4rem' }}>
                  <form action={deciderUnePropositionSeo.bind(null, id, g.id, 'appliquer')}><button type="submit">{p.genre === 'referencement' ? m.appliquer : m.fait}</button></form>
                  <form action={deciderUnePropositionSeo.bind(null, id, g.id, 'ecarter')}><button type="submit" className="secondaire">{m.ecarter}</button></form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {propositions && propositions.some((g) => g.proposition.genre === 'referencement') && <p className="attenue">{m.apresAppliquer}</p>}

      {releves && releves.length > 1 && (
        <>
          <h3>{m.historique}</h3>
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead><tr>{m.colonnes.map((c) => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>{releves.map((r) => <tr key={r.releve.semaine}>{cellule(r.releve).map((v, i) => <td key={i}>{v}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
