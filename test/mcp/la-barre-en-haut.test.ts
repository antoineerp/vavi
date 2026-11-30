/**
 * La barre de la fiche AU-DESSUS de l'aperçu (Antoine, 30/11 : en bas, la zone de réponse de Claude la recouvrait) : fixe
 * en haut, la page de l'app poussée dessous, et un en-tête que l'app colle en haut (sticky) descendu sous la barre au lieu
 * d'être caché par elle. Joué dans un vrai Chromium (VAVI_NAVIGATEUR=oui), l'hôte simulé par postMessage.
 */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { laRessourceDeLaVue } from '@/lib/mcp/la-vue';

interface Page { setContent(h: string): Promise<void>; evaluate<T>(js: string): Promise<T>; waitForTimeout(ms: number): Promise<void>; screenshot(o: { path: string }): Promise<unknown>; setViewportSize(v: { width: number; height: number }): Promise<void> }

describe.runIf(process.env.VAVI_NAVIGATEUR === 'oui')('la barre de la fiche', () => {
  it('se tient en haut, et l’en-tête collé de l’app descend sous elle', async () => {
    const { chromium } = createRequire(__filename)('playwright') as { chromium: { launch(): Promise<{ newPage(): Promise<Page>; close(): Promise<void> }> } };
    const n = await chromium.launch();
    try {
      const p = await n.newPage();
      await p.setViewportSize({ width: 1100, height: 600 });
      const patch = "<script>window.__envoyes=[];Object.defineProperty(window,'parent',{value:{postMessage:function(m){window.__envoyes.push(m);}}});</script>";
      await p.setContent(laRessourceDeLaVue({ jeton: 'j', cadres: [] }).contents[0]!.text.replace('<head>', `<head>${patch}`));
      const app = '<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}header{position:sticky;top:0;background:#f6efe6;padding:16px}main{height:2000px;padding:16px}</style></head><body><header id="tete">Mon appartement</header><main>Choisissez vos dates.</main></body></html>';
      const repondre = () => p.evaluate(`(() => {
        const fiche = { ok: true, id: 'p1', project: 'p1', name: 'Appartement', state: 'a_publier', building: false, versions: [], app_html: ${JSON.stringify(app)},
          buttons: [{ do: 'link', icon: 'apercu', label: { fr: 'Voir l’aperçu', en: 'Preview' }, url: 'https://x.test/p' }, { do: 'link', icon: 'console', label: { fr: 'Console vavi', en: 'vavi console' }, url: 'https://x.test/c' }, { do: 'publish', label: { fr: 'Publier', en: 'Publish' } }] };
        for (const x of window.__envoyes.splice(0)) {
          if (x.id == null) continue;
          const result = x.method === 'ui/initialize' ? { hostContext: { availableDisplayModes: ['inline'], displayMode: 'inline' } } : x.method === 'tools/call' ? { structuredContent: fiche } : {};
          window.postMessage({ jsonrpc: '2.0', id: x.id, result }, '*');
        }
      })()`);
      await p.waitForTimeout(50); await repondre();
      await p.evaluate(`window.postMessage({ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: { structuredContent: { project: 'p1' } } }, '*')`);
      for (let i = 0; i < 6; i++) { await p.waitForTimeout(80); await repondre(); }
      await p.waitForTimeout(300);
      await p.evaluate('window.scrollTo(0, 500)'); await p.waitForTimeout(100);
      const m = await p.evaluate<{ barre: { top: number; bottom: number }; tete: number; texte: string }>(`(() => {
        const b = document.getElementById('vavi-barre').shadowRoot.querySelector('.barre').getBoundingClientRect();
        return { barre: { top: b.top, bottom: b.bottom }, tete: document.getElementById('tete').getBoundingClientRect().top, texte: document.getElementById('vavi-barre').shadowRoot.textContent };
      })()`);
      if (process.env.VAVI_CAPTURE) await p.screenshot({ path: process.env.VAVI_CAPTURE });
      expect(m.texte).toMatch(/Publi(er|sh)/);
      expect(m.barre.top).toBe(0);
      expect(m.tete).toBeGreaterThanOrEqual(m.barre.bottom - 1);
    } finally { await n.close(); }
  }, 30_000);
});
