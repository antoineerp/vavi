/**
 * LES PROPOSITIONS DE L'AGENT SEO — ce que le modèle, sur la clé Anthropic du propriétaire, propose de changer après avoir
 * lu le site et son relevé : le titre et la description d'une page dans Google (`src/referencement.json`, que la console
 * écrit déjà pour la personne), et ce que seul Claude peut écrire (une section, une FAQ, une page), dit comme une demande
 * à coller dans Claude. PUR : la demande, puis la relecture de la réponse, une proposition après l'autre.
 *
 * Ce que le modèle rend n'est jamais appliqué tel quel : la page doit exister, le titre et la description tenir dans les
 * bornes de `la-note.ts`, et changer quelque chose. Une proposition hors bornes est écartée et comptée, jamais coupée.
 */
import type { Decouverte } from '@/lib/seo/la-decouverte';
import { DESCRIPTION, TITRE, type NoteDUnePage } from '@/lib/seo/la-note';
import type { Releve } from './le-releve';

export type Genre = 'referencement' | 'claude';
export interface PropositionDeReferencement { readonly genre: 'referencement'; readonly page: string; readonly avant: { readonly titre: string; readonly description: string }; readonly apres: { readonly titre: string; readonly description: string }; readonly raison: string }
export interface PropositionPourClaude { readonly genre: 'claude'; readonly page: string; readonly demande: string; readonly raison: string }
export type Proposition = PropositionDeReferencement | PropositionPourClaude;

export const PROPOSITIONS_AU_PLUS = 8;
export const DEMANDES_A_CLAUDE_AU_PLUS = 3;
const TEXTE_PAR_PAGE = 2500;
const PAGES_LUES = 15;

export const SCHEMA_DES_PROPOSITIONS = {
  type: 'object',
  properties: {
    resume: { type: 'string', description: 'Two or three sentences for the owner, in the site language: how the site is found this week and what matters most.' },
    referencement: {
      type: 'array', maxItems: PROPOSITIONS_AU_PLUS,
      items: { type: 'object', required: ['page', 'titre', 'description', 'raison'], properties: {
        page: { type: 'string', description: 'The page address, exactly as given (e.g. "/" or "/tarifs").' },
        titre: { type: 'string', description: `New title in Google, ${TITRE.min} to ${TITRE.max} characters.` },
        description: { type: 'string', description: `New description in Google, ${DESCRIPTION.min} to ${DESCRIPTION.max} characters.` },
        raison: { type: 'string', description: 'Why, in one sentence for the owner, citing the figure or the search it answers.' },
      } },
    },
    a_claude: {
      type: 'array', maxItems: DEMANDES_A_CLAUDE_AU_PLUS,
      items: { type: 'object', required: ['page', 'demande', 'raison'], properties: {
        page: { type: 'string', description: 'The page address it concerns.' },
        demande: { type: 'string', description: 'The request the owner pastes into Claude, concrete (what to add, on which page, answering which question). At most 500 characters.' },
        raison: { type: 'string', description: 'Why, in one sentence for the owner.' },
      } },
    },
  },
  required: ['resume', 'referencement', 'a_claude'],
} as const;

const SYSTEME = [
  'You are the SEO and AI-visibility editor of one website. You improve how Google and AI assistants (ChatGPT, Claude, Perplexity, Gemini) find, understand and cite it.',
  'Rules:',
  '- Write in the language of the site. Use only facts present in the page texts or the site details given: never invent a figure, a price, a review, a client, an address or a claim.',
  `- A title is ${TITRE.min}-${TITRE.max} characters, unique to its page, starts with what people search, and names the business or place when it helps. A description is ${DESCRIPTION.min}-${DESCRIPTION.max} characters, says what the page offers and invites the click.`,
  '- Propose a change only where it clearly helps: a failing criterion, a search shown by Google that the title does not answer, a page that AI assistants read but that answers badly. Leave good pages alone; proposing nothing is a valid answer.',
  '- AI assistants cite pages that answer a question directly: a short factual answer near the top, a FAQ, clear who/what/where/price/hours. When a page lacks that, ask Claude to add it (a_claude), saying on which page and which question to answer. Never ask for fake content.',
  '- Do not repeat a proposal listed as already waiting for the owner.',
].join('\n');

/** La demande au modèle : le site lu sur le site en ligne, ses notes, le relevé, et ce qui attend déjà le propriétaire. PUR. */
export function laDemande(o: {
  readonly decouverte: Decouverte; readonly notes: readonly NoteDUnePage[]; readonly releve: Releve; readonly precedent: Releve | null;
  readonly enAttente: readonly Proposition[];
}): { readonly system: string; readonly prompt: string } {
  const d = o.decouverte;
  const notes = new Map(o.notes.map((n) => [n.adresse, n]));
  const pages = d.pages.filter((p) => !p.cachee).slice(0, PAGES_LUES).map((p) => {
    const n = notes.get(p.adresse);
    const rates = n ? n.points.filter((x) => !x.ok).map((x) => `${x.critere}${x.mesure !== undefined ? ` (${x.mesure})` : ''}`) : [];
    const recherches = (o.releve.google?.recherches ?? []).filter((r) => r.page === p.adresse).slice(0, 8)
      .map((r) => `"${r.requete}" (${r.impressions} impressions, ${r.clics} clicks, position ${r.position})`);
    const lue = o.releve.pagesLuesParLesAssistants.find((x) => x.chemin === p.adresse)?.nombre ?? 0;
    return [`## Page ${p.adresse}`, `Title: ${p.titre || '(none)'}`, `Description: ${p.description || '(none)'}`,
      `Failing criteria: ${rates.length ? rates.join(', ') : 'none'}`, `Read by AI assistants this week: ${lue}`,
      ...(recherches.length ? [`Google searches showing this page: ${recherches.join('; ')}`] : []),
      `Text:\n${(p.texte ?? '').slice(0, TEXTE_PAR_PAGE)}`].join('\n');
  });
  const r = o.releve, av = o.precedent;
  const chiffres = [
    `Week of ${r.semaine}. Reads by AI assistants: ${r.lectures.assistant}${av ? ` (previous week ${av.lectures.assistant})` : ''}; by search engines: ${r.lectures.moteur}.`,
    `Visits from AI assistants: ${r.visites.assistants}${av ? ` (previous ${av.visites.assistants})` : ''}; from search engines: ${r.visites.moteurs}; total visits: ${r.visites.total}.`,
    r.google ? `Google Search Console, last 28 days: ${r.google.clics} clicks, ${r.google.impressions} impressions, average position ${r.google.position ?? '—'}. Top searches: ${r.google.recherches.slice(0, 15).map((x) => `"${x.requete}" ${x.impressions}/${x.clics}`).join('; ') || 'none'}.`
      : 'Google Search Console is not connected: no search data.',
  ];
  const attente = o.enAttente.map((p) => (p.genre === 'referencement' ? `- ${p.page}: title "${p.apres.titre}"` : `- ${p.page}: ${p.demande.slice(0, 120)}`));
  const e = d.editeur;
  return {
    system: SYSTEME,
    prompt: [
      `Site: ${d.nom} — ${d.description} (language: ${d.langue})`,
      `Publisher: ${e ? [e.nom, e.adresse, e.telephone, e.courriel].filter(Boolean).join(', ') || '(none)' : '(none)'}`,
      ...chiffres, '',
      attente.length ? `Already waiting for the owner (do not repeat):\n${attente.join('\n')}` : 'Nothing is waiting for the owner.', '',
      ...pages,
    ].join('\n'),
  };
}

const propre = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const longueur = (t: string): number => [...t].length;

/**
 * La réponse du modèle, relue proposition par proposition contre le site RÉEL : une page qui n'existe pas, un titre ou une
 * description hors bornes, un changement qui ne change rien, une page qui attend déjà : écartés, comptés. PUR.
 */
export function lireLesPropositions(donnee: Record<string, unknown>, d: Decouverte, enAttente: readonly Proposition[]):
  { readonly resume: string; readonly propositions: readonly Proposition[]; readonly ecartees: number } {
  const pages = new Map(d.pages.filter((p) => !p.cachee).map((p) => [p.adresse, p]));
  const attendues = new Set(enAttente.filter((p) => p.genre === 'referencement').map((p) => p.page));
  const sortie: Proposition[] = [];
  let ecartees = 0;
  const vues = new Set<string>();
  for (const x of (Array.isArray(donnee.referencement) ? donnee.referencement : []).slice(0, PROPOSITIONS_AU_PLUS) as Record<string, unknown>[]) {
    const page = propre(x?.page, 300), titre = propre(x?.titre, 200), description = propre(x?.description, 400), raison = propre(x?.raison, 400);
    const p = pages.get(page);
    const ok = p && !attendues.has(page) && !vues.has(page) && raison
      && longueur(titre) >= TITRE.min && longueur(titre) <= TITRE.max && longueur(description) >= DESCRIPTION.min && longueur(description) <= DESCRIPTION.max
      && (titre !== p.titre.trim() || description !== p.description.trim());
    if (!ok || !p) { ecartees++; continue; }
    vues.add(page);
    sortie.push({ genre: 'referencement', page, avant: { titre: p.titre, description: p.description }, apres: { titre, description }, raison });
  }
  for (const x of (Array.isArray(donnee.a_claude) ? donnee.a_claude : []).slice(0, DEMANDES_A_CLAUDE_AU_PLUS) as Record<string, unknown>[]) {
    const page = propre(x?.page, 300), demande = propre(x?.demande, 600), raison = propre(x?.raison, 400);
    if (!pages.has(page) || longueur(demande) < 20 || !raison) { ecartees++; continue; }
    sortie.push({ genre: 'claude', page, demande, raison });
  }
  return { resume: propre(donnee.resume, 800), propositions: sortie, ecartees };
}

/** La phrase que le propriétaire colle dans Claude, qui nomme le site et la page. PUR. */
export const laPhrasePourClaude = (site: string, p: PropositionPourClaude): string =>
  `Dans mon site vavi « ${site} », page ${p.page} : ${p.demande}`;
