/**
 * INCIDENT 29/11 : le bouton d'un agent (`<Agent>`, `agents/<projet>/run`) rendait « 405 » à l'hôte de l'app : `agents`
 * manquait à `API_DES_APPS`, la requête était réécrite vers le site servi. La règle : chaque route `/api/<x>/` que le
 * gabarit appelle, et que vavi sert, passe à l'hôte de l'app.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { estUneRouteDesApps } from '@/lib/publication/les-adresses-des-apps';

const GABARIT = join(process.cwd(), 'squelette/gabarit/src');
const fichiers = (d: string): string[] => readdirSync(d).flatMap((n) => {
  const c = join(d, n);
  return statSync(c).isDirectory() ? fichiers(c) : /\.tsx?$/.test(n) ? [c] : [];
});
const appelees = [...new Set(fichiers(GABARIT).flatMap((f) =>
  [...readFileSync(f, 'utf-8').matchAll(/(?:appelerLaPlateforme|recevoirDeLaPlateforme)(?:<[^(]*>)?\(\s*['`]([a-z-]+)\//g)].map((m) => m[1]!)))].sort();
const servies = new Set(readdirSync(join(process.cwd(), 'app/api')));

describe('les routes que le gabarit appelle', () => {
  it('le gabarit en appelle (l’instrument lit bien quelque chose)', () => {
    expect(appelees).toContain('forms');
    expect(appelees).toContain('agents');
  });
  it('chacune que vavi sert passe à l’hôte de l’app', () => {
    const bloquees = appelees.filter((x) => servies.has(x) && !estUneRouteDesApps(`/api/${x}/p/geste`));
    expect(bloquees).toEqual([]);
  });
});
