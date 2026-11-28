/**
 * GET /api/calendrier/<projet>/<table>[~<ressource>]/<signe>.ics — LE CALENDRIER SERVI d'une table à période exclusive
 * (`lib/calendriers`) : les périodes prises, les siennes et celles lues ailleurs, de 30 jours en arrière à un an devant,
 * en iCal, que le propriétaire colle dans Airbnb, Booking… L'adresse est signée : elle ne se devine pas. « Réservé » et
 * des dates, rien d'autre (ni qui, ni quoi).
 */
import { createHash } from 'node:crypto';
import { clientDeService } from '@/lib/supabase/service';
import { leProjetServi } from '@/lib/projets/les-projets';
import { leManifesteStocke } from '@/lib/projets/l-arbre-d-un-projet';
import { schemaDuProjet } from '@/lib/relais/le-schema-d-une-app';
import { plateformePour } from '@/lib/relais/agir-pour-un-compte';
import { cleDesJetons } from '@/lib/mcp/les-jetons';
import { uneFenetre } from '@/lib/mcp/les-limites';
import { lireLeFlux } from '@/lib/calendriers/les-calendriers';
import { ecrireLeCalendrier, type PeriodePrise } from '@/lib/calendriers/le-format-ical';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const PROJET = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PAR_FLUX = uneFenetre({ nombre: 120, fenetreMs: 3_600_000 });
const non = (statut: number, texte: string) => new Response(texte, { status: statut, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

export async function GET(_requete: Request, { params }: { params: Promise<{ projet: string; cible: string; signe: string }> }) {
  const { projet: brut, cible, signe } = await params;
  const projet = brut.toLowerCase();
  const cle = cleDesJetons();
  if (!PROJET.test(projet) || !cle) return non(404, 'calendrier inconnu');
  const f = lireLeFlux(cle, projet, decodeURIComponent(cible), signe);
  if (!f) return non(404, 'calendrier inconnu');
  if (!PAR_FLUX.passe(`${projet}:${cible}`).passe) return non(429, 'trop de demandes');
  const base = clientDeService();
  const p = await leProjetServi(base, projet);
  const schema = schemaDuProjet(projet);
  if (!p.lu || !schema) return non(503, 'réessayez dans un instant');
  if (!p.valeur) return non(404, 'calendrier inconnu');
  const m = leManifesteStocke(p.valeur.appJson);
  const table = m.lu ? m.manifeste.tables.find((t) => t.nom === f.table && t.periode?.exclusive) : undefined;
  if (!table) return non(404, 'calendrier inconnu');
  const maintenant = Date.now();
  const r = await plateformePour(base, p.valeur.proprietaire, schema, `${table.nom}_occupations`, {
    p_du: new Date(maintenant - 30 * 86_400_000).toISOString(), p_au: new Date(maintenant + 365 * 86_400_000).toISOString(), p_ressource: f.ressource });
  if (!r.lu) { console.warn(`[calendrier] ${projet.slice(0, 8)} ${table.nom} : ${r.pourquoi}`); return non(503, 'réessayez dans un instant'); }
  const periodes = (((r.valeur as { occupations?: unknown } | null)?.occupations ?? []) as { debut?: unknown; fin?: unknown }[])
    .filter((o): o is PeriodePrise => typeof o.debut === 'string' && typeof o.fin === 'string');
  const texte = ecrireLeCalendrier({ nom: table.libelle, periodes, maintenant: new Date(maintenant).toISOString(),
    uid: (o) => `${createHash('sha256').update(`${projet}:${table.nom}:${o.debut}:${o.fin}`).digest('hex').slice(0, 24)}@vavi.dev` });
  return new Response(texte, { status: 200, headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'no-store', 'content-disposition': 'inline; filename="calendrier.ics"' } });
}
