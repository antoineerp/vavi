/**
 * LE CONTEXTE RÉEL DU SERVEUR MCP — les dépendances des gestes branchées sur la plateforme : la base sous la clé de
 * service (projets, pose de la base), le magasin des builds, l'atelier, les paquets du gabarit. Serveur seulement.
 */
import 'server-only';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { clientDeService } from '@/lib/supabase/service';
import { projetsSurSupabase } from '@/lib/projets/les-projets';
import { magasinS3 } from '@/lib/publication/le-magasin';
import { racineDuBuild } from '@/lib/publication/publier';
import { poserLEnvironnement, servirUnDist } from '@/lib/publication/servir';
import { leDomaineDesApps } from '@/lib/publication/les-adresses-des-apps';
import { construireLApp } from '@/lib/atelier/construire';
import { enFile } from '@/lib/atelier/la-file';
import { DOSSIER_DU_GABARIT } from '@/squelette/registre';
import { lesPaquetsDuGabarit, type Refus } from '@/lib/consignes';
import { adresseDeLaPlateforme } from './l-adresse';
import { ouvrirUnSecret, scellerUnSecret } from './les-jetons';
import { lesFichiersDansLaPage, lesFichiersEnEntier } from './la-vue';
import { avecUneMemoire, etatSurSupabase, type EtatDeLAcces } from './l-etat-de-l-acces';
import { branchementsSurSupabase, dansLaPortee, type Branchements, type Portee } from './la-portee';
import { configurationPublique } from '@/lib/supabase/configuration';
import { schemaDuProjet } from '@/lib/relais/le-schema-d-une-app';
import { ouvrirLeNavigateur, preRendre } from '@/lib/seo/le-pre-rendu';
import { jetonsDeLaPeau, lInitiale } from '@/lib/design/la-peau';
import { capturer, type NavigateurAPhotographier } from '@/lib/seo/les-captures';
import { jouerLeParcours, BASE_DU_PARCOURS, type NavigateurDuParcours } from '@/lib/parcours/le-parcours';
import { avecUneCopie } from '@/lib/parcours/la-copie';
import { laRouteDeLaCopie, type GestesDeLaCopie } from '@/lib/parcours/la-plateforme-de-la-copie';
import { entrer, envoyerUnLien, rafraichir, sInscrire, sortir, unCodeDuProprietaire, type Dependances as DependancesDesComptes, type Issue as IssueDesComptes } from '@/lib/comptes/les-comptes';
import { magasinSurSupabase } from '@/lib/comptes/sur-supabase';
import { chiffrerLePanier } from '@/lib/vente/la-vente';
import type { Manifeste } from '@/lib/backend/app/manifeste';
import { laCleDesComptes, signerUnJeton, DUREE_DU_JETON_S } from '@/lib/comptes/les-jetons';
import type { ContexteDuServeur } from './le-serveur';
import { abonnementsSurSupabase } from '@/lib/abonnements/sur-supabase';
import { lEtatDuCompte, laVueDeLAbonnement, leDroitDePublier, poserLEssaiDuDroit } from '@/lib/abonnements/l-abonnement';
import { boiteSurSupabase, lesVisites } from '@/lib/formulaires/sur-supabase';
import { leManifesteStocke } from '@/lib/projets/l-arbre-d-un-projet';
import { banqueDeLaPlateforme } from '@/lib/images/la-banque';
import { leSecretScelle } from '@/lib/projets/les-projets';
import { lOperateur } from '@/lib/capacites/le-sms';
import { brancherLeNumero, lAdresseDeLEntrant } from '@/lib/capacites/le-telephone';
import { leDeclencheurDEssai } from '@/lib/agents/l-appel-entrant';
import { faireTournerUnAgent } from '@/lib/agents/l-agent-reel';
import { nommerLeSite } from '@/lib/domaines/les-noms';
import { envoyerSansCompte } from '@/lib/relais/l-envoi-sans-compte';
import { agirPourUnCompte } from '@/lib/relais/agir-pour-un-compte';
import { sansLesChampsDuJugement } from '@/lib/formulaires/le-jugement';
import { plateformePour } from '@/lib/relais/agir-pour-un-compte';
import { joindreUnePiece, SEAU_DES_PIECES, type DependancesDesPieces } from '@/lib/capacites/les-pieces-jointes';
import { lesLignesDesignees } from '@/lib/capacites/le-fichier-d-une-adresse';
import { donneesSurSupabase } from '@/lib/donnees/sur-supabase';
import { lesDroitsDeLInvite, lesProjetsPartages } from '@/lib/projets/les-invites';
import type { LignesDuProjet } from './les-gestes';

const REFUS_PRECEDENTS = new Map<string, Refus>();
const LANGUES_DES_COMPTES = new Map<string, string>();
let gabarit: string | null = null;
const leGabarit = (): string => (gabarit ??= readFileSync(join(DOSSIER_DU_GABARIT, 'package.json'), 'utf8'));

/** La langue du compte (`user_metadata.langue`), lue une fois par processus ; `en` par défaut. */
async function laLangue(base: ReturnType<typeof clientDeService>, compte: string): Promise<string> {
  const connue = LANGUES_DES_COMPTES.get(compte);
  if (connue) return connue;
  const u = await base.auth.admin.getUserById(compte);
  const l = typeof u.data.user?.user_metadata?.langue === 'string' ? u.data.user.user_metadata.langue : 'en';
  if (!u.error) LANGUES_DES_COMPTES.set(compte, l);
  return l;
}

/** Les premières fois déjà notées par ce processus : la base n'est appelée qu'une fois par compte et par étape. */
const PREMIERES_FOIS_NOTEES = new Set<string>();

/**
 * Les routes de la plateforme jouées sur une copie de parcours : ses comptes (inscription sans validation, aucun
 * courriel envoyé), son panier chiffré au prix de la copie, sous l'app.json joué (`la-plateforme-de-la-copie`).
 */
function lesGestesDeLaCopie(base: ReturnType<typeof clientDeService>, cle: NonNullable<ReturnType<typeof laCleDesComptes>>, id: string, schema: string, m: Manifeste, proprietaire: string): GestesDeLaCopie {
  const d: DependancesDesComptes = { magasin: magasinSurSupabase(base), cle, maintenant: () => Date.now(), courrier: async () => true };
  const ctx = { app: schema, nomDeLApp: m.nom, langue: m.langues.principale, retour: '/' };
  const rendu = <T,>(r: IssueDesComptes<T>) => (r.ok ? { statut: 200, corps: r.valeur as unknown } : { statut: 400, corps: { error: r.refus } });
  const texte = (x: unknown, max = 300) => (typeof x === 'string' ? x.slice(0, max) : '');
  return {
    async comptes(geste, c) {
      switch (geste) {
        case 'inscrire': return rendu(await sInscrire(d, { ...ctx, email: texte(c.email), motDePasse: texte(c.motDePasse, 200), sansValidation: true }));
        case 'entrer': return rendu(await entrer(d, { app: schema, email: texte(c.email), motDePasse: texte(c.motDePasse, 200), sansValidation: true }));
        case 'lien': return rendu(await envoyerUnLien(d, { ...ctx, email: texte(c.email), nature: 'entrer' }));
        case 'oublie': return rendu(await envoyerUnLien(d, { ...ctx, email: texte(c.email), nature: 'mot_de_passe' }));
        case 'rafraichir': return rendu(await rafraichir(d, { app: schema, rafraichir: texte(c.rafraichir, 200) }));
        default: return rendu(await sortir(d, { rafraichir: texte(c.rafraichir, 200) }));
      }
    },
    panier: (c) => chiffrerLePanier({
      rpc: (f, a) => base.rpc(f, a), leProjet: async () => ({ lu: true, valeur: { proprietaire, appJson: JSON.stringify(m) } }),
      leCompte: async () => null, secretDuWebhook: null, stripe: () => Promise.reject(new Error('no Stripe in a journey')), journal: (l) => console.error(l),
    }, id, c),
    depot: (brut) => {
      const o = brut && typeof brut === 'object' ? brut as { table?: unknown; ligne?: unknown } : {};
      const ligne = o.ligne && typeof o.ligne === 'object' ? sansLesChampsDuJugement(o.ligne as Record<string, unknown>) : o.ligne;
      return envoyerSansCompte(m, schema, { table: o.table, ligne }, [], { relais: (f, a) => agirPourUnCompte(base, proprietaire, f, a) });
    },
  };
}

/**
 * Les lignes des apps pour `attach_files` (09/12) : une ligne désignée par ses valeurs (lue par le chemin de la console),
 * un fichier rangé par le chemin des pièces jointes (`joindreUnePiece`, la base décide sous la RLS du propriétaire), dans
 * le seau privé des pièces, créé s'il manque.
 */
function lesLignesReelles(base: ReturnType<typeof clientDeService>): LignesDuProjet {
  const seau = () => base.storage.from(SEAU_DES_PIECES);
  const pieces: DependancesDesPieces = {
    schema: async (projet) => { const s = schemaDuProjet(projet); return s ? { lu: true, valeur: s } : { lu: false, pourquoi: 'projet inconnu' }; },
    base: (c, s, f, a) => plateformePour(base, c, s, f, a),
    async deposer(chemin, octets, type) {
      const envoyer = () => seau().upload(chemin, octets, { contentType: type || 'application/octet-stream', upsert: false });
      let { error } = await envoyer();
      if (error && /bucket.*not.*found|not.*found.*bucket/i.test(error.message)) {
        await base.storage.createBucket(SEAU_DES_PIECES, { public: false });
        ({ error } = await envoyer());
      }
      return error ? error.message : null;
    },
    async lire(chemin) {
      const { data, error } = await seau().download(chemin);
      if (error) return /not.?found|404|400/i.test(error.message) ? { lu: true, valeur: null } : { lu: false, pourquoi: error.message };
      return { lu: true, valeur: new Uint8Array(await data.arrayBuffer()) };
    },
    async supprimer(chemins) {
      if (chemins.length === 0) return null;
      const { error } = await seau().remove([...chemins]);
      return error ? error.message : null;
    },
  };
  const donnees = donneesSurSupabase(base);
  return {
    async trouver(projet, table, egal) {
      const schema = schemaDuProjet(projet);
      if (!schema) return { lu: false, pourquoi: 'projet inconnu' };
      const premiere = Object.values(egal).find((v) => v.trim()) ?? '';
      const l = await donnees.lire(schema, table, { cherche: premiere.trim().slice(0, 200), limite: 200 });
      return l.lu ? { lu: true, valeur: lesLignesDesignees(l.valeur.lignes, egal) } : l;
    },
    joindre: (projet, compte, cible, fichier) => joindreUnePiece(projet, compte, cible, fichier, pieces),
  };
}

/** `portee` : le seul projet qu'un branchement lié ouvre (`la-portee.ts`) ; absente, tous les projets du compte. */
/** `courriel` : l'adresse du compte qui appelle ; au connecteur commun, ses projets partagés sont listés (22/12). */
export async function leContexteReel(compte: string, portee?: Portee, o: { readonly courriel?: string | null } = {}): Promise<ContexteDuServeur> {
  const base = clientDeService();
  const projets = dansLaPortee(projetsSurSupabase(base), portee);
  const magasin = magasinS3();
  /** Le code d'entrée du propriétaire dans son app (`unCodeDuProprietaire`), son adresse lue de son compte vavi ;
   * `null` : une app sans compte, ou rien de lisible (la porte s'affiche, comme avant). */
  async function leCodeDuProprietaire(projet: string, app: string): Promise<string | null> {
    const cle = laCleDesComptes(process.env);
    const f = await projets.fichiers(compte, projet);
    const m = f.lu ? leManifesteStocke(f.valeur.get('app.json')) : null;
    if (!cle || !m?.lu || m.manifeste.roles.length === 0) return null;
    const u = await base.auth.admin.getUserById(compte);
    const email = u.error ? null : u.data.user?.email ?? null;
    if (!email) return null;
    const r = await unCodeDuProprietaire({ magasin: magasinSurSupabase(base), cle, maintenant: () => Date.now(), courrier: null }, { app, email });
    return r.ok ? r.valeur : null;
  }
  return {
    langue: await laLangue(base, compte),
    noter(etape) {
      const cle = `${compte}|${etape}`;
      if (PREMIERES_FOIS_NOTEES.has(cle)) return;
      void Promise.resolve(base.rpc('vavi_noter_une_premiere_fois', { p_compte: compte, p_etape: etape })).then((r) => {
        if (r.error) console.error(`[premier-site] ${etape} non notée : ${r.error.message}`); else PREMIERES_FOIS_NOTEES.add(cle);
      }, (e: unknown) => console.error(`[premier-site] ${etape} non notée : ${String(e)}`));
    },
    compter(outil, refus) {
      if (!/^[a-z_]{1,40}$/.test(outil)) return;
      void Promise.resolve(base.rpc('vavi_compter_un_appel', { p_compte: compte, p_outil: outil, p_refus: refus })).then((r) => {
        if (r.error) console.error(`[activité] ${outil} non compté : ${r.error.message}`);
      }, (e: unknown) => console.error(`[activité] ${outil} non compté : ${String(e)}`));
    },
    gabaritPackageJson: leGabarit(),
    async noteDuChantier(id) {
      const p = await projets.lire(compte, id);
      const ch = p.lu ? p.valeur?.chantier : null;
      if (!ch) return null;
      return [`# ${ch.intention}`, '', `Opened ${ch.ouvertLe}, ${ch.gestes} change(s), last at ${ch.dernierGesteLe}.`, '',
        '## Done', ...(ch.fait.length ? ch.fait.map((f) => `- ${f}`) : ['- nothing yet']), '', '## Still to do', ch.reste ?? 'not noted'].join('\n');
    },
    outils: {
      compte, projets, base, magasin: magasin.lu ? magasin.magasin : null,
      ...(portee ? { portee, branchements: lesBranchementsReels() } : {}),
      ...(o.courriel && (!portee || (portee.projet === null && !portee.invite)) ? { partages: async () => {
        const r = await lesProjetsPartages(base, o.courriel!);
        return r.lu ? r.valeur.map((x) => ({ id: x.id, nom: x.nom, claude: x.droits.includes('claude') })) : null;
      } } : {}),
      lignes: lesLignesReelles(base),
      construire: (arbre, b) => enFile('build', () => construireLApp(arbre, b)),
      preRendre: (projet, dist, m) => enFile('pré-rendu', async () => {
        const publique = configurationPublique(process.env);
        const schema = schemaDuProjet(projet);
        if (!publique.lue || !schema) return null;
        // Le logo déposé (« Gérer le contenu ») est dessiné en icône d'écran d'accueil : son hôte seul s'ajoute au réseau permis.
        const logo = m.direction.logo ?? null;
        const o = await ouvrirLeNavigateur([publique.valeur.url, ...(logo ? [new URL(logo).origin] : [])]);
        // La raison remonte au résultat de `build_preview` (« failed: … ») : sans elle, rien ne dit pourquoi le pré-rendu manque.
        if ('raison' in o) throw new Error(`no browser: ${o.raison}`);
        const j = jetonsDeLaPeau(m.direction);
        return preRendre(o.navigateur, dist, { env: { supabaseUrl: publique.valeur.url, cleAnonyme: publique.valeur.cleAnonyme, schema, projet },
          app: { nom: m.nom, description: m.description, langue: m.langues.principale, autres: m.langues.autres, editeur: m.editeur ?? null },
          installation: { nom: m.nom, description: m.description, langue: m.langues.principale, fond: j.FOND!, theme: j.FOND!,
            icone: { initiale: lInitiale(m.nom), accent: j.ACCENT!, surAccent: j.SUR_ACCENT!, fond: j.FOND!, logo } } });
      }),
      capturer: (projet, dist, m, pages) => enFile('captures', async () => {
        const publique = configurationPublique(process.env);
        const schema = schemaDuProjet(projet);
        if (!publique.lue || !schema) return null;
        const images = [new URL(adresseDeLaPlateforme()).origin, 'https://images.unsplash.com'];
        const o = await ouvrirLeNavigateur([publique.valeur.url, ...images]);
        if ('raison' in o) return { captures: [], manquees: [o.raison] };
        return capturer(o.navigateur as unknown as NavigateurAPhotographier, dist, {
          env: { supabaseUrl: publique.valeur.url, cleAnonyme: publique.valeur.cleAnonyme, schema, projet }, langue: m.langues.principale, hotesDesImages: images, ...(pages?.length ? { pages } : {}) });
      }),
      jouer: (projet, empreinte, m, etapes, { copie: surCopie, role, ecran }) => enFile('parcours', async () => {
        const publique = configurationPublique(process.env);
        const schema = schemaDuProjet(projet);
        if (!publique.lue || !schema) return { raison: 'the database of the app is not configured' };
        if (!magasin.lu) return { raison: 'the storage of the builds is not configured' };
        const cle = surCopie ? laCleDesComptes(process.env) : null;
        if (surCopie && !cle) return { raison: 'the key of the app accounts is not set on this vavi server' };
        const images = [new URL(adresseDeLaPlateforme()).origin, 'https://images.unsplash.com'];
        const o = await ouvrirLeNavigateur([publique.valeur.url, ...images]);
        if ('raison' in o) return { raison: o.raison };
        const racine = racineDuBuild(projet, empreinte);
        const jouer = (s: string, plus: { session?: { cle: string; valeur: unknown }; plateforme?: (chemin: string, corps: string | null) => ReturnType<typeof laRouteDeLaCopie> } = {}) => {
          const env = { supabaseUrl: publique.valeur.url, cleAnonyme: publique.valeur.cleAnonyme, schema: s, projet, base: BASE_DU_PARCOURS };
          return jouerLeParcours(o.navigateur as unknown as NavigateurDuParcours, etapes, {
            lire: (segments) => servirUnDist(magasin.magasin, racine, segments, env), base: publique.valeur.url, images, langue: m.langues.principale,
            copie: surCopie, ...(ecran ? { ecran } : {}), ...plus });
        };
        if (!surCopie || !cle) return jouer(schema);
        // Sur une copie : ses comptes, son panier, le paiement simulé (`la-plateforme-de-la-copie`) ; avec un rôle, la session
        // d'un compte d'essai signée par vavi (`lib/comptes`).
        const r = await avecUneCopie(base, m, compte, role, (c) => {
          const t = Math.floor(Date.now() / 1000);
          const gestes = lesGestesDeLaCopie(base, cle, c.id, c.schema, m, compte);
          return jouer(c.schema, { plateforme: (chemin, corps) => laRouteDeLaCopie(gestes, chemin, corps),
            ...(c.essai ? { session: { cle: `vavi-session-${c.schema}`, valeur: {
              jeton: signerUnJeton(cle, { compte: c.essai.compte, app: c.schema, email: c.essai.email }, t), rafraichir: 'parcours', expire: t + DUREE_DU_JETON_S,
              compte: { id: c.essai.compte, email: c.essai.email, confirme: true } } } } : {}) });
        });
        if (!r.ok) await o.navigateur.close().catch(() => undefined);
        return r.ok ? r.valeur : { raison: r.raison };
      }),
      async essayerUnAgent(projet, empreinte, m, nom, entree) {
        if (!magasin.lu) return { raison: 'the storage of the builds is not configured' };
        const agent = m.agents.find((a) => a.nom === nom);
        if (!agent) return { raison: `app.json declares no agent ${nom}` };
        // Sur une copie de la base (ses lignes d'exemple), pour le propriétaire : rien de réel n'est touché.
        const r = await avecUneCopie(base, m, compte, null, (c) => faireTournerUnAgent({ base, magasin: magasin.magasin, ouvrir: ouvrirUnSecret, sceller: scellerUnSecret, projet, empreinte,
          agent, schema: c.schema, compte,
          // Un agent qui répond au téléphone s'essaie sur un appel feint : `entree` est la transcription du message.
          declencheur: agent.reveil.type === 'appel'
            ? { type: 'appel', essai: true, numero: '+33600000000', transcription: entree, confiance: null, recu_le: new Date().toISOString() }
            // Un agent qu'un logiciel appelle (01/12) s'essaie sur un appel feint : `entree` est le corps qu'il enverra.
            : agent.reveil.type === 'webhook' ? leDeclencheurDEssai(entree, new Date())
              : { type: 'essai', entree },
          // L'essai consomme de vrais jetons sur la clé du propriétaire : il est noté, et compté dans le plafond du mois.
          noter: true }));
        return r.ok ? r.valeur : { raison: r.raison };
      },
      async brancherLeTelephone(projet) {
        const o = await lOperateur(async (nom) => {
          const s = await leSecretScelle(base, projet, nom);
          if (!s.lu || s.valeur === null) return s;
          const v = ouvrirUnSecret(projet, nom, s.valeur);
          return v.lu ? { lu: true, valeur: v.valeur } : { lu: false, pourquoi: v.pourquoi };
        });
        if (!o.lu) return `the phone number is not connected: ${o.pourquoi}`;
        if (!o.valeur) return 'the phone number is not connected yet: the owner stores TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_NUMERO (Secret keys, or set_secret), then vavi connects it by itself';
        const r = await brancherLeNumero((u, i) => fetch(u, i), o.valeur, lAdresseDeLEntrant(adresseDeLaPlateforme(), projet));
        if (!r.lu) return `the phone number is not connected: ${r.pourquoi}`;
        return `${o.valeur.de} ${r.valeur === 'deja' ? 'was already connected' : 'is now connected'}: each call is answered by the agent of the published version`;
      },
      // Après la réponse de l'outil : le serveur de vavi est un processus qui dure (Fly), le travail va au bout.
      enArrierePlan(nom, travail) { void travail().catch((e: unknown) => console.error(`[arrière-plan] ${nom} : ${(e as Error)?.message ?? e}`)); },
      permis: lesPaquetsDuGabarit(leGabarit()),
      adresse: adresseDeLaPlateforme(),
      domaineDesApps: leDomaineDesApps(process.env),
      async nommerLeSite(projet, nomDuProjet) { const r = await nommerLeSite(base, projet, nomDuProjet); return r.lu ? r.valeur : null; },
      scellerUnSecret,
      refusPrecedents: REFUS_PRECEDENTS,
      banque: banqueDeLaPlateforme(),
      async abonnement() {
        const e = await lEtatDuCompte({ ...abonnementsSurSupabase(base), maintenant: Date.now() }, compte);
        return e.lu ? laVueDeLAbonnement(e.valeur, `${adresseDeLaPlateforme()}/abonnement`) : null;
      },
      vue: {
        domaines: (() => {
          const pub = configurationPublique(process.env);
          const domaine = leDomaineDesApps(process.env);
          // Les photos de la banque (`search_images`) et celles que la personne a fournies (servies par la console) s'affichent
          // aussi dans l'app montrée par la vue.
          const ressources = [...(domaine ? [`https://*.${domaine}`] : []), new URL(adresseDeLaPlateforme()).origin, 'https://images.unsplash.com'];
          return { ressources, connexions: [...ressources, ...(pub.lue ? [new URL(pub.valeur.url).origin] : [])] };
        })(),
        async pageDeLApercu(projet, empreinte, adresse) {
          const pub = configurationPublique(process.env);
          const schema = schemaDuProjet(projet);
          if (!magasin.lu || !pub.lue || !schema) return null;
          const o = await magasin.magasin.lire(`${racineDuBuild(projet, empreinte)}/index.html`);
          if (o === 'absent') return null;
          const html = poserLEnvironnement(o.octets.toString('utf8'), { supabaseUrl: pub.valeur.url, cleAnonyme: pub.valeur.cleAnonyme, schema, base: '/', projet, console: adresseDeLaPlateforme(), api: new URL(adresse).origin });
          // Claude.ai refuse un `<base>` d'une autre origine (base-uri 'self', essai d'Antoine du 25/11) : les fichiers de
          // la page sont nommés en entier, à l'aperçu ; ceux qu'ils chargent suivent leur propre adresse. Le routeur
          // monte là où la vue tourne (le chemin de son cadre).
          // Le propriétaire entre dans son app déjà connecté (Antoine, 27/11 : il restait bloqué sur la porte de sa propre
          // app) : un code d'entrée de son compte d'app, posé en `#vavi=` avant que l'app ne lise son adresse.
          const code = await leCodeDuProprietaire(projet, schema).catch(() => null);
          const entree = code ? `window.__VAVI_CODE__=${JSON.stringify(code)};try{if(!location.hash)history.replaceState(history.state,'',location.pathname+location.search+'#vavi='+window.__VAVI_CODE__)}catch(e){}` : '';
          const page = lesFichiersEnEntier(html.replace('<base href="/">', ''), adresse)
            .replace('</script>', `window.__VAVI_BASENAME__=location.pathname;${entree}</script>`);
          return lesFichiersDansLaPage(page, adresse, async (chemin) => {
            if (chemin.split('/').some((x) => x === '..' || x === '')) return null;
            const f = await magasin.magasin.lire(`${racineDuBuild(projet, empreinte)}/${chemin}`);
            return f === 'absent' ? null : f.octets.toString('utf8');
          });
        },
        async messages(projet) { const m = await boiteSurSupabase(base).lister(projet, 100); return m.lu ? m.valeur.length : null; },
        async visites(projet) { const v = await lesVisites(base, projet, 30); return v.lu ? v.valeur.length : null; },
        async droitDePublier(projet) {
          const f = await projets.fichiers(compte, projet);
          const m = f.lu ? leManifesteStocke(f.valeur.get('app.json')) : null;
          const d = await leDroitDePublier({ ...abonnementsSurSupabase(base), maintenant: Date.now() }, compte, projet, m?.lu ? m.manifeste : null);
          return !d.lu ? null : d.valeur.permis ? { permis: true, ...(d.valeur.essai ? { essai: true as const } : {}) } : { permis: false, pourquoi: d.valeur.detail, raison: d.valeur.pourquoi };
        },
        async poserLEssai(projet) {
          const f = await projets.fichiers(compte, projet);
          const m = f.lu ? leManifesteStocke(f.valeur.get('app.json')) : null;
          const ab = { ...abonnementsSurSupabase(base), maintenant: Date.now(), journal: (l: string) => { console.log(l); } };
          const d = await leDroitDePublier(ab, compte, projet, m?.lu ? m.manifeste : null);
          if (!d.lu) return null;
          const r = await poserLEssaiDuDroit(ab, compte, d.valeur);
          return r.lu ? r.valeur : null;
        },
      },
    },
  };
}

/** Le compte d'une session vavi (le jeton d'accès Supabase de la page « Autoriser ») ; `null` sinon. */
export async function compteDeLaSession(jeton: string): Promise<string | null> {
  const u = await clientDeService().auth.getUser(jeton);
  return u.error || !u.data.user ? null : u.data.user.id;
}

let branchements: Branchements | null = null;
/** Les branchements de Claude liés à un seul projet, en base (`vavi_branchements`). */
export const lesBranchementsReels = (): Branchements => (branchements ??= branchementsSurSupabase(clientDeService()));

const COURRIELS_DES_COMPTES = new Map<string, string>();
/** L'adresse d'un compte vavi, lue une fois par processus ; `null` : illisible. */
export async function leCourrielDuCompte(compte: string): Promise<string | null> {
  const connu = COURRIELS_DES_COMPTES.get(compte);
  if (connu) return connu;
  const u = await clientDeService().auth.admin.getUserById(compte);
  const a = u.data.user?.email?.toLowerCase() ?? null;
  if (a) COURRIELS_DES_COMPTES.set(compte, a);
  return a;
}

/** Le propriétaire d'un projet hors corbeille ; `null` : aucun. */
export async function leProprietaireReel(projet: string): Promise<{ lu: true; valeur: string | null } | { lu: false; pourquoi: string }> {
  const r = await clientDeService().from('vavi_projets').select('proprietaire').eq('id', projet).is('supprime_le', null).maybeSingle<{ proprietaire: string }>();
  return r.error ? { lu: false, pourquoi: r.error.message } : { lu: true, valeur: r.data?.proprietaire ?? null };
}

/** Les droits d'une adresse invitée au projet et son propriétaire (`lib/projets/les-invites`), relus à chaque appel d'un invité. */
export const lesDroitsDInviteReels = (projet: string, courriel: string) => lesDroitsDeLInvite(clientDeService(), projet, courriel);

let etat: EtatDeLAcces | null = null;
/** Les codes échangés et les déconnexions de Claude, en base ; la révocation lue au plus toutes les 30 s par compte. */
export const etatDeLAccesReel = (): EtatDeLAcces => (etat ??= avecUneMemoire(etatSurSupabase(clientDeService())));

