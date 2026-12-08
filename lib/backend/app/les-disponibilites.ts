/**
 * LES DISPONIBILITÉS D'UNE PÉRIODE EXCLUSIVE — quand on peut réserver (Antoine, 08/12 : « une vraie gestion de planning,
 * les réservations et les disponibilités »). Déclarées dans app.json (`periode.disponibilites`) : les horaires d'ouverture
 * de départ, le pas des créneaux, le délai et l'horizon. La base les tient (`l-integrite-en-base.ts`) ; le propriétaire
 * change ensuite les horaires et ferme des jours dans la console, sans modèle (des DONNÉES de sa base, jamais app.json).
 *
 * Une heure mal écrite (« 9h », « 9:00 ») est RÉPARÉE en « 09:00 » ; une plage vide ou à l'envers est refusée, nommée.
 *
 * Ce qu'il remplace : rien ; une réservation se prenait à toute heure, un jour de fermeture compris.
 */
import { z } from 'zod';

export const JOURS = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'] as const;
export type Jour = (typeof JOURS)[number];
export type Horaires = Partial<Record<Jour, readonly (readonly [string, string])[]>>;

const HEURE = /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/;
/** PURE — « 9h », « 9:00 », « 9h30 », « 09.30 » → « 09:00 », « 09:30 » ; sinon la valeur telle quelle (refusée ensuite). */
export function uneHeure(v: unknown): unknown {
  if (typeof v !== 'string') return v;
  const m = /^\s*(\d{1,2})\s*(?:[:hH.]\s*(\d{2})?)?\s*$/.exec(v);
  return m ? `${m[1]!.padStart(2, '0')}:${m[2] ?? '00'}` : v;
}
const Heure = z.preprocess(uneHeure, z.string().regex(HEURE, 'une heure s’écrit HH:MM (09:00, 18:30)'));
const Plage = z.tuple([Heure, Heure]).refine(([de, a]) => de < a, { message: 'une plage horaire finit après son début (["09:00", "12:00"])' });
export const LesHoraires = z.object(Object.fromEntries(JOURS.map((j) => [j, z.array(Plage).max(6).optional()])) as Record<Jour, z.ZodOptional<z.ZodArray<typeof Plage>>>)
  .strict()
  .describe('les heures d’ouverture de chaque jour (lun, mar, mer, jeu, ven, sam, dim), en plages ["09:00", "12:00"] ; un jour absent ou vide est fermé ; pour des dates sans heure, un jour qui a une plage est ouvert');

export const Disponibilites = z.object({
  horaires: LesHoraires.optional(),
  creneau: z.number().int().min(5).max(1440).optional().describe('la durée d’un créneau en minutes (un rendez-vous de 30) : le pas que les visiteurs choisissent'),
  delai: z.number().int().min(0).max(525600).optional().describe('combien de minutes avant son début une réservation se prend au plus tard (120 : deux heures avant)'),
  horizon: z.number().int().min(1).max(730).optional().describe('jusqu’à combien de jours à l’avance on réserve'),
  fuseau: z.string().default('Europe/Paris').refine((f) => { try { new Intl.DateTimeFormat('fr', { timeZone: f }); return true; } catch { return false; } }, { message: 'un fuseau horaire IANA (Europe/Paris)' })
    .describe('le fuseau des horaires ; par défaut Europe/Paris'),
});
export type LesDisponibilites = z.infer<typeof Disponibilites>;

/** PURE — des horaires venus de la console (un formulaire) : relus par le même schéma, ou la raison du refus. */
export function horairesLus(v: unknown): { lu: true; valeur: Horaires } | { lu: false; pourquoi: string } {
  const r = LesHoraires.safeParse(v);
  if (!r.success) return { lu: false, pourquoi: r.error.issues.map((i) => `${i.path.join('.')} : ${i.message}`).join(' ; ') };
  // Deux plages qui se recouvrent le même jour : refusées, la personne les fusionne.
  for (const j of JOURS) {
    const p = [...(r.data[j] ?? [])].sort((a, b) => a[0].localeCompare(b[0]));
    for (let i = 1; i < p.length; i++) if (p[i]![0] < p[i - 1]![1]) return { lu: false, pourquoi: `${j} : deux plages se recouvrent` };
  }
  return { lu: true, valeur: r.data };
}
