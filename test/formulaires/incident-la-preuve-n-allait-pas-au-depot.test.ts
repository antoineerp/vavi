/**
 * INCIDENT 09/12 : la preuve de visite (le cookie posé par chaque page servie) n'avait pour chemin que le formulaire de
 * contact. Le dépôt d'une ligne sans compte (`/api/depot/<projet>`, une réservation de visiteur) ne la recevait jamais :
 * sans une phrase dans ses champs, la réservation était refusée comme « envoyée sans avoir ouvert la page ».
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as jugement from '@/lib/formulaires/le-jugement';

/** Un cookie de chemin `p` part avec une requête vers `url` (RFC 6265, 5.1.4). */
const part = (p: string, url: string): boolean => url === p || (url.startsWith(p) && (p.endsWith('/') || url[p.length] === '/'));
const projet = '5021f2a4-b3fb-4d65-a5ef-e92f518df6e2';

describe('la preuve de visite voyage avec chaque envoi de visiteur', () => {
  const chemins: readonly string[] = (jugement as { CHEMINS_DE_LA_PREUVE?: readonly string[] }).CHEMINS_DE_LA_PREUVE ?? [jugement.CHEMIN_DE_LA_PREUVE];

  it('le formulaire de contact et le dépôt d’une ligne la reçoivent', () => {
    for (const url of ['/api/forms/submit', `/api/depot/${projet}`]) expect(chemins.some((c) => part(c, url)), url).toBe(true);
  });

  it('les autres appels ne la reçoivent pas', () => {
    for (const url of ['/api/pieces/x', '/api/relais/x', '/api/agents/x']) expect(chemins.some((c) => part(c, url)), url).toBe(false);
  });

  it('chaque page servie la pose sur chacun de ces chemins', () => {
    const source = readFileSync(join(__dirname, '../../app/_partage/servir-un-projet.ts'), 'utf8');
    expect(source).toMatch(/for \(const chemin of CHEMINS_DE_LA_PREUVE\)[^\n]*Path=\$\{chemin\}/);
  });
});
