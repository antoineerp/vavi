/**
 * LES AVIS D'ACHETEURS VÉRIFIÉS (Antoine, 09/12 : combler les manques face à Shopify ; des avis vérifiés, jamais inventés).
 * Toute boutique qui déclare `vente.avis` :
 *   · seul l'acheteur d'une commande PAYÉE note ce qu'il a acheté, par le jeton de sa commande (celui de sa facture) : la
 *     base refuse tout autre dépôt (le jeton, l'état, la ligne achetée) ; un avis par article et par commande, le dernier
 *     remplace le précédent ; une variante achetée note son article ;
 *   · une semaine après le paiement, UN courriel l'y invite (pg_cron toutes les heures, `/api/pay/invitations-aux-avis`),
 *     pris en base avant l'envoi : jamais deux ; jamais après 30 jours ; jamais pour une commande remboursée en entier ;
 *     l'acheteur connecté le peut aussi depuis ses commandes ;
 *   · le site les montre par `<LesAvis table id />` : la note, le texte, le prénom et l'initiale, la date, ce qui a été
 *     acheté, et combien la boutique en a masqué (un avis se masque avec un motif depuis l'écran « Commandes », jamais il ne
 *     se réécrit). Aucun avis en base : rien ne s'affiche ; aucun avis d'exemple.
 * Les avis vivent sur la commande (`vente_avis`) : un avis sans achat n'a nulle part où s'écrire.
 * La migration est écrite par `scripts/ecrire-la-migration-du-socle.ts`.
 */
import { TABLE_DE_LA_COMMANDE } from '@/lib/backend/app/la-commande';
import { SCHEMA_D_APP_SQL } from '@/lib/relais/identifiant-sql';
import { schemaDuProjet } from '@/lib/relais/le-schema-d-une-app';
import { lireLeManifeste } from '@/lib/backend/app/manifeste';
import { laBoutique, type Boutique } from './la-boutique';
import { laBoutiqueDuProjet, type DependancesDeLaVente, type Ouverte } from './la-vente';

export const CHEMIN_DE_LA_MIGRATION_DES_AVIS = 'supabase/migrations/20261209190000_les_avis.sql';
export const ADRESSE_DE_LA_PLATEFORME = 'https://www.vavi.dev';
export const ADRESSE_DES_INVITATIONS = `${ADRESSE_DE_LA_PLATEFORME}/api/pay/invitations-aux-avis`;
/** L'invitation part une semaine après le paiement, jamais au-delà de 30 jours. */
export const ATTENTE_DE_L_INVITATION_JOURS = 7;
export const FENETRE_DE_L_INVITATION_JOURS = 30;
export const TEXTE_AU_PLUS = 2000;
const ETATS = `''payee'', ''expediee'', ''livree''`;

const C = TABLE_DE_LA_COMMANDE;
const schemaRefuse = `p_schema IS NULL OR p_schema !~ '${SCHEMA_D_APP_SQL}'`;
const FONCTIONS = ['app_deposer_un_avis(TEXT, TEXT, TEXT, TEXT, TEXT, JSONB)', 'app_les_avis(TEXT, TEXT, TEXT)', 'app_avis_a_demander(INTEGER, INTEGER)',
  'app_rendre_l_invitation(TEXT, TEXT, BOOLEAN)', 'app_masquer_un_avis(TEXT, TEXT, TEXT, TEXT, TEXT)'];

export const SQL_DES_AVIS = String.raw`
DO $$
DECLARE s TEXT;
BEGIN
  FOR s IN SELECT table_schema FROM information_schema.tables WHERE table_name = '${C}' AND table_schema ~ '${SCHEMA_D_APP_SQL}' LOOP
    EXECUTE format('ALTER TABLE %I.${C} ADD COLUMN IF NOT EXISTS vente_avis JSONB', s);
  END LOOP;
END $$;

-- Un avis déposé : la commande payée, son jeton, une ligne qu'elle a achetée. Un avis par article ; le dernier remplace le
-- précédent, sauf un avis que la boutique a masqué.
CREATE OR REPLACE FUNCTION public.app_deposer_un_avis(p_schema TEXT, p_id TEXT, p_jeton TEXT, p_ligne_table TEXT, p_ligne_id TEXT, p_avis JSONB)
RETURNS BOOLEAN
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
DECLARE n INTEGER;
BEGIN
  IF ${schemaRefuse} OR length(coalesce(p_jeton, '')) < 32 OR jsonb_typeof(p_avis) <> 'object'
     OR jsonb_typeof(p_avis -> 'note') <> 'number' OR (p_avis ->> 'note')::numeric NOT IN (1, 2, 3, 4, 5)
     OR jsonb_typeof(p_avis -> 'table') <> 'string' OR jsonb_typeof(p_avis -> 'id') <> 'string'
     OR length(coalesce(p_avis ->> 'texte', '')) > ${TEXTE_AU_PLUS} THEN RETURN false; END IF;
  EXECUTE format('UPDATE %I.${C} SET vente_avis = coalesce(vente_avis, ''{}''::jsonb) || jsonb_build_object(''avis'', '
    || 'coalesce((SELECT jsonb_agg(a) FROM jsonb_array_elements(coalesce(vente_avis -> ''avis'', ''[]''::jsonb)) a '
    || 'WHERE NOT (a ->> ''table'' = $4 ->> ''table'' AND a ->> ''id'' = $4 ->> ''id'')), ''[]''::jsonb) || jsonb_build_array($4 || jsonb_build_object(''le'', now()))) '
    || 'WHERE id::text = $1 AND vente_jeton = $2 AND etat IN (${ETATS}) '
    || 'AND vente_lignes @> jsonb_build_array(jsonb_build_object(''table'', $3, ''id'', $5)) '
    || 'AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(vente_avis -> ''avis'', ''[]''::jsonb)) a '
    || 'WHERE a ->> ''table'' = $4 ->> ''table'' AND a ->> ''id'' = $4 ->> ''id'' AND a ? ''masque'')', p_schema)
    USING p_id, p_jeton, p_ligne_table, p_avis - 'le' - 'masque', p_ligne_id;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n = 1;
END $$;

-- Les avis d'un article, des commandes payées, les plus récents d'abord ; masqués compris (la plateforme les compte).
CREATE OR REPLACE FUNCTION public.app_les_avis(p_schema TEXT, p_table TEXT, p_id TEXT)
RETURNS TABLE (note INTEGER, texte TEXT, ligne TEXT, nom TEXT, le TIMESTAMPTZ, masque BOOLEAN)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF ${schemaRefuse} THEN RAISE EXCEPTION 'vente : identifiant refusé' USING ERRCODE = '22023'; END IF;
  RETURN QUERY EXECUTE format('SELECT (a ->> ''note'')::integer, a ->> ''texte'', a ->> ''ligne'', c.vente_nom, (a ->> ''le'')::timestamptz, a ? ''masque'' '
    || 'FROM %I.${C} c, jsonb_array_elements(CASE WHEN jsonb_typeof(c.vente_avis -> ''avis'') = ''array'' THEN c.vente_avis -> ''avis'' ELSE ''[]''::jsonb END) a '
    || 'WHERE c.etat IN (${ETATS}) AND a ->> ''table'' = $1 AND a ->> ''id'' = $2 ORDER BY 5 DESC LIMIT 500', p_schema) USING p_table, p_id;
END $$;

-- Les commandes à inviter, PRISES avant l'envoi (invite_le) : payées depuis p_apres jours et moins de p_fenetre, avec une
-- adresse et un jeton, pas remboursées en entier, jamais invitées. Une tournée ne les rend qu'une fois.
CREATE OR REPLACE FUNCTION public.app_avis_a_demander(p_apres INTEGER, p_fenetre INTEGER)
RETURNS TABLE (schema_de_l_app TEXT, projet TEXT, id TEXT, courriel TEXT, nom TEXT, lignes JSONB, jeton TEXT)
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
DECLARE s TEXT; pr TEXT;
BEGIN
  FOR s, pr IN SELECT c.table_schema, p.id::text FROM information_schema.columns c
    JOIN public.vavi_projets p ON 'app_' || replace(left(p.id::text, 20), '-', '_') = c.table_schema
    WHERE c.table_name = '${C}' AND c.column_name = 'vente_avis' AND c.table_schema ~ '${SCHEMA_D_APP_SQL}' LOOP
    RETURN QUERY EXECUTE format('UPDATE %I.${C} AS c SET vente_avis = coalesce(c.vente_avis, ''{}''::jsonb) || jsonb_build_object(''invite_le'', now()) '
      || 'WHERE c.etat IN (${ETATS}) AND c.vente_courriel IS NOT NULL AND length(coalesce(c.vente_jeton, '''')) >= 32 '
      || 'AND NOT coalesce(c.vente_avis ? ''invite_le'' OR c.vente_avis ? ''sans_invitation'', false) '
      || 'AND c.created_at < now() - make_interval(days => $1) AND c.created_at > now() - make_interval(days => $2) '
      || 'AND coalesce((SELECT sum((r ->> ''centimes'')::integer) FROM jsonb_array_elements(CASE WHEN jsonb_typeof(c.vente_remboursements) = ''array'' THEN c.vente_remboursements ELSE ''[]''::jsonb END) r), 0) < coalesce(c.vente_montant_centimes, 1) '
      || 'RETURNING %L::text, %L::text, c.id::text, c.vente_courriel, c.vente_nom, c.vente_lignes, c.vente_jeton', s, s, pr)
      USING p_apres, p_fenetre;
  END LOOP;
END $$;

-- Une invitation qui n'est pas partie se rend à la tournée suivante ; celle d'une boutique sans avis est close sans envoi.
CREATE OR REPLACE FUNCTION public.app_rendre_l_invitation(p_schema TEXT, p_id TEXT, p_close BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF ${schemaRefuse} THEN RAISE EXCEPTION 'vente : identifiant refusé' USING ERRCODE = '22023'; END IF;
  EXECUTE format('UPDATE %I.${C} SET vente_avis = (vente_avis - ''invite_le'') || CASE WHEN $2 THEN jsonb_build_object(''sans_invitation'', now()) ELSE ''{}''::jsonb END '
    || 'WHERE id::text = $1 AND vente_avis IS NOT NULL', p_schema) USING p_id, p_close;
END $$;

-- La boutique masque un avis (avec son motif) ou le remontre (motif NULL) ; jamais elle ne le réécrit.
CREATE OR REPLACE FUNCTION public.app_masquer_un_avis(p_schema TEXT, p_id TEXT, p_table TEXT, p_article TEXT, p_motif TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
DECLARE n INTEGER;
BEGIN
  IF ${schemaRefuse} THEN RAISE EXCEPTION 'vente : identifiant refusé' USING ERRCODE = '22023'; END IF;
  EXECUTE format('UPDATE %I.${C} SET vente_avis = jsonb_set(vente_avis, ''{avis}'', (SELECT jsonb_agg(CASE WHEN a ->> ''table'' = $2 AND a ->> ''id'' = $3 '
    || 'THEN CASE WHEN $4 IS NULL THEN a - ''masque'' ELSE a || jsonb_build_object(''masque'', jsonb_build_object(''motif'', $4, ''le'', now())) END ELSE a END) '
    || 'FROM jsonb_array_elements(vente_avis -> ''avis'') a)) '
    || 'WHERE id::text = $1 AND jsonb_typeof(vente_avis -> ''avis'') = ''array'' '
    || 'AND EXISTS (SELECT 1 FROM jsonb_array_elements(vente_avis -> ''avis'') a WHERE a ->> ''table'' = $2 AND a ->> ''id'' = $3)', p_schema)
    USING p_id, p_table, p_article, nullif(btrim(p_motif), '');
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n = 1;
END $$;

${FONCTIONS.map((f) => `REVOKE ALL ON FUNCTION public.${f} FROM PUBLIC, anon, authenticated;\nGRANT EXECUTE ON FUNCTION public.${f} TO service_role;`).join('\n')}

DO $avis$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_available_extensions WHERE name = 'pg_cron')
     AND EXISTS (SELECT 1 FROM pg_catalog.pg_available_extensions WHERE name = 'pg_net') THEN
    CREATE EXTENSION IF NOT EXISTS pg_net;
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    PERFORM cron.schedule('vavi-invitation-aux-avis', '17 * * * *', $$SELECT net.http_post(url := '${ADRESSE_DES_INVITATIONS}', body := '{}'::jsonb, timeout_milliseconds := 120000)$$);
  ELSE
    RAISE WARNING 'vavi : pg_cron ou pg_net absent, l''invitation aux avis ne part pas seule';
  END IF;
END $avis$;
NOTIFY pgrst, 'reload schema';
`;

/** PURE — le texte de la migration. */
export function laMigrationDesAvis(): string {
  return [
    '-- LES AVIS D’ACHETEURS VÉRIFIÉS — écrite par scripts/ecrire-la-migration-du-socle.ts depuis lib/vente/les-avis.ts.',
    '-- Ne pas modifier à la main : modifier la source, puis relancer le script. Rejouable.',
    SQL_DES_AVIS.trim(), '',
  ].join('\n');
}

// ———————————————————————————————————————— les mots ————————————————————————————————————————

const MOTS = {
  fr: {
    sujet: (b: string) => `Votre avis sur votre commande chez ${b}`, bonjour: (n: string) => `Bonjour${n ? ` ${n}` : ''},`,
    corps: (b: string) => `Merci pour votre commande chez ${b}. Qu’avez-vous pensé de :`, lien: 'Donner votre avis (une minute) :',
    pourquoi: (b: string) => `Vous recevez ce courriel, unique, parce que vous avez commandé chez ${b}. Vous ne recevrez pas d’autre invitation pour cette commande.`,
    titre: 'Votre avis', intro: (b: string) => `Votre avis aide les prochains acheteurs de ${b}. Il est publié avec votre prénom et l’initiale de votre nom.`,
    note: 'Votre note', texte: 'Votre avis (facultatif)', envoyer: 'Publier mon avis', merci: 'Merci, votre avis est publié.', deja: 'Votre avis publié :',
    masque: 'La boutique a masqué cet avis.', etoiles: (n: number) => `${n} sur 5`, refus: 'Cet avis n’a pas pu être publié : choisissez une note de 1 à 5.',
  },
  en: {
    sujet: (b: string) => `Your review of your order at ${b}`, bonjour: (n: string) => `Hello${n ? ` ${n}` : ''},`,
    corps: (b: string) => `Thank you for your order at ${b}. What did you think of:`, lien: 'Leave your review (one minute):',
    pourquoi: (b: string) => `You get this single email because you ordered at ${b}. You will get no other invitation for this order.`,
    titre: 'Your review', intro: (b: string) => `Your review helps the next buyers at ${b}. It is published with your first name and the initial of your last name.`,
    note: 'Your rating', texte: 'Your review (optional)', envoyer: 'Publish my review', merci: 'Thank you, your review is published.', deja: 'Your published review:',
    masque: 'The shop has hidden this review.', etoiles: (n: number) => `${n} out of 5`, refus: 'This review could not be published: choose a rating from 1 to 5.',
  },
} as const;
const lesMots = (langue: string) => MOTS[langue === 'fr' ? 'fr' : 'en'];
const echapper = (t: string): string => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** « Ada L. » : le prénom et l'initiale du nom, rien de plus. PURE. */
export function leNomPublie(nom: string | null | undefined): string {
  const [prenom, ...reste] = (nom ?? '').trim().split(/\s+/).filter(Boolean);
  if (!prenom) return '';
  const initiale = reste.at(-1)?.[0];
  return initiale ? `${prenom} ${initiale.toUpperCase()}.` : prenom;
}

/** L'adresse où l'acheteur note sa commande, servie par la plateforme, à son jeton. PURE. */
export const lAdresseDesAvis = (projet: string, commande: string, jeton: string): string =>
  `${ADRESSE_DE_LA_PLATEFORME}/api/pay/${encodeURIComponent(projet)}/donner-mon-avis?${new URLSearchParams({ commande, jeton }).toString()}`;

interface LigneAchetee { readonly table?: unknown; readonly id?: unknown; readonly libelle?: unknown }
const lesLignes = (v: unknown): { table: string; id: string; libelle: string }[] => (Array.isArray(v) ? v as LigneAchetee[] : [])
  .filter((l) => typeof l.table === 'string' && typeof l.id === 'string')
  .map((l) => ({ table: String(l.table), id: String(l.id), libelle: String(l.libelle ?? '') }));

/** Le courriel d'invitation : ce qui a été acheté, le lien, pourquoi il arrive. PURE. */
export function leCourrielDeLInvitation(c: { readonly nom: string | null; readonly lignes: unknown }, boutique: { readonly nom: string; readonly langue: string }, lien: string) {
  const M = lesMots(boutique.langue);
  const prenom = (c.nom ?? '').trim().split(/\s+/)[0] ?? '';
  return {
    sujet: M.sujet(boutique.nom),
    texte: [M.bonjour(prenom), '', M.corps(boutique.nom), ...[...new Set((Array.isArray(c.lignes) ? c.lignes as LigneAchetee[] : []).map((l) => String(l.libelle ?? '')).filter(Boolean))].map((l) => `- ${l}`),
      '', M.lien, lien, '', M.pourquoi(boutique.nom)].join('\n'),
  };
}

// ———————————————————————————————————————— ce qui se note ————————————————————————————————————————

/** Ce qu'une commande fait noter : chaque article acheté, une fois ; une variante note son article. */
export interface Cible { readonly table: string; readonly id: string; readonly ligneTable: string; readonly ligneId: string; readonly libelle: string }

async function lesCibles(d: Pick<DependancesDeLaVente, 'rpc' | 'journal'>, o: Ouverte, lignes: unknown): Promise<Cible[] | null> {
  const cibles = new Map<string, Cible>();
  for (const l of lesLignes(lignes)) {
    const a = o.boutique.articles.get(l.table);
    if (!a) continue;
    let table = l.table, id = l.id;
    if (a.mere) {
      const r = await d.rpc('app_les_variantes', { p_schema: o.schema, p_table: l.table, p_mere: `${a.mere}_id`, p_ids: [l.id], p_meres: [] });
      if (r.error) { d.journal(`[avis] ${o.schema} — les variantes de ${l.table} : ${r.error.message}`); return null; }
      const mere = ((r.data ?? []) as { mere?: unknown }[])[0]?.mere;
      if (typeof mere === 'string') { table = a.mere; id = mere; }
    }
    if (!cibles.has(`${table}:${id}`)) cibles.set(`${table}:${id}`, { table, id, ligneTable: l.table, ligneId: l.id, libelle: l.libelle });
  }
  return [...cibles.values()];
}

interface CommandeLue {
  readonly etat?: unknown; readonly vente_jeton?: unknown; readonly vente_lignes?: unknown; readonly vente_nom?: unknown;
  readonly vente_avis?: { readonly avis?: ReadonlyArray<{ table?: unknown; id?: unknown; note?: unknown; texte?: unknown; masque?: unknown }> } | null;
}
const ETATS_NOTABLES = ['payee', 'expediee', 'livree'];
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** La commande à ce jeton, payée, d'une boutique à avis ; `null` sinon (la page ne dit pas pourquoi). */
async function laCommandeANoter(d: DependancesDeLaVente, projet: string, commande: string, jeton: string): Promise<{ o: Ouverte; c: CommandeLue; cibles: Cible[] } | null> {
  if (!ID.test(commande) || jeton.length < 32 || jeton.length > 200) return null;
  const o = await laBoutiqueDuProjet(d, projet);
  if ('forme' in o || !o.boutique.avis) return null;
  const r = await d.rpc('app_lire_une_commande', { p_schema: o.schema, p_id: commande });
  if (r.error) { d.journal(`[avis] ${o.schema} — la commande : ${r.error.message}`); return null; }
  const c = (r.data ?? {}) as CommandeLue;
  if (c.vente_jeton !== jeton || !ETATS_NOTABLES.includes(String(c.etat))) return null;
  const cibles = await lesCibles(d, o, c.vente_lignes);
  return cibles ? { o, c, cibles } : null;
}

const leNomDeLaBoutique = (b: Boutique): string => b.vendeur[0] ?? '';

/** La page où l'acheteur note sa commande : une note et un texte par article ; `null` : rien à noter à ce jeton. */
export async function laPageDesAvis(d: DependancesDeLaVente, projet: string, commande: string, jeton: string, issue: 'merci' | 'refus' | null): Promise<string | null> {
  const lue = await laCommandeANoter(d, projet, commande, jeton);
  if (!lue) return null;
  const { o, c, cibles } = lue;
  const M = lesMots(o.boutique.langue), nom = leNomDeLaBoutique(o.boutique);
  const deposes = Array.isArray(c.vente_avis?.avis) ? c.vente_avis.avis : [];
  const formulaire = (x: Cible) => {
    const a = deposes.find((y) => y.table === x.table && y.id === x.id);
    if (a?.masque) return `<section><h2>${echapper(x.libelle)}</h2><p>${echapper(M.masque)}</p></section>`;
    const note = typeof a?.note === 'number' ? a.note : 0;
    return `<section><h2>${echapper(x.libelle)}</h2>${a ? `<p class="deja">${echapper(M.deja)} ${'★'.repeat(note)}${'☆'.repeat(5 - note)}</p>` : ''}`
      + `<form method="post"><input type="hidden" name="commande" value="${echapper(commande)}"><input type="hidden" name="jeton" value="${echapper(jeton)}">`
      + `<input type="hidden" name="table" value="${echapper(x.ligneTable)}"><input type="hidden" name="id" value="${echapper(x.ligneId)}">`
      + `<fieldset><legend>${echapper(M.note)}</legend>${[1, 2, 3, 4, 5].map((n) => `<label><input type="radio" name="note" value="${n}" required${n === note ? ' checked' : ''}> <span aria-hidden="true">${'★'.repeat(n)}</span><span class="lu">${echapper(M.etoiles(n))}</span></label>`).join('')}</fieldset>`
      + `<label class="texte">${echapper(M.texte)}<textarea name="texte" maxlength="${TEXTE_AU_PLUS}" rows="4">${echapper(typeof a?.texte === 'string' ? a.texte : '')}</textarea></label>`
      + `<button type="submit">${echapper(M.envoyer)}</button></form></section>`;
  };
  return `<!doctype html><html lang="${echapper(o.boutique.langue)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">`
    + `<meta name="robots" content="noindex"><title>${echapper(`${M.titre} — ${nom}`)}</title><style>`
    + 'body{font-family:system-ui,sans-serif;max-width:40rem;margin:0 auto;padding:2rem 1.25rem;color:#1a1a1a;line-height:1.5}'
    + 'h1{font-size:1.6rem;margin:0 0 .25rem}h2{font-size:1.15rem;margin:0 0 .5rem}section{border:1px solid #ddd;border-radius:.75rem;padding:1.25rem;margin:1.25rem 0}'
    + 'fieldset{border:0;padding:0;margin:0 0 1rem;display:flex;flex-wrap:wrap;gap:.5rem 1rem}legend{font-weight:600;margin-bottom:.5rem}'
    + 'fieldset label{display:flex;gap:.35rem;align-items:center;color:#b7791f;font-size:1.1rem}.lu{position:absolute;left:-9999px}'
    + '.texte{display:block;font-weight:600}textarea{display:block;width:100%;box-sizing:border-box;margin-top:.35rem;font:inherit;padding:.6rem;border:1px solid #bbb;border-radius:.5rem}'
    + 'button{margin-top:1rem;font:inherit;font-weight:600;padding:.65rem 1.2rem;border:0;border-radius:.5rem;background:#1a1a1a;color:#fff;cursor:pointer}'
    + '.issue{padding:.75rem 1rem;border-radius:.5rem;background:#eef7ee}.issue.refus{background:#fbeaea}.deja{color:#555}</style></head><body>'
    + `<h1>${echapper(M.titre)}</h1><p>${echapper(M.intro(nom))}</p>`
    + (issue === 'merci' ? `<p class="issue" role="status">${echapper(M.merci)}</p>` : issue === 'refus' ? `<p class="issue refus" role="alert">${echapper(M.refus)}</p>` : '')
    + cibles.map(formulaire).join('') + '</body></html>';
}

/** POST du formulaire : l'avis d'une ligne achetée, déposé par la base au jeton de la commande. */
export async function deposerUnAvis(d: DependancesDeLaVente, projet: string, champs: { readonly commande: string; readonly jeton: string; readonly table: string; readonly id: string; readonly note: string; readonly texte: string }): Promise<'merci' | 'refus' | null> {
  const lue = await laCommandeANoter(d, projet, champs.commande, champs.jeton);
  if (!lue) return null;
  const cible = lue.cibles.find((x) => x.ligneTable === champs.table && x.ligneId === champs.id);
  const note = Number(champs.note);
  if (!cible || !Number.isInteger(note) || note < 1 || note > 5) return 'refus';
  const texte = champs.texte.replace(/\r\n/g, '\n').trim().slice(0, TEXTE_AU_PLUS);
  const r = await d.rpc('app_deposer_un_avis', { p_schema: lue.o.schema, p_id: champs.commande, p_jeton: champs.jeton, p_ligne_table: cible.ligneTable, p_ligne_id: cible.ligneId,
    p_avis: { table: cible.table, id: cible.id, ligne: cible.libelle, note, texte } });
  if (r.error) { d.journal(`[avis] ${lue.o.schema} — le dépôt : ${r.error.message}`); return 'refus'; }
  return r.data === true ? 'merci' : 'refus';
}

// ———————————————————————————————————————— ce que le site montre ————————————————————————————————————————

export interface AvisPublie { readonly note: number; readonly texte: string; readonly nom: string; readonly le: string; readonly achat: string }

/** POST /api/pay/<projet>/avis — `{ table, id }` : les avis publiés de l'article, leur moyenne, combien sont masqués. */
export async function lireLesAvis(d: DependancesDeLaVente, projet: string, corps: Record<string, unknown>): Promise<{ readonly statut: number; readonly corps: Record<string, unknown> }> {
  const o = await laBoutiqueDuProjet(d, projet);
  if ('forme' in o) return { statut: o.statut, corps: { error: o.raison } };
  const table = typeof corps.table === 'string' ? corps.table : '', id = typeof corps.id === 'string' ? corps.id : '';
  if (!o.boutique.articles.has(table) || !ID.test(id)) return { statut: 400, corps: { error: 'name a sold table and the id of one of its rows' } };
  const vide = { nombre: 0, moyenne: null, masques: 0, avis: [] };
  if (!o.boutique.avis) return { statut: 200, corps: vide };
  const r = await d.rpc('app_les_avis', { p_schema: o.schema, p_table: table, p_id: id });
  if (r.error) { d.journal(`[avis] ${o.schema} — la lecture : ${r.error.message}`); return { statut: 503, corps: { error: 'try again in a moment' } }; }
  const lus = (r.data ?? []) as { note?: unknown; texte?: unknown; ligne?: unknown; nom?: unknown; le?: unknown; masque?: unknown }[];
  const publies: AvisPublie[] = lus.filter((a) => a.masque !== true && typeof a.note === 'number')
    .map((a) => ({ note: a.note as number, texte: String(a.texte ?? ''), nom: leNomPublie(typeof a.nom === 'string' ? a.nom : ''), le: String(a.le ?? ''), achat: String(a.ligne ?? '') }));
  if (publies.length === 0) return { statut: 200, corps: { ...vide, masques: lus.length } };
  const moyenne = Math.round((publies.reduce((s, a) => s + a.note, 0) / publies.length) * 10) / 10;
  return { statut: 200, corps: { nombre: publies.length, moyenne, masques: lus.length - publies.length, avis: publies } };
}

/** L'écran « Commandes » : masquer un avis avec son motif, ou le remontrer (motif vide). */
export async function masquerUnAvis(d: DependancesDeLaVente, projet: string, x: { readonly commande: string; readonly table: string; readonly id: string; readonly motif: string | null }): Promise<boolean> {
  const schema = schemaDuProjet(projet);
  if (!schema || !ID.test(x.commande) || !ID.test(x.id) || !/^[a-z][a-z0-9_]{0,62}$/.test(x.table)) return false;
  const r = await d.rpc('app_masquer_un_avis', { p_schema: schema, p_id: x.commande, p_table: x.table, p_article: x.id, p_motif: x.motif?.trim().slice(0, 300) || null });
  if (r.error) { d.journal(`[avis] ${schema} — masquer : ${r.error.message}`); return false; }
  return r.data === true;
}

// ———————————————————————————————————————— l'invitation ————————————————————————————————————————

export type DependancesDesInvitations = Pick<DependancesDeLaVente, 'rpc' | 'leProjet' | 'journal'> & {
  readonly courrier: (m: { readonly a: string; readonly sujet: string; readonly texte: string }) => Promise<boolean>;
};

interface AInviter { readonly schema_de_l_app: string; readonly projet: string; readonly id: string; readonly courriel: string; readonly nom: string | null; readonly lignes: unknown; readonly jeton: string }

/** POST /api/pay/invitations-aux-avis — la tournée : une invitation par commande ; un envoi manqué se rend à la suivante. */
export async function inviterAuxAvis(d: DependancesDesInvitations): Promise<{ readonly envoyees: number; readonly ratees: number; readonly closes: number } | null> {
  const r = await d.rpc('app_avis_a_demander', { p_apres: ATTENTE_DE_L_INVITATION_JOURS, p_fenetre: FENETRE_DE_L_INVITATION_JOURS });
  if (r.error) { d.journal(`[avis] la tournée ne se lit pas : ${r.error.message}`); return null; }
  // Par projet : sa boutique, `null` s'il ne vend plus, 'panne' s'il ne se lit pas (l'invitation se rend).
  const boutiques = new Map<string, Boutique | null | 'panne'>();
  let envoyees = 0, ratees = 0, closes = 0;
  for (const c of (r.data ?? []) as AInviter[]) {
    if (!boutiques.has(c.projet)) {
      const lu = schemaDuProjet(c.projet) === c.schema_de_l_app ? await d.leProjet(c.projet) : null;
      if (lu && !lu.lu) boutiques.set(c.projet, 'panne');
      else {
        let json: unknown = null;
        try { json = JSON.parse(lu?.valeur ? lu.valeur.appJson ?? 'null' : 'null'); } catch { json = null; }
        const m = lireLeManifeste(json);
        boutiques.set(c.projet, m.ok ? laBoutique(m.manifeste) : null);
      }
    }
    const b = boutiques.get(c.projet);
    if (b === 'panne') { ratees++; await d.rpc('app_rendre_l_invitation', { p_schema: c.schema_de_l_app, p_id: c.id, p_close: false }); continue; }
    // Une boutique sans avis (ou qui ne vend plus) : l'invitation est close sans envoi.
    if (!b || !b.avis) { closes++; await d.rpc('app_rendre_l_invitation', { p_schema: c.schema_de_l_app, p_id: c.id, p_close: true }); continue; }
    const m = leCourrielDeLInvitation(c, { nom: leNomDeLaBoutique(b), langue: b.langue }, lAdresseDesAvis(c.projet, c.id, c.jeton));
    const ok = await d.courrier({ a: c.courriel, sujet: m.sujet, texte: m.texte }).catch(() => false);
    if (ok) envoyees++;
    else { ratees++; await d.rpc('app_rendre_l_invitation', { p_schema: c.schema_de_l_app, p_id: c.id, p_close: false }); }
  }
  return { envoyees, ratees, closes };
}
