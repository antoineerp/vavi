/**
 * INCIDENT 04/12 (Antoine, « Direction commerciale » publiée) : le lien « mot de passe oublié » ouvrait la session puis
 * menait à la première page de l'app ; aucun écran ne faisait choisir le mot de passe (le courriel disait « changez-le
 * dans Mon compte », que la redirection sautait). Et le propriétaire, qui porte tous les rôles, voyait sur l'app en ligne
 * le bandeau « Vous voyez l'app en tant que… ». Désormais : le lien mène à la porte, qui demande le nouveau mot de passe
 * (deux fois) avant tout ; le bandeau ne paraît en ligne que pour un rôle choisi par la personne, et toujours dans
 * l'aperçu. Essai sur une app BÂTIE, servie comme en ligne et comme l'aperçu, dans Chromium ; la base et les comptes
 * répondent par des doublures. Rouge sur le code d'avant (arrivée sur `/`, pas d'écran, bandeau présent).
 */
import { describe, it, expect } from 'vitest';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { construireLApp } from '@/lib/atelier/construire';
import { poserLeFige } from '@/squelette/poser';
import { servirUnDist } from '@/lib/publication/servir';
import { publierLeDist } from '@/lib/publication/publier';
import { unManifeste } from '../aides/un-manifeste';
import { unMagasinEnMemoire } from '../aides/un-magasin-en-memoire';

/* eslint-disable @typescript-eslint/no-explicit-any -- Playwright n'est pas une dépendance du dépôt (VAVI_NAVIGATEUR=oui). */
const lancerChromium = async (): Promise<any> => (createRequire(__filename)('playwright') as any).chromium.launch();

const SESSION = { jeton: 'j', rafraichir: 'r', expire: Date.now() / 1000 + 3600, compte: { id: 'c1', email: 'proprietaire@exemple.fr', confirme: true } };

async function unePage(b: any, adresse: string, appels: string[]): Promise<any> {
  const p = await b.newPage();
  await p.route('**/api/comptes/**', (rt: any) => {
    const u: string = rt.request().url();
    appels.push(u.split('/').pop()!);
    return rt.fulfill({ json: u.endsWith('/echanger') ? { session: SESSION } : { ok: true } });
  });
  await p.route('https://x.supabase.co/**', (rt: any) => {
    const corps: string = rt.request().postData() ?? '';
    if (corps.includes('"rejoindre"')) return rt.fulfill({ json: ['gerant', 'equipe'] });
    if (corps.includes('"membres"')) return rt.fulfill({ json: { lignes: [{ id: 'm1', compte_id: 'c1', role: 'gerant' }, { id: 'm2', compte_id: 'c1', role: 'equipe' }], total: 2 } });
    return rt.fulfill({ json: { lignes: [], total: 0 } });
  });
  await p.goto(adresse);
  return p;
}

describe.runIf(process.env.VAVI_BATIR === 'oui' && process.env.VAVI_NAVIGATEUR === 'oui')('le mot de passe perdu et le bandeau du rôle', () => {
  it('le lien mène à « Choisir votre mot de passe » ; le bandeau ne paraît en ligne que sur un choix de la personne', async () => {
    const m = unManifeste({ nature: 'app', nom: 'Essai', roles: [{ nom: 'gerant', libelle: 'Gérant', obtenu: 'proprietaire' }, { nom: 'equipe', libelle: 'Équipe', obtenu: 'invitation' }],
      tables: [{ nom: 'demande', libelle: 'Demandes', appartenance: 'publique', lecture: ['gerant'], ecriture: ['gerant'], champs: [{ nom: 'texte', libelle: 'Texte', type: 'texte', obligatoire: true }] }] } as never);
    const a = poserLeFige(m);
    a.set('src/Chrome.tsx', "import type { ChromeProps } from '@/briques/chrome';\nexport default function Chrome({ children }: ChromeProps) { return <main>{children}</main>; }\n");
    a.set('src/pages/index.tsx', "import { PUBLIC } from '@/lib/acces';\nexport const acces = PUBLIC;\nexport default function Accueil() { return <h1>Accueil</h1>; }\n");
    const c = await construireLApp(a, './');
    if (!c.construite) throw new Error(JSON.stringify(c.ecarts));
    const magasin = unMagasinEnMemoire(); await publierLeDist(magasin, 'r', c.dist);
    const srv = createServer(async (q, r) => {
      const u = new URL(q.url!, 'http://x');
      const apercu = u.pathname.startsWith('/p/abc/');
      const seg = u.pathname.replace(/^\/p\/abc\//, '/').split('/').filter(Boolean);
      const x = await servirUnDist(magasin, 'r', seg, { supabaseUrl: 'https://x.supabase.co', cleAnonyme: 'k'.repeat(30), schema: 's', base: apercu ? '/p/abc/' : '/', projet: 'abc' });
      r.writeHead(x.statut, { 'content-type': x.type }); r.end(x.corps);
    }).listen(55802);
    const b = await lancerChromium();
    try {
      // En ligne : le lien reçu par courriel.
      const appels: string[] = [];
      const p = await unePage(b, 'http://127.0.0.1:55802/mon-compte#vavi=mot_de_passe.abc', appels);
      await p.waitForSelector('[data-etape="choisir-le-mot-de-passe"]', { timeout: 15_000 });
      const ecran = { titre: await p.textContent('h1'), bandeau: await p.locator('[data-cadre="essai-en-cours"]').count() };
      await p.fill('#porte-nouveau-mot-de-passe', 'unMotDePasse8'); await p.fill('#porte-confirmation', 'unAutre888');
      await p.click('button[type=submit]');
      const different = await p.textContent('[role=alert]');
      await p.fill('#porte-confirmation', 'unMotDePasse8'); await p.click('button[type=submit]');
      await p.waitForFunction(() => !document.querySelector('[data-etape="choisir-le-mot-de-passe"]'));
      await p.waitForTimeout(800);
      const apres = { chemin: new URL(p.url()).pathname, bandeau: await p.locator('[data-cadre="essai-en-cours"]').count() };
      // En ligne : la personne choisit elle-même un rôle dans « Mon compte ».
      await p.goto('http://127.0.0.1:55802/mon-compte'); await p.waitForSelector('[data-cadre="essai-de-role"]');
      await p.locator('[data-cadre="essai-de-role"] button', { hasText: 'Équipe' }).click(); await p.waitForTimeout(1000);
      const choisi = await p.locator('[data-cadre="essai-en-cours"]').count();
      // Dans l'aperçu : le bandeau dès l'entrée du propriétaire.
      const q = await unePage(b, 'http://127.0.0.1:55802/p/abc/#vavi=entrer.abc', []);
      await q.waitForTimeout(2000);
      const apercu = await q.locator('[data-cadre="essai-en-cours"]').count();
      expect({ ecran, different, apres, appels, choisi, apercu }).toEqual({
        ecran: { titre: 'Choisir votre mot de passe', bandeau: 0 }, different: 'Les deux mots de passe ne sont pas les mêmes.',
        apres: { chemin: '/', bandeau: 0 }, appels: ['echanger', 'changer'], choisi: 1, apercu: 1 });
    } finally { await b.close(); srv.close(); }
  }, 600_000);
});
