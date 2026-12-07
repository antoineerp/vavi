/**
 * L'AVIS DU TRAVAIL À VALIDER (Antoine, 07/12 : « recevoir un courriel quand un agent a préparé quelque chose à valider ») —
 * quand une course d'agent a rangé des messages dans la file « À valider » (`la-file-a-valider.ts`), un courriel prévient
 * le propriétaire et chaque personne invitée qui a le droit de les valider, avec le lien de l'écran où les relire : la
 * console pour le propriétaire, l'espace du site (`/manage/valider`) pour le client. Un avis par course, jamais par
 * message (une lettre d'information à cent abonnés ne fait qu'un courriel). Il ne nomme ni vavi ni Claude. PUR.
 */

export interface AvisDuTravail { readonly sujet: string; readonly texte: string }

const MOTS = {
  fr: {
    sujet: (site: string, n: number) => `${site} — ${n} envoi${n > 1 ? 's' : ''} à valider`,
    texte: (site: string, n: number, agent: string, lien: string) => [
      'Bonjour,', '',
      `« ${agent} » vient de préparer ${n} envoi${n > 1 ? 's' : ''} pour « ${site} » (une lettre d’information, une relance…). Rien ne part sans vous : relisez, corrigez si besoin, puis envoyez ou écartez.`, '',
      lien, '', `— ${site}`,
    ].join('\n'),
  },
  en: {
    sujet: (site: string, n: number) => `${site} — ${n} send${n > 1 ? 's' : ''} to approve`,
    texte: (site: string, n: number, agent: string, lien: string) => [
      'Hello,', '',
      `“${agent}” has just prepared ${n} send${n > 1 ? 's' : ''} for “${site}” (a newsletter, a follow-up…). Nothing leaves without you: read, edit if needed, then send or set aside.`, '',
      lien, '', `— ${site}`,
    ].join('\n'),
  },
} as const;

/** PURE — le courriel qui prévient d'un travail à valider ; `null` : rien n'a été préparé. */
export function lAvisDuTravail(o: { readonly site: string; readonly agent: string; readonly nombre: number; readonly lien: string; readonly langue: 'fr' | 'en' }): AvisDuTravail | null {
  if (!Number.isInteger(o.nombre) || o.nombre <= 0) return null;
  const m = MOTS[o.langue];
  const site = o.site.replace(/[\r\n]+/g, ' ').trim().slice(0, 120) || (o.langue === 'fr' ? 'Votre site' : 'Your site');
  const agent = o.agent.replace(/[\r\n]+/g, ' ').trim().slice(0, 120);
  return { sujet: m.sujet(site, o.nombre), texte: m.texte(site, o.nombre, agent, o.lien) };
}

/** PURE — les adresses à prévenir : le propriétaire, et les invités qui ont le droit de valider ; sans doublon. */
export function quiPrevenir(proprietaire: string | null, invites: readonly { readonly courriel: string; readonly droits: readonly string[] }[]): readonly { readonly a: string; readonly client: boolean }[] {
  const vus = new Set<string>();
  const tous = [...(proprietaire ? [{ a: proprietaire.toLowerCase(), client: false }] : []),
    ...invites.filter((i) => i.droits.includes('a_valider')).map((i) => ({ a: i.courriel.toLowerCase(), client: true }))];
  return tous.filter((x) => (vus.has(x.a) ? false : (vus.add(x.a), true)));
}
