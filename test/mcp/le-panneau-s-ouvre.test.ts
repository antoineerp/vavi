/**
 * Le panneau de vavi s'ouvre de lui-même (Antoine, 26/11 : « comme Claude Design, qui s'ouvre automatiquement à droite ») :
 * INCIDENT 01/12 (Antoine : « elle ne s'ouvre toujours pas automatiquement ») — la vue demandait le panneau au chargement,
 * et Claude.ai refuse une demande d'affichage qui ne suit pas un clic. C'est désormais la RESSOURCE qui déclare
 * `preferredDisplayMode: 'fullscreen'` (l'hôte ouvre le panneau quand la vue démarre) ; la vue ne demande le panneau
 * qu'au clic sur « Afficher à droite ». Joué dans un vrai Chromium (VAVI_NAVIGATEUR=oui), l'hôte simulé par postMessage.
 */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { laRessourceDeLaVue } from '@/lib/mcp/la-vue';

type Message = { jsonrpc: string; id?: number; method?: string; params?: Record<string, unknown> };
interface Page { setContent(h: string): Promise<void>; evaluate<T>(js: string): Promise<T>; waitForTimeout(ms: number): Promise<void> }

/** Les demandes de la vue à l'hôte, quand l'hôte offre ces modes. */
async function lesDemandes(modes: readonly string[], cliquer = false): Promise<Message[]> {
  const { chromium } = createRequire(__filename)('playwright') as { chromium: { launch(): Promise<{ newPage(): Promise<Page>; close(): Promise<void> }> } };
  const n = await chromium.launch();
  try {
    const p = await n.newPage();
    // L'hôte simulé : ce que la vue lui envoie est gardé, avant que son script ne tourne.
    const patch = "<script>window.__envoyes=[];Object.defineProperty(window,'parent',{value:{postMessage:function(m){window.__envoyes.push(m);}}});</script>";
    await p.setContent(laRessourceDeLaVue({ jeton: 'j', cadres: [] }).contents[0]!.text.replace('<head>', `<head>${patch}`));
    // En TEXTE : esbuild ajoute `__name` aux fonctions, que la page ne connaît pas (lib/seo/les-captures.ts).
    const repondre = (m: readonly string[]) => p.evaluate(`(() => {
      const fiche = { ok: true, id: 'p1', project: 'p1', name: 'Le café', state: 'rien', building: true, work_session: 'la page', versions: [], console_url: 'https://vavi.test/projets/p1',
        buttons: [{ do: 'panel', icon: 'panneau', main: true, label: { fr: 'Afficher à droite', en: 'Show on the right' } }] };
      for (const x of window.__envoyes.splice(0)) {
        window.__vus = (window.__vus || []).concat([x]);
        if (x.id == null) continue;
        const result = x.method === 'ui/initialize' ? { hostContext: { availableDisplayModes: ${JSON.stringify(m)}, displayMode: 'inline' } }
          : x.method === 'tools/call' ? { structuredContent: fiche } : { mode: x.params.mode };
        window.postMessage({ jsonrpc: '2.0', id: x.id, result }, '*');
      }
    })()`);
    await p.waitForTimeout(50); await repondre(modes);
    await p.evaluate(`window.postMessage({ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: { structuredContent: { project: 'p1' } } }, '*')`);
    for (let i = 0; i < 4; i++) { await p.waitForTimeout(60); await repondre(modes); }
    if (cliquer) {
      await p.evaluate(`[...document.getElementById('vavi-barre').shadowRoot.querySelectorAll('button')].find((b) => /Afficher à droite|Show on the right/.test(b.textContent)).click()`);
      for (let i = 0; i < 2; i++) { await p.waitForTimeout(60); await repondre(modes); }
    }
    return await p.evaluate<Message[]>(`window.__vus || []`);
  } finally { await n.close(); }
}
describe('la ressource de la vue', () => {
  it('demande à l’hôte de l’ouvrir dans le panneau (preferredDisplayMode), sans attendre un clic', () => {
    expect(laRessourceDeLaVue({ jeton: 'j', cadres: [] }).contents[0]!._meta.ui.preferredDisplayMode).toBe('fullscreen');
  });
});
describe.runIf(process.env.VAVI_NAVIGATEUR === 'oui')('le panneau de vavi', () => {
  it('INCIDENT 01/12 — la vue ne demande rien au chargement (Claude.ai refuse une demande sans clic)', async () => {
    expect((await lesDemandes(['inline', 'fullscreen', 'pip'])).some((m) => m.method === 'ui/request-display-mode')).toBe(false);
  }, 30_000);
  it('demande le panneau au clic sur « Afficher à droite »', async () => {
    const d = (await lesDemandes(['inline', 'fullscreen', 'pip'], true)).filter((m) => m.method === 'ui/request-display-mode');
    expect(d.map((m) => m.params?.mode)).toEqual(['fullscreen']);
  }, 30_000);
  it('un hôte qui ne dit pas ses modes reçoit quand même la demande au clic', async () => {
    const d = (await lesDemandes([], true)).filter((m) => m.method === 'ui/request-display-mode');
    expect(d.map((m) => m.params?.mode)).toEqual(['fullscreen']);
  }, 30_000);
});
