/**
 * L'aperçu revient (Antoine, 30/11 : l'aperçu de la fiche restait une zone vide, « Rafraîchir » sans effet) : une app
 * dont le routeur appelle history.replaceState s'affiche (un cadre srcdoc le refusait), un aperçu resté vide est
 * réécrit au retour sur l'onglet, et « Rafraîchir » le réécrit à la demande. Joué
 * dans un vrai Chromium (VAVI_NAVIGATEUR=oui), l'hôte simulé par postMessage.
 */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { laRessourceDeLaVue } from '@/lib/mcp/la-vue';

interface Page { route(u: string, f: (r: { fulfill(o: { contentType: string; body: string }): Promise<void> }) => Promise<void>): Promise<void>; goto(u: string): Promise<unknown>; setContent(h: string): Promise<void>; evaluate<T>(js: string): Promise<T>; waitForTimeout(ms: number): Promise<void>; setViewportSize(v: { width: number; height: number }): Promise<void> }

describe.runIf(process.env.VAVI_NAVIGATEUR === 'oui')('l’aperçu de la fiche', () => {
  it('se recharge au retour sur l’onglet s’il est resté vide, et sur « Rafraîchir »', async () => {
    const { chromium } = createRequire(__filename)('playwright') as { chromium: { launch(): Promise<{ newPage(): Promise<Page>; close(): Promise<void> }> } };
    const n = await chromium.launch();
    try {
      const p = await n.newPage();
      await p.setViewportSize({ width: 900, height: 600 });
      // La vue de Claude.ai a une vraie adresse : la page de la vue est servie par http.
      await p.route('http://vue.test/', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><html><head></head><body></body></html>' }));
      await p.goto('http://vue.test/');
      const patch = "<script>window.__envoyes=[];window.__visible='visible';Object.defineProperty(document,'visibilityState',{get:function(){return window.__visible;}});Object.defineProperty(window,'parent',{value:{postMessage:function(m){window.__envoyes.push(m);}}});</script>";
      await p.setContent(laRessourceDeLaVue({ jeton: 'j', cadres: [] }).contents[0]!.text.replace('<head>', `<head>${patch}`));
      // Comme le routeur de l'app (react-router) : history.replaceState au chargement, puis la page écrite.
      const app = '<!doctype html><html><body><main id="m"></main><script>history.replaceState({ idx: 0 }, \'\');document.getElementById(\'m\').textContent=\'Choisissez vos dates.\';</script></body></html>';
      const repondre = () => p.evaluate(`(() => {
        const fiche = { ok: true, id: 'p1', project: 'p1', name: 'Parc', state: 'a_publier', building: false, version: 3, versions: [{ version: 3, why: 'le menu' }, { version: 2, why: 'la page contact' }], preview_fingerprint: 'e1', app_html: ${JSON.stringify(app)},
          buttons: [{ do: 'publish', label: { fr: 'Publier', en: 'Publish' } }] };
        for (const x of window.__envoyes.splice(0)) {
          if (x.id == null) continue;
          if (x.method === 'tools/call') (window.__appels = window.__appels || []).push(x.params);
          const connue = x.method === 'tools/call' && x.params.arguments.known === 'e1';
          const result = x.method === 'ui/initialize' ? { hostContext: { availableDisplayModes: ['inline'], displayMode: 'inline' } }
            : x.method === 'tools/call' && x.params.name === 'vavi_revenir' ? { structuredContent: { ok: true, restored: 2, preview: 'designe', fiche } }
            : x.method === 'tools/call' ? { structuredContent: connue ? { ...fiche, app_html: null, app_html_unchanged: true } : fiche } : {};
          window.postMessage({ jsonrpc: '2.0', id: x.id, result }, '*');
        }
      })()`);
      const servir = async (fois: number) => { for (let i = 0; i < fois; i++) { await p.waitForTimeout(80); await repondre(); } };
      await p.waitForTimeout(50); await repondre();
      await p.evaluate(`window.postMessage({ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: { structuredContent: { project: 'p1' } } }, '*')`);
      await servir(6);
      const texte = () => p.evaluate<string>(`document.getElementById('m').innerText.trim()`);
      expect(await texte()).toBe('Choisissez vos dates.');
      // L'aperçu se vide pendant que la personne est ailleurs, puis elle revient sur l'onglet.
      await p.evaluate(`document.getElementById('m').textContent=''; window.__visible='hidden'; document.dispatchEvent(new Event('visibilitychange'))`);
      expect(await texte()).toBe('');
      await p.evaluate(`window.__visible='visible'; document.dispatchEvent(new Event('visibilitychange'))`);
      await p.waitForTimeout(800); await servir(4);
      expect(await texte()).toBe('Choisissez vos dates.');
      // « Rafraîchir », à la demande.
      await p.evaluate(`document.getElementById('m').textContent=''`);
      await p.evaluate(`[...document.getElementById('vavi-barre').shadowRoot.querySelectorAll('button')].find((b) => /Rafraîchir|Refresh/.test(b.textContent)).click()`);
      await servir(4);
      expect(await texte()).toBe('Choisissez vos dates.');
      // « Revenir en arrière » (30/11) : les versions passées, deux clics, puis l'outil de la vue avec son jeton.
      const cliquer = (motif: string) => p.evaluate(`[...document.getElementById('vavi-barre').shadowRoot.querySelectorAll('button')].find((b) => new RegExp(${JSON.stringify(motif)}).test(b.textContent)).click()`);
      const barre = () => p.evaluate<string>(`document.getElementById('vavi-barre').shadowRoot.textContent`);
      await cliquer('Revenir en arrière|Go back'); await p.waitForTimeout(50);
      expect(await barre()).toContain('Version 2 · la page contact');
      expect(await barre()).not.toContain('Version 3');
      await cliquer('^Version 2'); await p.waitForTimeout(50);
      expect(await barre()).toMatch(/Confirmer : revenir à la version 2|Confirm: go back to version 2/);
      expect(await p.evaluate<unknown[]>(`(window.__appels || []).filter((a) => a.name === 'vavi_revenir')`)).toEqual([]);
      await cliquer('Confirm'); await servir(3);
      expect(await p.evaluate<unknown[]>(`(window.__appels || []).filter((a) => a.name === 'vavi_revenir')`)).toEqual([{ name: 'vavi_revenir', arguments: { project: 'p1', geste: 'j', version: 2 } }]);
      expect(await barre()).toMatch(/Revenu à la version 2|Back to version 2/);
    } finally { await n.close(); }
  }, 30_000);
});
