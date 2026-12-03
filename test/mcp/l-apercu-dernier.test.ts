/**
 * L'aperçu montré est le dernier (Antoine, 03/12 : la fiche dans Claude.ai montrait une version d'avant, sans les
 * champs « Fonction » et « Téléphone » que l'aperçu avait déjà) : la vue dit au serveur l'empreinte de l'aperçu qu'elle
 * AFFICHE. Une page d'aperçu qui n'arrive pas une fois ne fige plus l'ancienne version. Rougit sur le code d'avant (la vue
 * envoyait l'empreinte de la dernière fiche lue, le serveur répondait « inchangé »). Joué dans un vrai Chromium
 * (VAVI_NAVIGATEUR=oui), l'hôte simulé par postMessage.
 */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { laRessourceDeLaVue } from '@/lib/mcp/la-vue';

interface Page { route(u: string, f: (r: { fulfill(o: { contentType: string; body: string }): Promise<void> }) => Promise<void>): Promise<void>; goto(u: string): Promise<unknown>; setContent(h: string): Promise<void>; evaluate<T>(js: string): Promise<T>; waitForTimeout(ms: number): Promise<void>; setViewportSize(v: { width: number; height: number }): Promise<void> }

const app = (texte: string) => `<!doctype html><html><body><main id="m">${texte}</main></body></html>`;

describe.runIf(process.env.VAVI_NAVIGATEUR === 'oui')('l’aperçu de la fiche', () => {
  it('montre la dernière version, même après une page d’aperçu qui n’est pas arrivée', async () => {
    const { chromium } = createRequire(__filename)('playwright') as { chromium: { launch(): Promise<{ newPage(): Promise<Page>; close(): Promise<void> }> } };
    const n = await chromium.launch();
    try {
      const p = await n.newPage();
      await p.setViewportSize({ width: 900, height: 600 });
      await p.route('http://vue.test/', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><html><head></head><body></body></html>' }));
      await p.goto('http://vue.test/');
      const patch = "<script>window.__envoyes=[];window.__visible='visible';Object.defineProperty(document,'visibilityState',{get:function(){return window.__visible;}});Object.defineProperty(window,'parent',{value:{postMessage:function(m){window.__envoyes.push(m);}}});</script>";
      await p.setContent(laRessourceDeLaVue({ jeton: 'j', cadres: [] }).contents[0]!.text.replace('<head>', `<head>${patch}`));
      // Le serveur, comme `laFiche` : `known` égal à l'aperçu désigné ⇒ « inchangé », sans page ; sinon la page, si elle arrive.
      await p.evaluate(`window.__serveur = { empreinte: 'e1', pages: { e1: ${JSON.stringify(app('Version 1'))} }, rate: false, connues: [] }`);
      const repondre = () => p.evaluate(`(() => {
        const s = window.__serveur;
        for (const x of window.__envoyes.splice(0)) {
          if (x.id == null) continue;
          let result = {};
          if (x.method === 'ui/initialize') result = { hostContext: { availableDisplayModes: ['inline'], displayMode: 'inline' } };
          else if (x.method === 'tools/call') {
            const known = x.params.arguments.known; s.connues.push(known ?? null);
            const fiche = { ok: true, id: 'p1', project: 'p1', name: 'Direction', state: 'a_publier', building: false, versions: [], preview_fingerprint: s.empreinte, buttons: [] };
            result = { structuredContent: known === s.empreinte ? { ...fiche, app_html_unchanged: true, app_html: null }
              : { ...fiche, app_html: s.rate ? null : s.pages[s.empreinte] } };
          }
          window.postMessage({ jsonrpc: '2.0', id: x.id, result }, '*');
        }
      })()`);
      const servir = async (fois: number) => { for (let i = 0; i < fois; i++) { await p.waitForTimeout(80); await repondre(); } };
      const texte = () => p.evaluate<string>(`(document.getElementById('m') || { innerText: '' }).innerText.trim()`);
      const revenir = async () => { await p.evaluate(`window.__visible='visible'; document.dispatchEvent(new Event('visibilitychange'))`); await p.waitForTimeout(800); await servir(4); };
      await p.waitForTimeout(50); await repondre();
      await p.evaluate(`window.postMessage({ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: { structuredContent: { project: 'p1' } } }, '*')`);
      await servir(5);
      expect(await texte()).toBe('Version 1');
      // Claude modifie l'app : un nouvel aperçu, dont la page n'arrive pas à la première lecture.
      await p.evaluate(`window.__serveur.empreinte = 'e2'; window.__serveur.pages.e2 = ${JSON.stringify(app('Version 2 : Fonction, Téléphone'))}; window.__serveur.rate = true`);
      await revenir();
      expect(await texte()).toBe('Version 1');
      // La lecture suivante redemande la page : la vue dit qu'elle montre encore e1, jamais e2.
      await p.evaluate(`window.__serveur.rate = false`);
      await revenir();
      expect(await texte()).toBe('Version 2 : Fonction, Téléphone');
      // La vue n'a dit « je montre e2 » qu'après l'avoir affichée.
      const connues = await p.evaluate<(string | null)[]>(`window.__serveur.connues`);
      expect(connues.indexOf('e2') === -1 || connues.indexOf('e2') > connues.lastIndexOf('e1')).toBe(true);
      expect(connues).toContain('e1');
    } finally { await n.close(); }
  }, 30_000);
});
