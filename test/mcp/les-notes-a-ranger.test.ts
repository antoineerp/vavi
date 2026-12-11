import { describe, expect, it } from 'vitest';
import { laConsigneDeRangement, laLangueDesMots, lesNotesARanger } from '@/lib/mcp/les-notes-a-ranger';

const AUJOURDHUI = '2026-12-11';
const pourquoi = (t: string, f?: ReadonlySet<string>) => lesNotesARanger(t, AUJOURDHUI, f)?.to_tidy.map((x) => x.why) ?? [];

describe('ce qui reste à ranger dans les notes (11/12)', () => {
  it('des notes rangées, datées, sans fait de vavi : rien à ranger, aucune consigne', () => {
    const n = lesNotesARanger('## Client\n- a bakery\n## Brand\n- warm tone\n## Decisions\n- 2026-12-10: green and cream\n## Requests\n- 2026-12-09: still to do: the menu page', AUJOURDHUI, new Set(['src/pages/index.tsx']));
    expect(n?.to_tidy).toEqual([]);
    expect(laConsigneDeRangement(n)).toBeNull();
    expect(lesNotesARanger(null, AUJOURDHUI)).toBeNull();
  });
  it('une ligne hors des quatre rubriques, ou sous une autre rubrique', () => {
    expect(pourquoi('- warm tone')).toEqual(['outside_headings']);
    expect(pourquoi('## Ideas\n- warm tone')).toEqual(['outside_headings']);
  });
  it('une décision ou une demande sans date ; le Client et la Charte n’en demandent pas', () => {
    expect(pourquoi('## Decisions\n- Antoine (10 Dec): teal')).toEqual(['undated']);
    expect(pourquoi('## Brand\n- teal')).toEqual([]);
  });
  it('une décision remplacée recopiée (« replaces: … » ou « remplace : … »)', () => {
    expect(pourquoi('## Brand\n- teal. replaces: direction B (paper/black/red)')).toEqual(['replaced_choice_kept']);
    expect(pourquoi('## Brand\n- sarcelle (remplace : rouge)')).toEqual(['replaced_choice_kept']);
  });
  it('un outil de vavi nommé : un fait de la plateforme, pas une note', () => {
    expect(pourquoi('## Brand\n- apply_changes payloads above ~15 KB fail')).toEqual(['vavi_mechanics']);
  });
  it('un fichier ou un dossier qui n’existe plus ; non vérifié sans la liste des fichiers', () => {
    const f = new Set(['src/agents/methode.ts', 'src/composants/apercus/Commun.tsx']);
    expect(pourquoi('## Brand\n- see src/agents/methode.ts and src/composants/apercus', f)).toEqual([]);
    expect(pourquoi('## Brand\n- see src/agents/ancien.ts', f)).toEqual(['missing_file']);
    expect(pourquoi('## Brand\n- see src/agents/ancien.ts')).toEqual([]);
  });
  it('une demande de plus de 14 jours se revérifie ; une décision ancienne, non', () => {
    expect(pourquoi('## Requests\n- 2026-11-20: still to do: prices')).toEqual(['old_request']);
    expect(pourquoi('## Decisions\n- 2026-11-20: no score out of 10')).toEqual([]);
  });
  it('trop longue : dit, avec la consigne', () => {
    const n = lesNotesARanger(`## Brand\n- ${'x'.repeat(6100)}`, AUJOURDHUI);
    expect(n?.too_long).toBe(true);
    expect(laConsigneDeRangement(n)).toMatch(/write_notes/);
  });
  it('la langue des mots courants : un indice, inconnu sous 12 mots courants', () => {
    expect(laLangueDesMots('Do not show a score out of 10. A verdict is allowed only with the quote and the mention, never as a full audit, and the engine is to switch to the other host before the first clients come to it.')).toBe('en');
    expect(laLangueDesMots('Ne pas montrer de note sur 10. Un verdict est permis avec la citation et la mention, jamais pour un audit complet, et le moteur passe chez le nouvel hébergeur avant les premiers clients dans la boutique ou sur le site.')).toBe('fr');
    expect(laLangueDesMots('teal buttons')).toBe('unknown');
  });
});
