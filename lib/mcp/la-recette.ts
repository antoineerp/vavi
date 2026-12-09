/**
 * LA RECETTE REJOUÉE PAR VAVI (Antoine, 27/11 : « automatique + bouton ») — les parcours du cahier (`src/recette.json`,
 * `lib/parcours/le-cahier.ts`) joués l'un après l'autre sur le build vert de la version courante, par le même navigateur
 * que `try_journey`, sans aucun modèle. Déclenchée après chaque aperçu vert (en arrière-plan) et par le bouton
 * « Rejouer la recette » de la console. Le passage (et la capture de chaque arrêt) est gardé dans le magasin des builds ;
 * la console le montre, l'état du projet le rend à Claude, qui corrige ce qui casse.
 *
 * Un passage à la fois par projet. Rien ne bloque : un parcours rouge est un fait dit (« livrer et dire »).
 */
import { lArbreLu } from '@/lib/projets/le-gabarit-du-projet';
import { CHEMIN_DU_CAHIER, lireLeCahier, type ParcoursJoue, type PassageDeLaRecette } from '@/lib/parcours/le-cahier';
import { laLigne } from '@/lib/parcours/le-parcours';
import { laRecetteDeBase } from '@/lib/parcours/la-recette-de-base';
import type { Magasin } from '@/lib/publication/le-magasin';
import type { Contexte } from './les-gestes';

const racine = (projet: string): string => `recettes/${projet}`;
export const cleDuPassage = (projet: string): string => `${racine(projet)}/dernier.json`;
export const cleDeLaCapture = (projet: string, empreinte: string, i: number): string => `${racine(projet)}/${empreinte}/${i}.jpg`;

const EN_COURS = new Set<string>();
/** Un passage resté « en cours » plus longtemps (le serveur a redémarré) ne compte plus comme en cours. */
const EN_COURS_AU_PLUS_MS = 15 * 60_000;

/** Le passage joué d'UNE version, gardé à part (08/12) : celui de la version en ligne sert de référence au filet (`le-filet.ts`). */
export const cleDuPassageDe = (projet: string, empreinte: string): string => `${racine(projet)}/${empreinte}/passage.json`;

async function poser(m: Magasin, p: PassageDeLaRecette, projet: string): Promise<void> {
  const corps = Buffer.from(JSON.stringify(p));
  await m.poser(cleDuPassage(projet), corps, { type: 'application/json', cache: 'no-store' });
  if (p.etat === 'joue' && p.empreinte) await m.poser(cleDuPassageDe(projet, p.empreinte), corps, { type: 'application/json', cache: 'no-store' }).catch(() => undefined);
}

/**
 * Le passage joué de la version `empreinte` ; `null` : cette version n'a jamais été vérifiée (publiée avant la fin de
 * sa recette, ou avant le 08/12). Le dernier passage sert s'il est celui de cette version.
 */
export async function lePassageDe(m: Magasin, projet: string, empreinte: string, dernier?: PassageDeLaRecette | null): Promise<PassageDeLaRecette | null> {
  if (dernier?.etat === 'joue' && dernier.empreinte === empreinte) return dernier;
  const o = await m.lire(cleDuPassageDe(projet, empreinte));
  if (o === 'absent') return null;
  const p = JSON.parse(o.octets.toString('utf8')) as PassageDeLaRecette;
  return p.etat === 'joue' ? p : null;
}

/** Le dernier passage de la recette d'un projet ; `null` : jamais joué ; une exception : le magasin n'a pas répondu. */
export async function leDernierPassage(m: Magasin, projet: string): Promise<PassageDeLaRecette | null> {
  const o = await m.lire(cleDuPassage(projet));
  if (o === 'absent') return null;
  const p = JSON.parse(o.octets.toString('utf8')) as PassageDeLaRecette;
  return p.etat === 'en_cours' && Date.now() - Date.parse(p.le) > EN_COURS_AU_PLUS_MS
    ? { ...p, etat: 'injoue', raison: 'the run was interrupted (the server restarted): play it again' } : p;
}

/**
 * Joue la recette du projet et garde son passage : la recette de base (chaque page s'ouvre pour qui elle est faite,
 * `la-recette-de-base.ts`), puis les parcours du cahier de Claude. Sans cahier, ou cahier illisible, la base est jouée
 * seule et le passage le dit (Antoine, 08/12). Rend le passage, ou `null` quand il n'y a rien à jouer (un passage déjà
 * en cours, aucun fichier lisible).
 */
export async function jouerLaRecette(c: Contexte, projet: string, declenche: PassageDeLaRecette['declenche']): Promise<PassageDeLaRecette | null> {
  const m = c.magasin;
  if (!m || EN_COURS.has(projet)) return null;
  const f = await c.projets.fichiers(c.compte, projet);
  if (!f.lu) return null;
  const arbre = await lArbreLu(f.valeur, m);
  const cahier = lireLeCahier(f.valeur.get(CHEMIN_DU_CAHIER), arbre.lu ? arbre.manifeste.roles.map((r) => r.nom) : []);
  const le = new Date().toISOString();
  const empreinte = arbre.lu ? arbre.empreinte : '';
  const injoue = async (raison: string): Promise<PassageDeLaRecette> => {
    const p: PassageDeLaRecette = { etat: 'injoue', empreinte, le, parcours: [], raison, declenche };
    await poser(m, p, projet);
    return p;
  };
  if (!arbre.lu) return injoue(`app.json does not hold: ${arbre.erreurs.join(' | ')}`);
  const b = await c.projets.leBuild(c.compte, projet, arbre.empreinte);
  if (!b.lu || !b.valeur?.vert) return injoue('the current version has no green build: build the preview first');
  if (!c.jouer) return injoue('journeys are not available on this vavi server');
  EN_COURS.add(projet);
  try {
    await poser(m, { etat: 'en_cours', empreinte, le, parcours: [], declenche }, projet);
    const joues: ParcoursJoue[] = [];
    const base = laRecetteDeBase(f.valeur, arbre.manifeste.roles);
    const aJouer = [...base.map((x) => ({ ...x, socle: true as const })), ...(cahier.lu ? cahier.parcours.map((x) => ({ ...x, socle: undefined })) : [])];
    const etatDuCahier: PassageDeLaRecette['cahier'] = cahier.lu ? undefined : cahier.absent ? { absent: true } : { erreurs: cahier.erreurs };
    for (const [i, x] of aJouer.entries()) {
      const socle = x.socle ? { socle: true as const } : {};
      const r = await c.jouer(projet, arbre.empreinte, arbre.manifeste, x.etapes, { copie: x.copie, role: x.role })
        .catch((e: unknown) => ({ raison: String((e as Error)?.message ?? e).slice(0, 300) }));
      if ('raison' in r) { joues.push({ nom: x.nom, role: x.role, ok: false, reussies: 0, total: x.etapes.length, arret: null, capture: null, injoue: r.raison, ...socle }); continue; }
      const arret = r.arret ? r.etapes.find((e) => e.n === r.arret!.n) ?? null : null;
      let capture: string | null = null;
      if (r.arret?.capture) {
        capture = cleDeLaCapture(projet, arbre.empreinte, i);
        await m.poser(capture, r.arret.capture, { type: 'image/jpeg', cache: 'no-store' }).catch(() => { capture = null; });
      }
      joues.push({ nom: x.nom, role: x.role, ok: r.arret === null, reussies: r.etapes.filter((e) => e.ok).length, total: x.etapes.length,
        arret: arret ? { n: arret.n, etape: arret.etape || laLigne(x.etapes[arret.n - 1]!), pourquoi: arret.fait, adresse: arret.adresse } : null, capture, ...socle,
        ...(r.gestes?.length ? { gestes: r.gestes } : {}) });
    }
    const p: PassageDeLaRecette = { etat: 'joue', empreinte, le, parcours: joues, declenche, ...(etatDuCahier ? { cahier: etatDuCahier } : {}) };
    await poser(m, p, projet);
    console.log(`[recette] ${projet.slice(0, 8)} ${joues.filter((x) => x.ok).length}/${joues.length} parcours (${declenche})`);
    return p;
  } finally {
    EN_COURS.delete(projet);
  }
}
