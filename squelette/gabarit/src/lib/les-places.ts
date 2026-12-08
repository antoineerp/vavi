/** Les places prises, les horaires, et le calcul qui dit si un créneau ou un jour est libre : PUR, sans réseau (`occupations.ts` les lit). */
export interface Occupation { readonly debut: string; readonly fin: string; readonly ressource?: string | null }

/**
 * Le créneau [debut, fin) est-il libre ? Vrai quand, à chaque instant, moins de `capacite` (1 par défaut) occupations le
 * recouvrent : la même règle que la base, pour griser d'avance ce qu'elle refuserait.
 */
export function estLibre(o: readonly Occupation[], debut: Date, fin: Date, capacite: number | null = 1): boolean {
  const d = debut.getTime(); const f = fin.getTime();
  const recouvre = o.map((x) => [Date.parse(x.debut), Date.parse(x.fin)] as const).filter(([a, b]) => a < f && b > d);
  const instants = [d, ...recouvre.map(([a]) => a).filter((a) => a >= d)];
  const foule = Math.max(0, ...instants.map((t) => recouvre.filter(([a, b]) => a <= t && t < b).length));
  return foule < (capacite ?? 1);
}

/** Les heures d'ouverture de chaque jour (lun … dim), en plages ["09:00", "12:00"] ; `null` : toujours ouvert. */
export type Horaires = Partial<Record<'lun' | 'mar' | 'mer' | 'jeu' | 'ven' | 'sam' | 'dim', readonly (readonly [string, string])[]>> | null;
/** Ce que la base tient d'une période réservable, lu par `lesOccupations` : la page grise d'avance ce qu'elle refuserait. */
export interface Regles {
  readonly horaires: Horaires; readonly occupations: readonly Occupation[]; readonly capacite: number | null;
  readonly delai?: number | null; readonly horizon?: number | null; readonly fuseau?: string | null;
}
export interface Creneau { readonly debut: Date; readonly fin: Date; readonly libre: boolean }

const CLES = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'] as const;
const MINUTE = 60_000;
/** Le jour de la semaine d'une date AAAA-MM-JJ, en clé d'horaires. */
export const cleDuJour = (jour: string): (typeof CLES)[number] => CLES[new Date(`${jour}T12:00:00Z`).getUTCDay()]!;
/** Une date décalée de n jours (AAAA-MM-JJ). */
export const plusJours = (jour: string, n: number): string => new Date(Date.parse(`${jour}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** L'écart (en minutes) du fuseau à l'instant donné. */
function ecart(ms: number, fuseau: string): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: fuseau, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return Math.round((Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!) - Math.floor(ms / MINUTE) * MINUTE) / MINUTE);
}
/** L'instant d'une heure (HH:MM, « 24:00 » compris) d'un jour, à l'heure du fuseau (Europe/Paris par défaut). PUR. */
export function instantA(jour: string, heure: string, fuseau = 'Europe/Paris'): Date {
  const [a, mo, j] = jour.split('-').map(Number) as [number, number, number];
  const [h, m] = heure.split(':').map(Number) as [number, number];
  const naif = Date.UTC(a, mo - 1, j, h, m);
  const premier = naif - ecart(naif, fuseau) * MINUTE;
  return new Date(naif - ecart(premier, fuseau) * MINUTE);
}

const minutes = (h: string): number => { const [a, b] = h.split(':').map(Number) as [number, number]; return a * 60 + b; };
const enHeure = (n: number): string => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
const permis = (r: Regles, debut: Date, maintenant: number): boolean =>
  debut.getTime() >= maintenant + (r.delai ?? 0) * MINUTE && (r.horizon == null || debut.getTime() <= maintenant + r.horizon * 86_400_000);

/**
 * PURE — les créneaux d'un jour : dans chaque plage d'ouverture, de `pas` en `pas` minutes, ceux de `duree` minutes qui y
 * tiennent ; libre quand la base l'accepterait (assez de place, pas fermé, ni trop tôt ni trop loin).
 */
export function lesCreneaux(r: Regles, jour: string, duree: number, pas = duree, maintenant = Date.now()): Creneau[] {
  const plages = r.horaires === null ? [['00:00', '24:00'] as const] : r.horaires[cleDuJour(jour)] ?? [];
  const f = r.fuseau ?? 'Europe/Paris';
  return plages.flatMap(([de, a]) => {
    const sortie: Creneau[] = [];
    for (let t = minutes(de); t + duree <= minutes(a); t += Math.max(5, pas)) {
      const debut = instantA(jour, enHeure(t), f);
      const fin = instantA(jour, enHeure(t + duree), f);
      sortie.push({ debut, fin, libre: permis(r, debut, maintenant) && estLibre(r.occupations, debut, fin, r.capacite) });
    }
    return sortie;
  });
}

/** PURE — un jour (sans heure) est-il à prendre ? Ouvert, pas complet ni fermé, ni trop tôt ni trop loin. */
export function estUnJourLibre(r: Regles, jour: string, maintenant = Date.now()): boolean {
  const ouvert = r.horaires === null || (r.horaires[cleDuJour(jour)]?.length ?? 0) > 0;
  const f = r.fuseau ?? 'Europe/Paris';
  const debut = instantA(jour, '00:00', f);
  return ouvert && permis(r, debut, maintenant) && estLibre(r.occupations, debut, instantA(plusJours(jour, 1), '00:00', f), r.capacite);
}
