/**
 * LE FORMAT iCAL (RFC 5545) — ce qu'Airbnb, Booking, Abritel, Google Agenda et les autres échangent pour dire qu'un bien
 * est pris : écrire les périodes occupées d'une table en `.ics`, lire celles d'un calendrier extérieur. PUR.
 *
 * Écrire : chaque période devient un évènement « Réservé », sans nom ni donnée de la personne. Une période en dates
 * (`DTSTART;VALUE=DATE`) garde ses dates : la fin est exclue, comme le jour de départ d'une nuitée.
 * Lire : seuls les évènements à début et fin sont gardés ; une date seule vaut la journée ; un évènement annulé ne
 * bloque rien. Un fichier qui n'est pas un calendrier est REFUSÉ, jamais lu comme « rien n'est pris » : un calendrier
 * vide libérerait toutes les nuits.
 *
 * Neuf dans vavi (Antoine, 28/11 : un appartement loué sur son site, sur Airbnb et sur Booking).
 */
export type Issue<T> = { readonly lu: true; readonly valeur: T } | { readonly lu: false; readonly pourquoi: string };

/** Une période prise : instants ISO, la fin exclue. */
export interface PeriodePrise { readonly debut: string; readonly fin: string }
export interface PeriodeLue extends PeriodePrise { readonly uid: string | null }

export const EVENEMENTS_AU_PLUS = 5000;
export const OCTETS_AU_PLUS = 2 * 1024 * 1024;

const JOUR = /^(\d{4})(\d{2})(\d{2})$/;
const INSTANT = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/;

/** Un texte iCal échappé (RFC 5545 §3.3.11). */
const echapper = (t: string): string => t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Une ligne repliée à 75 octets (§3.1). */
function replier(ligne: string): string {
  const morceaux: string[] = [];
  let reste = ligne;
  while (Buffer.byteLength(reste, 'utf8') > 75) {
    let n = 75;
    while (Buffer.byteLength(reste.slice(0, n), 'utf8') > 75) n--;
    morceaux.push(reste.slice(0, n));
    reste = ` ${reste.slice(n)}`;
  }
  morceaux.push(reste);
  return morceaux.join('\r\n');
}

const enJour = (iso: string): string => iso.slice(0, 10).replace(/-/g, '');
const enInstant = (iso: string): string => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
/** Une période qui commence et finit à minuit UTC se dit en dates : c'est ainsi que la base pose une nuitée. */
const enDates = (p: PeriodePrise): boolean => /T00:00:00(\.000)?(Z|\+00:00)$/.test(new Date(p.debut).toISOString()) && /T00:00:00(\.000)?Z$/.test(new Date(p.fin).toISOString());

/** Le calendrier `.ics` des périodes prises. `uid` les nomme de façon stable (un même évènement d'un relevé à l'autre). */
export function ecrireLeCalendrier(o: { readonly nom: string; readonly periodes: readonly PeriodePrise[]; readonly uid: (p: PeriodePrise) => string; readonly maintenant: string }): string {
  const lignes = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//vavi//calendrier//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${echapper(o.nom)}`];
  for (const p of o.periodes.slice(0, EVENEMENTS_AU_PLUS)) {
    const dates = enDates(p);
    lignes.push('BEGIN:VEVENT', `UID:${echapper(o.uid(p))}`, `DTSTAMP:${enInstant(o.maintenant)}`,
      dates ? `DTSTART;VALUE=DATE:${enJour(new Date(p.debut).toISOString())}` : `DTSTART:${enInstant(p.debut)}`,
      dates ? `DTEND;VALUE=DATE:${enJour(new Date(p.fin).toISOString())}` : `DTEND:${enInstant(p.fin)}`,
      'SUMMARY:Réservé', 'TRANSP:OPAQUE', 'END:VEVENT');
  }
  lignes.push('END:VCALENDAR');
  return `${lignes.map(replier).join('\r\n')}\r\n`;
}

/** Une valeur de date iCal en instant ISO ; une date seule vaut minuit UTC de ce jour ; une heure locale (TZID) est lue comme UTC. */
function lInstant(valeur: string): { readonly iso: string; readonly jour: boolean } | null {
  const v = valeur.trim();
  const j = JOUR.exec(v);
  if (j) return { iso: `${j[1]}-${j[2]}-${j[3]}T00:00:00.000Z`, jour: true };
  const i = INSTANT.exec(v);
  if (!i) return null;
  const d = new Date(`${i[1]}-${i[2]}-${i[3]}T${i[4]}:${i[5]}:${i[6]}Z`);
  return Number.isNaN(d.getTime()) ? null : { iso: d.toISOString(), jour: false };
}

/** Les lignes dépliées (§3.1), chacune en nom, paramètres et valeur. */
function lesLignes(texte: string): { readonly nom: string; readonly params: string; readonly valeur: string }[] {
  const brutes = texte.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
  return brutes.flatMap((l) => {
    const deux = l.indexOf(':');
    if (deux <= 0) return [];
    const tete = l.slice(0, deux);
    const pv = tete.indexOf(';');
    return [{ nom: (pv < 0 ? tete : tete.slice(0, pv)).toUpperCase(), params: pv < 0 ? '' : tete.slice(pv + 1), valeur: l.slice(deux + 1) }];
  });
}

/** Les périodes prises d'un calendrier extérieur. */
export function lireLeCalendrier(texte: string): Issue<readonly PeriodeLue[]> {
  if (Buffer.byteLength(texte, 'utf8') > OCTETS_AU_PLUS) return { lu: false, pourquoi: 'the calendar weighs more than 2 MB' };
  const lignes = lesLignes(texte);
  if (!lignes.some((l) => l.nom === 'BEGIN' && l.valeur.trim().toUpperCase() === 'VCALENDAR')) return { lu: false, pourquoi: 'this address does not give an iCal calendar (no BEGIN:VCALENDAR)' };
  const periodes: PeriodeLue[] = [];
  let ev: { debut?: { iso: string; jour: boolean } | null; fin?: { iso: string; jour: boolean } | null; uid?: string; annule?: boolean } | null = null;
  for (const l of lignes) {
    const v = l.valeur.trim();
    if (l.nom === 'BEGIN' && v.toUpperCase() === 'VEVENT') ev = {};
    else if (l.nom === 'END' && v.toUpperCase() === 'VEVENT' && ev) {
      const debut = ev.debut;
      // Sans fin : une date seule vaut sa journée (§3.6.1) ; un instant seul ne bloque rien.
      const fin = ev.fin ?? (debut?.jour ? { iso: new Date(Date.parse(debut.iso) + 86_400_000).toISOString(), jour: true } : null);
      if (debut && fin && !ev.annule && Date.parse(fin.iso) > Date.parse(debut.iso)) periodes.push({ debut: debut.iso, fin: fin.iso, uid: ev.uid ?? null });
      if (periodes.length > EVENEMENTS_AU_PLUS) return { lu: false, pourquoi: `the calendar holds more than ${EVENEMENTS_AU_PLUS} events` };
      ev = null;
    } else if (ev) {
      if (l.nom === 'DTSTART') ev.debut = lInstant(v);
      else if (l.nom === 'DTEND') ev.fin = lInstant(v);
      else if (l.nom === 'UID') ev.uid = v.slice(0, 200);
      else if (l.nom === 'STATUS' && v.toUpperCase() === 'CANCELLED') ev.annule = true;
    }
  }
  return { lu: true, valeur: periodes };
}
