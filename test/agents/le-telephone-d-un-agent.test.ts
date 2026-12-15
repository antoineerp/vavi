/**
 * INCIDENT 14/12 — l'annuaire des connecteurs de Claude a refusé vavi : « AI voice calls in bulk or unattended » et « AI
 * caller announcement not stated ». Un agent (à une heure, sur une ligne, sans personne présent) appelait des numéros et
 * faisait lire un texte par une voix de synthèse (`ctx.telephone.appeler`, 29/11). Il ne passe plus d'appel : l'opération
 * `appel` est refusée, dite, et rien ne part chez Twilio, ni en essai ni en vrai ; les consignes ne la proposent plus.
 * Rougit sur le code d'avant : l'appel partait (« called ») et `try_agent` le décrivait.
 */
import { describe, expect, it } from 'vitest';
import { executer, nouveauxCompteurs } from '@/lib/agents/le-protocole';
import { lesBriquesReelles } from '@/lib/agents/les-briques';
import { lesOutils } from '@/lib/mcp/les-outils';
import { laRessourceDesCapacites } from '@/lib/consignes/paquets';

const SID = `AC${'b'.repeat(32)}`;
const TWILIO = { TWILIO_ACCOUNT_SID: SID, TWILIO_AUTH_TOKEN: 'jeton', TWILIO_NUMERO: '+33100000000' };

describe('un agent ne passe pas d’appel téléphonique', () => {
  it('l’appel est refusé, dit, et rien ne part chez Twilio, en essai comme en vrai', async () => {
    let parti = 0;
    const envoi = (async () => { parti++; return { ok: true, status: 201, text: async () => '{"sid":"CA1"}' }; }) as never;
    const b = lesBriquesReelles({
      base: {} as never, schema: 's', compte: 'c', cleIA: null, modele: 'm', plafondIA: async () => ({ lu: true, valeur: true }),
      connecteurs: () => ({}) as never, proprietaire: 'c', comptesQuiOntRelie: async () => ({ lu: true, valeur: [] }), projet: 'p', pieces: {} as never,
      secret: async (n) => ({ lu: true, valeur: (TWILIO as Record<string, string>)[n] ?? null }), plafondDEnvoi: async () => ({ lu: true, valeur: true }), envoi,
      opposition: { opposees: async () => ({ lu: true, valeur: new Set<string>() }), ajouter: async () => ({ lu: true, valeur: null }), retirer: async () => ({ lu: true, valeur: null }), lister: async () => ({ lu: true, valeur: [] }) }, cleDesLiens: Buffer.alloc(32, 7),
    });
    for (const essai of [true, false]) {
      expect(await executer('appel', { a: '+33612345678', texte: 'Bonjour' }, b, nouveauxCompteurs(essai))).toMatchObject({ lu: false, pourquoi: expect.stringContaining('no longer places phone calls') });
    }
    expect(parti).toBe(0);
  });
  it('ni les outils ni les consignes ne proposent d’appeler quelqu’un', () => {
    const textes = [...lesOutils().map((o) => o.description), laRessourceDesCapacites([])];
    for (const t of textes) expect(t).not.toMatch(/telephone\.appeler|reads the text aloud|phones someone/);
  });
});
