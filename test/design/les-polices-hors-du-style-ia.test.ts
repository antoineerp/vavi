/**
 * LES POLICES HORS DU STYLE IA (Antoine, 23/12 : « encore trop le design IA » ; « 1. Les 24 2. Oui on retire ») : les
 * polices que les IA prennent presque toujours ne sont plus proposées ; nommées par Claude dans une direction nouvelle,
 * elles sont remplacées par la plus proche, et dit ; une app qui les portait les garde. Les 24 nouvelles sont livrées.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { POLICES, POLICES_PROPOSEES, POLICES_RETIREES, REMPLACANTES, lesPolicesRemplacees } from '@/lib/backend/fige/polices';
import { EXEMPLE_D_APP_JSON } from '@/lib/backend/app/l-exemple-d-app-json';
import { LE_LANGAGE } from '@/lib/design/le-langage';

const IA = ['Inter', 'Space Grotesk', 'Playfair Display', 'Fraunces', 'DM Sans', 'Plus Jakarta Sans', 'Manrope', 'Outfit', 'Sora', 'Syne', 'Geist'];
const NOUVELLES = ['Bodoni Moda', 'Literata', 'Besley', 'Petrona', 'Brygada 1918', 'Alegreya', 'Schibsted Grotesk', 'Familjen Grotesk', 'Hanken Grotesk',
  'Libre Franklin', 'Chivo', 'Albert Sans', 'Public Sans', 'IBM Plex Sans', 'Atkinson Hyperlegible Next', 'Epilogue', 'Onest', 'Jost',
  'Big Shoulders Display', 'Anybody', 'Unbounded', 'Darker Grotesque', 'Martian Mono', 'Spline Sans Mono'];

describe('les polices hors du style IA', () => {
  it('les polices des IA sont retirées du choix, les 24 nouvelles proposées et livrées par le gabarit', () => {
    expect([...POLICES_RETIREES].sort()).toEqual([...IA].sort());
    for (const p of IA) expect(POLICES_PROPOSEES).not.toContain(p);
    for (const p of NOUVELLES) expect(POLICES_PROPOSEES).toContain(p);
    const pkg = JSON.parse(readFileSync('squelette/gabarit/package.json', 'utf8')) as { dependencies: Record<string, string> };
    for (const [, p] of POLICES) expect(pkg.dependencies[p.paquet], p.paquet).toBeDefined();
  });
  it('chaque police retirée a sa remplaçante, proposée et de la même famille', () => {
    for (const [ia, r] of REMPLACANTES) {
      expect(POLICES_PROPOSEES).toContain(r);
      expect(POLICES.get(r)!.repli).toBe(POLICES.get(ia)!.repli);
    }
  });
  it('une direction nouvelle qui en nomme une la voit remplacée et le sait ; une app qui la portait la garde', () => {
    const json = { nom: 'x', direction: { polices: { titres: 'Fraunces', texte: 'Inter' } }, autresDirections: [{ polices: { titres: 'Syne', texte: 'Onest' } }] };
    const r = lesPolicesRemplacees(json);
    expect(r.valeur).toEqual({ nom: 'x', direction: { polices: { titres: 'Besley', texte: 'Public Sans' } }, autresDirections: [{ polices: { titres: 'Familjen Grotesk', texte: 'Onest' } }] });
    expect(r.repare).toHaveLength(3);
    expect(r.repare[0]).toMatch(/Fraunces.*no longer offered.*Besley/);
    const garde = lesPolicesRemplacees(json, { direction: { polices: { titres: 'Fraunces', texte: 'Inter' } } });
    expect((garde.valeur as typeof json).direction.polices).toEqual({ titres: 'Fraunces', texte: 'Inter' });
    expect(lesPolicesRemplacees({ nom: 'x' })).toEqual({ valeur: { nom: 'x' }, repare: [] });
  });
  it('ni l’exemple d’app.json ni le langage ne proposent une police retirée', () => {
    expect(IA.some((p) => JSON.stringify(EXEMPLE_D_APP_JSON).includes(`"${p}"`))).toBe(false);
    const fonts = LE_LANGAGE.find((l) => l.startsWith('Fonts carry')) ?? '';
    const proposees = fonts.replace(/\([^)]*no longer offered\)/, '');
    for (const p of IA) expect(proposees, p).not.toMatch(new RegExp(`\\b${p}\\b(?! Mono)`));
  });
});
