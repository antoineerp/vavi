/**
 * LES VARIANTES DE SECTIONS (Antoine, 08/12 : « photo à gauche ou à droite, colonnes, espacements, sans bouger chaque pixel à
 * la main ») : la personne règle, dans l'aperçu de la console, une section que la page a nommée (`data-section`, posé par
 * les briques du gabarit, `squelette/gabarit/src/lib/sections.ts`). Elle ne réécrit rien de la page : `src/sections.json`
 * garde l'écart, que le gabarit lit ; la page reste la seule à composer, et dit quels réglages la section accepte.
 *
 * Ce qu'elle remplace : un canevas libre, refusé le 28/11 (deux vérités, téléphone cassé) ; et une demande à Claude pour
 * passer une photo de l'autre côté. Au téléphone, les réglages ne changent rien (la brique empile).
 */
export const CHEMIN_DES_SECTIONS = 'src/sections.json';
export const SECTIONS_MAX = 300;

export const VARIANTES = {
  visuel: ['gauche', 'droite'],
  colonnes: [2, 3, 4],
  espacement: ['serre', 'normal', 'ample'],
} as const;
export type Axe = keyof typeof VARIANTES;
export type ReglageDeSection = { readonly [A in Axe]?: (typeof VARIANTES)[A][number] };
export const AXES = Object.keys(VARIANTES) as Axe[];

/** Le nom d'une section tel que le gabarit le pose (`nomDeSection`) : minuscules, chiffres, tirets. */
export const NOM_DE_SECTION = /^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/;

/** PURE — un réglage reçu (du formulaire, d'un message de l'aperçu), relu : seuls les axes et valeurs connus ; le vide retiré. */
export function leReglageRelu(brut: unknown): ReglageDeSection {
  const o = brut && typeof brut === 'object' ? (brut as Record<string, unknown>) : {};
  const r: Record<string, unknown> = {};
  for (const axe of AXES) {
    const v = axe === 'colonnes' && typeof o[axe] === 'string' ? Number(o[axe]) : o[axe];
    if ((VARIANTES[axe] as readonly unknown[]).includes(v)) r[axe] = v;
  }
  return r as ReglageDeSection;
}

/** PURE — les réglages gardés, lus ; absent ou illisible : aucun. */
export function lesSectionsStockees(texte: string | undefined): Readonly<Record<string, ReglageDeSection>> {
  try {
    const o = JSON.parse(texte ?? '') as unknown;
    if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
    const propre: Record<string, ReglageDeSection> = {};
    for (const [nom, r] of Object.entries(o as Record<string, unknown>)) {
      const relu = leReglageRelu(r);
      if (NOM_DE_SECTION.test(nom) && Object.keys(relu).length) propre[nom] = relu;
    }
    return propre;
  } catch { return {}; }
}

/**
 * PURE — `src/sections.json` où la section `nom` prend ce réglage. `defauts` : ce que la page a voulu, dit par l'aperçu ; un
 * axe réglé à sa valeur par défaut n'est pas gardé (revenir à la page, c'est ne rien garder). `null` : la section revient
 * entière à ce que la page a écrit.
 */
export function avecLeReglageDeSection(avant: string | undefined, nom: string, reglage: ReglageDeSection | null, defauts: ReglageDeSection = {}): { readonly ok: true; readonly texte: string } | { readonly ok: false; readonly detail: string } {
  if (!NOM_DE_SECTION.test(nom)) return { ok: false, detail: 'cette section n’a pas de nom que la console connaît : rechargez la page' };
  const { [nom]: _ancien, ...autres } = lesSectionsStockees(avant);
  const relu = leReglageRelu(reglage);
  const ecart = Object.fromEntries(Object.entries(relu).filter(([axe, v]) => defauts[axe as Axe] !== v));
  const suivant = Object.keys(ecart).length ? { ...autres, [nom]: ecart } : autres;
  if (Object.keys(suivant).length > SECTIONS_MAX) return { ok: false, detail: `${SECTIONS_MAX} sections réglées au plus` };
  return { ok: true, texte: `${JSON.stringify(suivant, null, 2)}\n` };
}
