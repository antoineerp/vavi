// Repris de constructor-v13@5bb786e : generateur-v2/fige/polices.ts
/**
 * Les polices qu'une app peut porter : une liste fermée de paquets auto-hébergés, déjà dans le `package.json` du gabarit.
 * La direction d'app.json nomme une police de cette liste ; la peau importe son paquet et cite sa famille CSS, relevée
 * dans le paquet lui-même. Une police hors de la liste ne s'écrit pas : le schéma la refuse.
 */
export type Repli = 'serif' | 'sans-serif' | 'monospace';
interface Police { readonly paquet: string; readonly famille: string; readonly repli: Repli }

const variable = (id: string, nom: string, repli: Repli): readonly [string, Police] =>
  [nom, { paquet: `@fontsource-variable/${id}`, famille: `${nom} Variable`, repli }];

export const POLICES: ReadonlyMap<string, Police> = new Map([
  variable('fraunces', 'Fraunces', 'serif'),
  variable('playfair-display', 'Playfair Display', 'serif'),
  variable('newsreader', 'Newsreader', 'serif'),
  variable('lora', 'Lora', 'serif'),
  variable('eb-garamond', 'EB Garamond', 'serif'),
  variable('cormorant', 'Cormorant', 'serif'),
  variable('inter', 'Inter', 'sans-serif'),
  variable('dm-sans', 'DM Sans', 'sans-serif'),
  variable('manrope', 'Manrope', 'sans-serif'),
  variable('plus-jakarta-sans', 'Plus Jakarta Sans', 'sans-serif'),
  variable('space-grotesk', 'Space Grotesk', 'sans-serif'),
  variable('bricolage-grotesque', 'Bricolage Grotesque', 'sans-serif'),
  variable('outfit', 'Outfit', 'sans-serif'),
  variable('archivo', 'Archivo', 'sans-serif'),
  variable('sora', 'Sora', 'sans-serif'),
  variable('work-sans', 'Work Sans', 'sans-serif'),
  variable('instrument-sans', 'Instrument Sans', 'sans-serif'),
  variable('figtree', 'Figtree', 'sans-serif'),
  variable('nunito', 'Nunito', 'sans-serif'),
  variable('quicksand', 'Quicksand', 'sans-serif'),
  variable('syne', 'Syne', 'sans-serif'),
  variable('geist', 'Geist', 'sans-serif'),
  variable('jetbrains-mono', 'JetBrains Mono', 'monospace'),
  variable('geist-mono', 'Geist Mono', 'monospace'),
  // HORS DU STYLE IA (Antoine, 23/12 : « les 24 ») : des polices que les générateurs ne prennent pas d'eux-mêmes, par usage.
  // Sérifs de caractère.
  variable('bodoni-moda', 'Bodoni Moda', 'serif'),
  variable('literata', 'Literata', 'serif'),
  variable('besley', 'Besley', 'serif'),
  variable('petrona', 'Petrona', 'serif'),
  variable('brygada-1918', 'Brygada 1918', 'serif'),
  variable('alegreya', 'Alegreya', 'serif'),
  // Grotesques avec du nerf.
  variable('schibsted-grotesk', 'Schibsted Grotesk', 'sans-serif'),
  variable('familjen-grotesk', 'Familjen Grotesk', 'sans-serif'),
  variable('hanken-grotesk', 'Hanken Grotesk', 'sans-serif'),
  variable('libre-franklin', 'Libre Franklin', 'sans-serif'),
  variable('chivo', 'Chivo', 'sans-serif'),
  variable('albert-sans', 'Albert Sans', 'sans-serif'),
  // Sobres et très lisibles.
  variable('public-sans', 'Public Sans', 'sans-serif'),
  variable('ibm-plex-sans', 'IBM Plex Sans', 'sans-serif'),
  variable('atkinson-hyperlegible-next', 'Atkinson Hyperlegible Next', 'sans-serif'),
  variable('epilogue', 'Epilogue', 'sans-serif'),
  variable('onest', 'Onest', 'sans-serif'),
  variable('jost', 'Jost', 'sans-serif'),
  // Affiche et étiquette.
  variable('big-shoulders-display', 'Big Shoulders Display', 'sans-serif'),
  variable('anybody', 'Anybody', 'sans-serif'),
  variable('unbounded', 'Unbounded', 'sans-serif'),
  variable('darker-grotesque', 'Darker Grotesque', 'sans-serif'),
  variable('martian-mono', 'Martian Mono', 'monospace'),
  variable('spline-sans-mono', 'Spline Sans Mono', 'monospace'),
]);

export const NOMS_DES_POLICES = [...POLICES.keys()] as [string, ...string[]];

/**
 * Les polices que le propriétaire a retirées : une app livrée qui en porte une se relit et se construit encore, mais
 * aucune génération ne la propose ni ne la choisit. Ce qu'elle remplace : un catalogue entier proposé à chaque cadrage.
 * 23/12 (Antoine, « on retire ») : celles que les IA prennent presque toujours, chacune avec la plus proche de celles qui
 * restent (même famille, même allure), qui la remplace quand Claude en nomme une dans une direction nouvelle.
 */
export const REMPLACANTES: ReadonlyMap<string, string> = new Map([
  ['Space Grotesk', 'Schibsted Grotesk'], ['Inter', 'Public Sans'], ['DM Sans', 'Albert Sans'], ['Manrope', 'Onest'],
  ['Plus Jakarta Sans', 'Hanken Grotesk'], ['Outfit', 'Jost'], ['Sora', 'Epilogue'], ['Syne', 'Familjen Grotesk'],
  ['Geist', 'IBM Plex Sans'], ['Fraunces', 'Besley'], ['Playfair Display', 'Bodoni Moda'],
]);
export const POLICES_RETIREES: ReadonlySet<string> = new Set(REMPLACANTES.keys());
export const POLICES_PROPOSEES = NOMS_DES_POLICES.filter((p) => !POLICES_RETIREES.has(p)) as [string, ...string[]];

const objet = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
/** Toutes les polices que nomme un app.json brut : sa direction et ses autres directions. PUR. */
const lesPolicesNommees = (json: unknown): Set<string> => {
  const j = objet(json) ? json : {};
  const ds = [j.direction, ...(Array.isArray(j.autresDirections) ? j.autresDirections : [])];
  return new Set(ds.flatMap((d) => (objet(d) && objet(d.polices) ? Object.values(d.polices).filter((v): v is string => typeof v === 'string') : [])));
};

/**
 * Une police retirée que Claude nomme dans app.json, quand l'app ne la portait pas déjà (`avant`, l'app.json en place) :
 * remplacée par sa plus proche, et DIT. Une app qui la portait la garde (zéro écrivain : rien ne change sans qu'on le
 * demande). Ce qu'elle remplace : `lesPolicesRetirees`, jamais appelée, et un retrait qui n'était que des mots. PUR.
 */
export function lesPolicesRemplacees(json: unknown, avant?: unknown): { readonly valeur: unknown; readonly repare: readonly string[] } {
  if (!objet(json)) return { valeur: json, repare: [] };
  const deja = lesPolicesNommees(avant);
  const repare: string[] = [];
  const changer = (d: unknown): unknown => {
    if (!objet(d) || !objet(d.polices)) return d;
    const p: Record<string, unknown> = { ...d.polices };
    for (const [cle, v] of Object.entries(p)) {
      const r = typeof v === 'string' && !deja.has(v) ? REMPLACANTES.get(v) : undefined;
      if (!r) continue;
      repare.push(`the font « ${v} » is no longer offered (it marks sites made by an AI): ${r} instead, the closest one; choose another of the list if it suits the direction better`);
      p[cle] = r;
    }
    return { ...d, polices: p };
  };
  const j: Record<string, unknown> = { ...json, direction: changer(json.direction) };
  if (!('direction' in json)) delete j.direction;
  if (Array.isArray(json.autresDirections)) j.autresDirections = json.autresDirections.map(changer);
  return { valeur: j, repare: [...new Set(repare)] };
}

/** Un schéma JSON montré au modèle, sans les polices retirées dans ses énumérations. PUR. */
export const sansLesPolicesRetirees = <T,>(schema: T): T =>
  JSON.parse(JSON.stringify(schema), (k, v: unknown) => (k === 'enum' && Array.isArray(v) ? v.filter((x) => !POLICES_RETIREES.has(x as string)) : v)) as T;

export function police(nom: string): Police {
  const p = POLICES.get(nom);
  if (!p) throw new Error(`${nom} n'est pas une police du catalogue`);
  return p;
}
