/**
 * LES DISPONIBILITÉS, TENUES PAR LA BASE — pour toute table à période `exclusive` (`app/les-disponibilites.ts`).
 *
 * - `disponibilites` (table de la plateforme, une ligne par table et par ressource, '' pour toutes) garde les horaires
 *   d'ouverture : ceux d'app.json (`par = 'declaration'`, réécrits à chaque pose) jusqu'à ce que le propriétaire les
 *   change dans la console (`par = 'console'`, gardés ensuite, quoi que dise app.json). Des horaires nuls : toujours ouvert.
 * - Une FERMETURE (congés, travaux, une chambre hors service) est une période prise dans `occupations_externes`, source
 *   `FERMETURE`, son motif dans `uid` : la base la refuse déjà comme une période prise ailleurs, `<table>_occupations` la
 *   rend aux pages, le calendrier iCal servi la montre à Airbnb ou Booking, et le paiement la relit.
 * - Le déclencheur `<table>_occupe` refuse (23P01) une ligne qui naît ou change de dates hors des horaires, trop tard
 *   (`delai`) ou trop loin (`horizon`). Le propriétaire dans la console (le rôle `service_role`) passe outre : une
 *   réservation prise au téléphone un dimanche reste la sienne. Une fermeture, elle, vaut pour tous.
 *   · des dates sans heure : chaque jour occupé est un jour ouvert (en nuits, de l'arrivée à la veille du départ) ;
 *   · des dates avec heure : sur un même jour, la période tient dans UNE plage ; sur plusieurs, elle commence et finit
 *     dans une plage de son jour (une location prise et rendue aux heures d'ouverture).
 *
 * Ce qu'il remplace : rien ; une réservation se prenait à toute heure, un jour de fermeture compris.
 */
import type { TableDeLaBase } from '../app/la-commande';
import { JOURS } from '../app/les-disponibilites';
import { cite } from './sql';

type Table = TableDeLaBase;

/** La source d'une fermeture dans `occupations_externes`. */
export const SOURCE_D_UNE_FERMETURE = 'FERMETURE';

const lesJours = `array[${JOURS.map(cite).join(', ')}]`;

/** Ce que la table de la plateforme et ses fonctions communes posent, une fois par schéma (rejouable). */
function leSocle(s: string): string[] {
  const D = `${s}.disponibilites`;
  return [
    `create table if not exists ${D} (table_nom text not null, ressource text not null default '', horaires jsonb,`
      + ` par text not null default 'declaration' check (par in ('declaration', 'console')), change_le timestamptz not null default now(), primary key (table_nom, ressource));`,
    `alter table ${D} enable row level security;`, `alter table ${D} force row level security;`, `revoke all on ${D} from anon, authenticated;`,
    // Une plage [de, a] du jour `j` contient-elle [p_de, p_a] ? '24:00' ferme la journée.
    [`create or replace function ${s}.disponibilites_ouvert(p_h jsonb, p_j date, p_de time, p_a time) returns boolean`,
      `language sql immutable set search_path = '' as $fn$`,
      `  select p_h is null or exists (select 1 from jsonb_array_elements(coalesce(p_h -> (${lesJours})[extract(isodow from p_j)::int], '[]'::jsonb)) x`,
      `    where (x ->> 0)::time <= p_de and p_a <= (x ->> 1)::time) $fn$;`].join('\n'),
    `revoke all on function ${s}.disponibilites_ouvert(jsonb, date, time, time) from public;`,
    // Pour des dates sans heure : un jour est ouvert quand il a au moins une plage.
    [`create or replace function ${s}.disponibilites_jour_ouvert(p_h jsonb, p_j date) returns boolean language sql immutable set search_path = '' as $fn$`,
      `  select p_h is null or jsonb_array_length(coalesce(p_h -> (${lesJours})[extract(isodow from p_j)::int], '[]'::jsonb)) > 0 $fn$;`].join('\n'),
    `revoke all on function ${s}.disponibilites_jour_ouvert(jsonb, date) from public;`,
  ];
}

/** Les horaires qui valent pour une ressource : les siens, sinon ceux de toutes. Expression SQL. */
const horairesDe = (s: string, t: Table, ressource: string): string =>
  `(select d.horaires from ${s}.disponibilites d where d.table_nom = ${cite(t.nom)} and d.ressource in (coalesce(${ressource}, ''), '') order by d.ressource desc limit 1)`;

/** Les lignes du déclencheur `<table>_occupe`, avant le compte des places : rien quand la table n'a pas de disponibilités. */
export function lesGardesDesDisponibilites(s: string, t: Table): string[] {
  const p = t.periode;
  const d = p?.disponibilites;
  if (!p || !d) return [];
  const type = (n: string) => t.champs.find((c) => c.nom === n)?.type;
  const enDates = type(p.debut) === 'date' && type(p.fin) === 'date';
  const enNuits = enDates && Boolean(p.nuits);
  const f = cite(d.fuseau);
  const res = p.ressource ? `new.${p.ressource}::text` : 'null';
  const debut = enDates ? `(new.${p.debut}::timestamp at time zone ${f})` : `new.${p.debut}::timestamptz`;
  const lignes = [
    `  if coalesce(current_setting('role', true), '') <> 'service_role' and (tg_op = 'INSERT' or new.${p.debut} is distinct from old.${p.debut} or new.${p.fin} is distinct from old.${p.fin}${p.ressource ? ` or new.${p.ressource} is distinct from old.${p.ressource}` : ''}) then`,
    `    v_h := ${horairesDe(s, t, res)};`,
  ];
  if (enDates) {
    lignes.push(
      `    if exists (select 1 from generate_series(new.${p.debut}::timestamp, (new.${p.fin}${enNuits ? ' - 1' : ''})::timestamp, interval '1 day') g(j)`,
      `               where not ${s}.disponibilites_jour_ouvert(v_h, g.j::date)) then`,
      `      raise exception '% : fermé à l’une de ces dates', ${cite(t.libelle)} using errcode = '23P01';`,
      '    end if;');
  } else {
    lignes.push(
      `    v_de := new.${p.debut}::timestamptz at time zone ${f};`,
      `    v_a := new.${p.fin}::timestamptz at time zone ${f};`,
      // Une fin à minuit pile finit le jour d'avant, à 24:00.
      `    if v_a::time = '00:00' and v_a::date = v_de::date + 1 then v_af := '24:00'; v_aj := v_de::date; else v_af := v_a::time; v_aj := v_a::date; end if;`,
      `    if (v_aj = v_de::date and not ${s}.disponibilites_ouvert(v_h, v_de::date, v_de::time, v_af))`,
      `       or (v_aj <> v_de::date and not (${s}.disponibilites_ouvert(v_h, v_de::date, v_de::time, v_de::time) and ${s}.disponibilites_ouvert(v_h, v_aj, v_af, v_af))) then`,
      `      raise exception '% : en dehors des horaires d’ouverture', ${cite(t.libelle)} using errcode = '23P01';`,
      '    end if;');
  }
  if (d.delai !== undefined) lignes.push(
    `    if ${debut} < now() + interval '${d.delai} minutes' then`,
    `      raise exception '% : trop tard pour réserver cette période (au plus tard ${d.delai} minutes avant)', ${cite(t.libelle)} using errcode = '23P01';`,
    '    end if;');
  if (d.horizon !== undefined) lignes.push(
    `    if ${debut} > now() + interval '${d.horizon} days' then`,
    `      raise exception '% : trop loin pour réserver (au plus ${d.horizon} jours à l’avance)', ${cite(t.libelle)} using errcode = '23P01';`,
    '    end if;');
  lignes.push('  end if;');
  return lignes;
}

/** Les variables que ces gardes lisent, déclarées dans le déclencheur. */
export const VARIABLES_DES_GARDES = 'v_h jsonb; v_de timestamp; v_a timestamp; v_af time; v_aj date;';

/**
 * PUR — ce que la pose de la base écrit pour une table à période exclusive : le socle, les horaires d'app.json, les
 * fonctions de la console (sous la marque de la plateforme seule) ; et le message d'une fermeture.
 */
export function sqlDesDisponibilites(s: string, t: Table): string[] {
  const p = t.periode;
  if (!p?.exclusive) return [];
  const D = `${s}.disponibilites`;
  const E = `${s}.occupations_externes`;
  const T = cite(t.nom);
  const h = p.disponibilites?.horaires;
  const marque = "  if coalesce(current_setting('vavi.plateforme', true), '') <> 'oui' then raise exception 'disponibilités : réservé à la plateforme' using errcode = '42501'; end if;";
  const fonction = (nom: string, args: string, rend: string, corps: string[]): string[] => [
    [`create or replace function ${s}.${t.nom}_${nom}(${args}) returns ${rend} language plpgsql volatile security definer set search_path = '' as $fn$`, ...corps, 'end $fn$;'].join('\n'),
    `revoke all on function ${s}.${t.nom}_${nom}(${args.replace(/p_\w+ /g, '')}) from public, anon;`,
    `grant execute on function ${s}.${t.nom}_${nom}(${args.replace(/p_\w+ /g, '')}) to authenticated;`,
  ];
  return [
    ...leSocle(s),
    // Les horaires d'app.json : réécrits tant que le propriétaire ne les a pas changés ; retirés d'app.json, oubliés.
    h ? `insert into ${D} (table_nom, ressource, horaires) values (${T}, '', ${cite(JSON.stringify(h))}::jsonb)`
        + ` on conflict (table_nom, ressource) do update set horaires = excluded.horaires, change_le = now() where ${D}.par = 'declaration';`
      : `delete from ${D} where table_nom = ${T} and par = 'declaration';`,
    ...fonction('disponibilites', '', 'jsonb', ['begin', marque,
      `  return jsonb_build_object('horaires', coalesce((select jsonb_agg(jsonb_build_object('ressource', d.ressource, 'horaires', d.horaires, 'par', d.par) order by d.ressource) from ${D} d where d.table_nom = ${T}), '[]'::jsonb),`,
      `    'fermetures', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'ressource', e.ressource, 'debut', e.debut, 'fin', e.fin, 'motif', e.uid) order by e.debut) from ${E} e`,
      `      where e.table_nom = ${T} and e.source = ${cite(SOURCE_D_UNE_FERMETURE)} and e.fin > now() - interval '1 day'), '[]'::jsonb));`]),
    ...fonction('horaires', 'p_ressource text, p_horaires jsonb', 'boolean', ['begin', marque,
      "  if p_horaires is not null and (jsonb_typeof(p_horaires) <> 'object' or exists (select 1 from jsonb_object_keys(p_horaires) k where k <> all(" + lesJours + '))) then',
      "    raise exception 'disponibilités : des horaires par jour (lun … dim)' using errcode = '22023';",
      '  end if;',
      // Une ressource sans horaires à elle reprend ceux de toutes ; toutes sans horaires : toujours ouvert.
      `  if p_horaires is null and coalesce(p_ressource, '') <> '' then delete from ${D} where table_nom = ${T} and ressource = p_ressource; return true; end if;`,
      `  insert into ${D} (table_nom, ressource, horaires, par) values (${T}, coalesce(p_ressource, ''), p_horaires, 'console')`,
      `    on conflict (table_nom, ressource) do update set horaires = excluded.horaires, par = 'console', change_le = now();`,
      '  return true;']),
    ...fonction('fermer', 'p_ressource text, p_debut timestamptz, p_fin timestamptz, p_motif text', 'bigint', ['declare v_id bigint;', 'begin', marque,
      "  if p_debut is null or p_fin is null or p_fin <= p_debut or p_fin - p_debut > interval '400 days' then",
      "    raise exception 'disponibilités : une fermeture finit après son début, 400 jours au plus' using errcode = '22023';",
      '  end if;',
      `  insert into ${E} (table_nom, ressource, source, uid, debut, fin) values (${T}, nullif(p_ressource, ''), ${cite(SOURCE_D_UNE_FERMETURE)}, left(nullif(btrim(coalesce(p_motif, '')), ''), 200), p_debut, p_fin)`,
      '    returning id into v_id;',
      '  return v_id;']),
    ...fonction('rouvrir', 'p_id bigint', 'boolean', ['begin', marque,
      `  delete from ${E} where id = p_id and table_nom = ${T} and source = ${cite(SOURCE_D_UNE_FERMETURE)};`,
      '  return found;']),
  ];
}

/** Les horaires d'une ressource rendus par `<table>_occupations` (pour griser d'avance ce que la base refuserait). */
export const lesHorairesServis = (s: string, t: Table, ressource: string): string => horairesDe(s, t, ressource);
