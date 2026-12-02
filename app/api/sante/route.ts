/** GET /api/sante — la plateforme répond, et dit sa version et si sa configuration est complète (Supabase et le magasin des builds) ;
 * `?navigateur=oui` essaie en plus le navigateur du serveur (pré-rendu, captures) ; `?banque=oui`, la clé de la banque de
 * photos (26/11 : deux 401 de suite dans une génération, rien ne le montrait). Le courrier des formulaires dit s'il est branché. */
import { NextResponse, type NextRequest } from 'next/server';
import { configurationPublique, cleDeService } from '@/lib/supabase/configuration';
import { lesReglagesDuMagasin } from '@/lib/publication/les-reglages-du-magasin';
import { leDomaineDesApps } from '@/lib/publication/les-adresses-des-apps';
import { lEtatDeLaCle, laRaisonDeLaCle } from '@/lib/comptes/les-jetons';
import { essayerLeNavigateur } from '@/lib/seo/le-pre-rendu';
import { banqueDeLaPlateforme, CleDeLaBanqueRefusee } from '@/lib/images/la-banque';
import { leCourrierDeLaPlateforme } from '@/lib/formulaires/sur-supabase';
import { essayerFly, flyDeLEnvironnement } from '@/lib/domaines/les-certificats';

export const dynamic = 'force-dynamic';

/** Un essai du navigateur au plus par minute : la route est publique, un Chromium par appel se paierait cher. */
let dernierEssai: { readonly a: number; readonly r: Awaited<ReturnType<typeof essayerLeNavigateur>> } | null = null;
async function leNavigateur() {
  if (dernierEssai && Date.now() - dernierEssai.a < 60_000) return { ...dernierEssai.r, essaye_il_y_a_s: Math.round((Date.now() - dernierEssai.a) / 1000) };
  dernierEssai = { a: Date.now(), r: await essayerLeNavigateur() };
  return dernierEssai.r;
}

/** La banque de photos : absente, posée, ou (sur demande, une fois par minute au plus) acceptée ou refusée par la banque. */
let dernierEssaiDeLaBanque: { readonly a: number; readonly r: string } | null = null;
async function laBanque(essayer: boolean): Promise<string> {
  const b = banqueDeLaPlateforme();
  if (!b) return 'absente';
  if (!essayer) return 'posee';
  if (dernierEssaiDeLaBanque && Date.now() - dernierEssaiDeLaBanque.a < 60_000) return dernierEssaiDeLaBanque.r;
  const r = await b.chercher('coffee', 1, new Set()).then(() => 'acceptee',
    (e: unknown) => (e instanceof CleDeLaBanqueRefusee ? `cle_refusee_${e.statut}` : 'injoignable'));
  dernierEssaiDeLaBanque = { a: Date.now(), r };
  return r;
}

/** Les domaines à soi : `absents` sans jeton Fly, `poses` avec, et (sur demande, une fois par minute au plus) `acceptes`
 * quand Fly reconnaît le jeton pour l'app, ou `refuses` (29/11 : rien ne prouvait que le branchement marchait). */
let dernierEssaiDeFly: { readonly a: number; readonly r: string } | null = null;
async function lesDomaines(essayer: boolean): Promise<string> {
  // Derrière Caddy (OVH) : les certificats s'émettent à la première visite d'un hôte demandé.
  if (process.env.VAVI_CERTIFICATS?.trim().toLowerCase() === 'caddy') return 'caddy';
  const f = flyDeLEnvironnement(process.env);
  if (!f) return 'absents';
  if (!essayer) return 'poses';
  if (dernierEssaiDeFly && Date.now() - dernierEssaiDeFly.a < 60_000) return dernierEssaiDeFly.r;
  const r = await essayerFly(f);
  dernierEssaiDeFly = { a: Date.now(), r: r.lu ? 'acceptes' : 'refuses' };
  return dernierEssaiDeFly.r;
}

export async function GET(req: NextRequest) {
  const publique = configurationPublique(process.env);
  const service = cleDeService(process.env);
  const magasin = lesReglagesDuMagasin(process.env);
  const vital = [...(publique.lue ? [] : publique.manque), ...(service.lue ? [] : service.manque)];
  const manque = [...vital, ...(magasin.lu ? [] : magasin.manque)];
  // Sans Supabase le serveur ne sert rien (503, la vérification de santé de l'hébergeur le voit) ; sans magasin il
  // sert la console mais ni aperçu ni publication : dit dans `manque`, sans arrêter la machine.
  // Le navigateur (pré-rendu, captures, mesure de l'accueil) n'est essayé que sur demande : la vérification de santé de
  // l'hébergeur appelle cette route toutes les quelques secondes, et un Chromium par appel la ralentirait.
  const navigateur = req.nextUrl.searchParams.get('navigateur') === 'oui' ? await leNavigateur() : undefined;
  const etatDeLaCle = await lEtatDeLaCle(process.env, publique.lue ? publique.valeur.url : null);
  return NextResponse.json({
    ok: manque.length === 0,
    version: process.env.VAVI_VERSION ?? 'inconnue',
    manque,
    // Où les apps sont servies : à leur hôte (le domaine des apps), ou encore sous /p/ et /s/ de la console (à éviter).
    apps: leDomaineDesApps(process.env) ? 'a_leur_hote' : 'sous_la_console',
    // La clé qui signe les connexions des comptes d'app (`lib/comptes`) : `publiee` quand Supabase la reconnaît.
    cle_des_comptes: etatDeLaCle,
    // Illisible : la forme vue et ce qui manque, jamais la clé.
    ...(etatDeLaCle === 'illisible' ? { cle_des_comptes_pourquoi: laRaisonDeLaCle(process.env.VAVI_CLE_DES_COMPTES) } : {}),
    ...(navigateur ? { navigateur } : {}),
    // Les messages des formulaires partent par e-mail au propriétaire de l'app : `absent`, ils restent dans la console seule.
    courrier_des_formulaires: leCourrierDeLaPlateforme(process.env) ? 'pret' : 'absent',
    banque_de_photos: await laBanque(req.nextUrl.searchParams.get('banque') === 'oui'),
    domaines_a_soi: await lesDomaines(req.nextUrl.searchParams.get('fly') === 'oui'),
  }, { status: vital.length === 0 ? 200 : 503 });
}
