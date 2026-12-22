/**
 * LES ADRESSES DES APPS — une app n'est jamais servie à l'origine de la console : chaque projet a son hôte, sous le
 * domaine des apps (`VAVI_DOMAINE_DES_APPS`) :
 *   · le site en ligne : `<projet>.<domaine>` ;
 *   · l'aperçu (et ses brouillons) : `apercu-<projet>.<domaine>`.
 * Ce que le code de l'app lit (sa session, son stockage) reste à son hôte : la session de la console, posée sur l'hôte de
 * la console, n'est ni envoyée ni lisible. Sur l'hôte d'une app ne passent que ses pages et les routes `/api/` qu'une
 * app appelle (formulaires, paiement, audience…), jamais la console, l'administration, MCP ni OAuth.
 *
 * Sans domaine des apps (un essai sans DNS), les apps restent servies sous `/p/` et `/s/` de la console : c'est dit
 * par `/api/sante`, jamais caché. PUR.
 *
 * Neuf dans vavi (vague 0, faille critique 2 de l'audit du 24/11 : les apps servies à l'origine de la console).
 */
export type Lequel = 'apercu' | 'en_ligne';
/** Les domaines à soi branchés (`lib/domaines`, carte relue par le serveur) : hôte → projet, projet → hôte. */
export interface DomainesActifs {
  readonly parHote: ReadonlyMap<string, string>; readonly parProjet: ReadonlyMap<string, string>;
  /** Les noms lisibles des sites (`lib/domaines/les-noms.ts`) : `<nom>.<domaine des apps>` sert le site en ligne. */
  readonly parNom?: ReadonlyMap<string, string>; readonly nomParProjet?: ReadonlyMap<string, string>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Les routes `/api/<x>/` qu'une app appelle, servies sur son hôte. Rien d'autre de la console n'y passe. */
export const API_DES_APPS = ['agents', 'ai', 'audience', 'coffre', 'compte', 'comptes', 'depot', 'entreprises', 'ephemeride', 'external', 'file', 'forms', 'geocode', 'mail', 'occupations', 'pay', 'pieces', 'sms', 'telephone', 'voix'] as const;

/** Une route `/api/<x>/…` qu'une app appelle (`API_DES_APPS`). PURE. */
export function estUneRouteDesApps(chemin: string): boolean {
  const api = /^\/api\/([a-z-]+)(\/|$)/.exec(chemin);
  return api !== null && (API_DES_APPS as readonly string[]).includes(api[1]!);
}

/**
 * Les routes des apps répondent à toute origine : l'app est servie à son hôte, à `/p/` de la console, ou écrite dans le
 * cadre de la vue de Claude, d'une autre origine (INCIDENT 25/11 : « la connexion n'a pas abouti » dans le panneau).
 * Aucune ne lit un cookie : le compte voyage dans `authorization`, d'où `*` sans `credentials`.
 */
export const CORS_DES_APPS = {
  'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'access-control-allow-headers': 'content-type, authorization, x-vavi-essai', 'access-control-max-age': '600',
} as const;

/** Le domaine des apps, net ; `null` sans lui. */
export function leDomaineDesApps(env: Readonly<Record<string, string | undefined>>): string | null {
  const d = env.VAVI_DOMAINE_DES_APPS?.trim().toLowerCase().replace(/^\.+|\.+$/g, '');
  return d && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d) ? d : null;
}

/**
 * L'adresse d'une app (avec sa barre finale) : son hôte sous le domaine des apps, sinon `/p/` ou `/s/` de la console. Le
 * site en ligne qui a un nom lisible (`nom`) est servi à `<nom>.<domaine>` (Antoine, 26/11 : un site à l'adresse d'un
 * identifiant ne se vend pas) ; l'aperçu, privé, garde son identifiant.
 */
export function lAdresseDeLApp(projet: string, lequel: Lequel, o: { readonly console: string; readonly domaine: string | null; readonly nom?: string | null }): string {
  if (!o.domaine) return `${o.console}/${lequel === 'apercu' ? 'p' : 's'}/${projet}/`;
  if (lequel === 'en_ligne' && o.nom) return `https://${o.nom}.${o.domaine}/`;
  return `https://${lequel === 'apercu' ? 'apercu-' : ''}${projet}.${o.domaine}/`;
}

/** L'app que sert cet hôte ; `null` : l'hôte n'est pas celui d'une app (la console, ou rien). */
export function lAppDeLHote(hote: string | null, domaine: string | null, noms?: ReadonlyMap<string, string>): { readonly projet: string; readonly lequel: Lequel } | null {
  if (!hote || !domaine) return null;
  const h = hote.toLowerCase().split(':')[0]!;
  if (!h.endsWith(`.${domaine}`)) return null;
  const etiquette = h.slice(0, -(domaine.length + 1));
  const apercu = etiquette.startsWith('apercu-');
  const projet = apercu ? etiquette.slice('apercu-'.length) : etiquette;
  if (UUID.test(projet)) return { projet, lequel: apercu ? 'apercu' : 'en_ligne' };
  const nomme = apercu ? undefined : noms?.get(etiquette);
  return nomme && UUID.test(nomme) ? { projet: nomme, lequel: 'en_ligne' } : null;
}

/**
 * L'ESPACE DU CLIENT (`lib/projets/l-espace-du-client.ts`, Antoine 30/11) : ce que l'hôte d'un site sert sous `/manage`,
 * hors de l'app — ses pages à lui (l'entrée, le lien reçu, la sortie), ou l'écran de la console qu'il ouvre au client,
 * rendu par la console à la mise en page de l'espace ; `null` : rien, l'app sert le chemin. L'écran où revient un geste
 * (`/projets/<id>/<écran>`, `/espace/<id>`) y renvoie, à son adresse dans l'espace. PURE.
 */
/** Les hôtes d'un site : son aperçu, son adresse à l'identifiant, à son nom lisible, à son domaine à soi. PURE. */
export function lesHotesDuSite(projet: string, domaine: string | null, domaines: DomainesActifs): readonly string[] {
  const nom = domaines.nomParProjet?.get(projet), soi = domaines.parProjet.get(projet);
  return [...(domaine ? [`apercu-${projet}.${domaine}`, `${projet}.${domaine}`, ...(nom ? [`${nom}.${domaine}`] : [])] : []), ...(soi ? [soi] : [])];
}

/**
 * Les écrans de la console ouverts dans l'espace : son adresse (`/manage/<clé>`) → l'écran de la console qui le rend
 * (UNE seule version de chaque écran) et le droit de l'invité qui l'ouvre (`lib/projets/les-invites.ts`). Agents, travail à
 * valider, clés et connecteurs, messages, données, commandes, utilisateurs : 07/12. Un écran qui exporte (`/csv`) y garde son
 * export, à son adresse dans l'espace.
 */
export const ECRANS_DE_L_ESPACE = {
  contenu: { ecran: 'gerer', droit: 'contenu' },
  articles: { ecran: 'articles', droit: 'contenu' },
  visites: { ecran: 'visites', droit: 'visites' },
  referencement: { ecran: 'referencement', droit: 'referencement' },
  messages: { ecran: 'messages', droit: 'messages' },
  donnees: { ecran: 'donnees', droit: 'donnees' },
  planning: { ecran: 'planning', droit: 'donnees' },
  commandes: { ecran: 'commandes', droit: 'commandes' },
  paiements: { ecran: 'paiements', droit: 'paiements' },
  utilisateurs: { ecran: 'utilisateurs', droit: 'utilisateurs' },
  valider: { ecran: 'a-valider', droit: 'a_valider' },
  agents: { ecran: 'agents', droit: 'agents' },
  cles: { ecran: 'secrets', droit: 'cles' },
  connecteurs: { ecran: 'connecteurs', droit: 'cles' },
} as const;
export type EcranDeLEspace = keyof typeof ECRANS_DE_L_ESPACE;

/** PURE — l'écran de l'espace que rend cet écran de la console ; `null` : aucun. */
export const lEcranDeLEspace = (ecran: string): EcranDeLEspace | null =>
  (Object.entries(ECRANS_DE_L_ESPACE).find(([, e]) => e.ecran === ecran)?.[0] as EcranDeLEspace | undefined) ?? null;

export function leCheminDeLEspace(projet: string, chemin: string): { readonly faire: 'reecrire' | 'rediriger'; readonly chemin: string } | null {
  const m = /^\/manage(?:\/([a-z]+)(\/csv|\/stripe)?)?\/?$/.exec(chemin);
  if (m) {
    const ici = m[1] ?? '', csv = m[2] ?? '';
    if (!csv && (ici === '' || ici === 'entrer' || ici === 'sortir')) return { faire: 'reecrire', chemin: `/espace/${projet}${ici ? `/${ici}` : ''}` };
    const ecran = (ECRANS_DE_L_ESPACE as Record<string, { ecran: string } | undefined>)[ici]?.ecran;
    return ecran ? { faire: 'reecrire', chemin: `/projets/${projet}/${ecran}${csv}` } : null;
  }
  // Un geste de l'espace revient à sa page par son chemin interne (`redirect` d'une action serveur se rend sans le
  // middleware) : demandé par le navigateur, il y renvoie, à son adresse.
  const interne = /^\/espace\/([0-9a-f-]{36})(\/[a-z]+)?\/?$/.exec(chemin);
  if (interne && interne[1] === projet) return { faire: 'rediriger', chemin: `/manage${interne[2] ?? ''}` };
  const retour = /^\/projets\/([0-9a-f-]{36})\/([a-z-]+)(\/csv|\/stripe)?\/?$/.exec(chemin);
  if (retour && retour[1] === projet) {
    const ici = lEcranDeLEspace(retour[2]!);
    if (ici) return { faire: 'rediriger', chemin: `/manage/${ici}${retour[3] ?? ''}` };
  }
  return null;
}

/**
 * Ce que le serveur fait d'une requête, d'après son hôte et son chemin :
 *   · `passer` : la console (ou une route d'app sur l'hôte d'une app) ;
 *   · `reecrire` : une page ou un fichier de l'app, servi par `/p/` ou `/s/` en interne ;
 *   · `rediriger` : `/p/` ou `/s/` demandés à la console quand les apps ont leur domaine ;
 *   · `refuser` : un hôte sous le domaine des apps qui n'est pas une app.
 */
export type Decision =
  | { readonly faire: 'passer' }
  | { readonly faire: 'reecrire'; readonly chemin: string }
  | { readonly faire: 'rediriger'; readonly adresse: string }
  | { readonly faire: 'refuser' };

export function laDecision(hote: string | null, chemin: string, recherche: string, o: { readonly console: string; readonly domaine: string | null; readonly domaines?: DomainesActifs; readonly renvoyes?: readonly string[] }): Decision {
  const h = (hote ?? '').toLowerCase().split(':')[0]!;
  // Une adresse de la console qu'un tiers rappelle sur l'hôte d'une app (le retour d'un accord OAuth déclaré sur le
  // domaine de l'app, 28/11) : renvoyée telle quelle à la console, qui seule la sert.
  const renvoyer = (): Decision | null => (o.renvoyes?.includes(chemin) ? { faire: 'rediriger', adresse: `${o.console.replace(/\/$/, '')}${chemin}${recherche}` } : null);
  // L'administration du site, à son hôte (`leCheminDeLEspace`).
  const espace = (projet: string): Decision | null => {
    const e = leCheminDeLEspace(projet, chemin);
    // Le renvoi reste à l'hôte demandé (son schéma, son port) : une adresse relative.
    return !e ? null : e.faire === 'reecrire' ? { faire: 'reecrire', chemin: e.chemin } : { faire: 'rediriger', adresse: `${e.chemin}${recherche}` };
  };
  // Le domaine à soi d'un site (`lib/domaines`) : tout y est le site en ligne, sauf les routes que l'app appelle.
  const brancheIci = o.domaines?.parHote.get(h);
  if (brancheIci && UUID.test(brancheIci)) {
    if (estUneRouteDesApps(chemin)) return { faire: 'passer' };
    const r = renvoyer(); if (r) return r;
    const e = espace(brancheIci); if (e) return e;
    return { faire: 'reecrire', chemin: `/s/${brancheIci}${chemin === '/' ? '/' : chemin}` };
  }
  if (!o.domaine) return { faire: 'passer' };
  const app = lAppDeLHote(h, o.domaine, o.domaines?.parNom);
  if (app) {
    if (estUneRouteDesApps(chemin)) return { faire: 'passer' };
    const r = renvoyer(); if (r) return r;
    // Un site qui a son domaine branché n'a qu'une adresse : son sous-domaine y renvoie (l'aperçu, jamais).
    const ailleurs = app.lequel === 'en_ligne' ? o.domaines?.parProjet.get(app.projet) : undefined;
    if (ailleurs) return { faire: 'rediriger', adresse: `https://${ailleurs}${chemin}${recherche}` };
    // Un site qui a son nom lisible n'est servi qu'à lui : son identifiant y renvoie.
    const nom = app.lequel === 'en_ligne' ? o.domaines?.nomParProjet?.get(app.projet) : undefined;
    if (nom && h !== `${nom}.${o.domaine}`) return { faire: 'rediriger', adresse: `https://${nom}.${o.domaine}${chemin}${recherche}` };
    const e = espace(app.projet); if (e) return e;
    return { faire: 'reecrire', chemin: `/${app.lequel === 'apercu' ? 'p' : 's'}/${app.projet}${chemin === '/' ? '/' : chemin}` };
  }
  if (h === o.domaine || h.endsWith(`.${o.domaine}`)) return { faire: 'refuser' };
  const servie = /^\/(p|s)\/([0-9a-f-]{36})(\/.*)?$/.exec(chemin);
  if (servie && UUID.test(servie[2]!)) {
    const base = lAdresseDeLApp(servie[2]!, servie[1] === 'p' ? 'apercu' : 'en_ligne', { ...o, nom: o.domaines?.nomParProjet?.get(servie[2]!) }).replace(/\/$/, '');
    return { faire: 'rediriger', adresse: `${base}${servie[3] ?? '/'}${recherche}` };
  }
  return { faire: 'passer' };
}
