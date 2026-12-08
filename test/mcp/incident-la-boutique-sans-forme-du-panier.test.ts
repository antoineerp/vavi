/**
 * INCIDENT 08/12 (essai d'Antoine, une boutique de cafés depuis Claude.ai) : `create_project` refusait deux fois « une
 * boutique a un panier » ; le refus ne disait pas comment déclarer le panier, et l'exemple rendu n'en avait pas. Claude
 * restait bloqué. Désormais : une boutique sans `fonctions.panier` est réparée (le sens ne fait aucun doute), ce qui
 * manque au panier se dit avec sa forme, et le refus d'une boutique porte une boutique complète à suivre.
 * Rougit sur le code d'avant : la boutique sans `fonctions.panier` était refusée, l'exemple rendu n'avait pas de panier.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lesPaquetsDuGabarit, type Refus } from '@/lib/consignes';
import { schemaDuProjet } from '@/lib/relais/le-schema-d-une-app';
import { appelerUnOutil } from '@/lib/mcp/les-outils';
import type { Contexte } from '@/lib/mcp/les-gestes';
import { lireCeQueClaudeEnvoie, lireLeManifeste } from '@/lib/backend/app/manifeste';
import { EXEMPLE_DE_BOUTIQUE, laFormeDAppJson } from '@/lib/backend/app/l-exemple-d-app-json';
import { desProjetsEnMemoire } from '../aides/des-projets-en-memoire';
import { unMagasinEnMemoire } from '../aides/un-magasin-en-memoire';

const GABARIT = readFileSync(join(__dirname, '../../squelette/gabarit/package.json'), 'utf8');
const contexte = (): Contexte => ({
  compte: 'aaaaaaaa-0000-4000-8000-00000000000a', projets: desProjetsEnMemoire(), magasin: unMagasinEnMemoire(), permis: lesPaquetsDuGabarit(GABARIT),
  adresse: 'https://vavi.test', refusPrecedents: new Map<string, Refus>(), scellerUnSecret: () => 'scelle',
  base: { rpc: async (f: string, a: Record<string, unknown>) => (f === 'create_app_schema' ? { data: schemaDuProjet(String(a.project_id)), error: null } : { data: null, error: null }) },
  construire: async () => { throw new Error('pas de build ici'); }, preRendre: async () => null,
} as unknown as Contexte);
const copie = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

describe('une boutique déclarée', () => {
  it('l’exemple de boutique est lui-même valide, sans ajustement ; la forme d’app.json dit le panier avant le premier envoi', () => {
    const r = lireLeManifeste(copie(EXEMPLE_DE_BOUTIQUE));
    expect(r.ok).toBe(true);
    expect(r.repare).toEqual([]);
    expect(laFormeDAppJson()).toMatch(/"fonctions": \{ "panier": true \}/);
  });

  it('sans `fonctions.panier` (ou en liste), elle est réparée et c’est dit', () => {
    const { fonctions: _f, ...sans } = copie(EXEMPLE_DE_BOUTIQUE);
    const r = lireCeQueClaudeEnvoie(sans);
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.manifeste.fonctions.panier).toBe(true); expect(r.repare.join(' ')).toMatch(/fonctions\.panier/); }
    const liste = lireCeQueClaudeEnvoie({ ...sans, fonctions: ['panier', 'courriel'] });
    expect(liste.ok).toBe(true);
    if (liste.ok) expect(liste.manifeste.fonctions.panier).toBe(true);
  });

  it('ce qui manque au panier se dit avec sa forme, et le refus porte une boutique complète à suivre', async () => {
    const { vente: _v, ...sansVente } = copie(EXEMPLE_DE_BOUTIQUE);
    const tables = sansVente.tables.map(({ vente: _x, ...t }) => t);
    const a = await appelerUnOutil(contexte(), 'create_project', { app_json: { ...sansVente, tables } });
    if (!a.connu || 'invalide' in a) throw new Error('appel invalide');
    const refus = a.rendu as Refus;
    expect(refus.refuse).toBe(true);
    expect(refus.fait).toMatch(/"vente": \{ "pays": "FR"/);
    expect(refus.fait).toMatch(/"prix": "<son champ prix>"/);
    expect(refus.geste).toContain('"panier":true');
    expect(refus.geste).toContain('"vente":{"prix":"prix","libelle":"nom"');
    // L'exemple suivi est accepté.
    const b = await appelerUnOutil(contexte(), 'create_project', { app_json: copie(EXEMPLE_DE_BOUTIQUE) });
    if (!b.connu || 'invalide' in b) throw new Error('appel invalide');
    expect((b.rendu as Refus).refuse).toBeUndefined();
  });
});
