/**
 * INCIDENT 28/11 (Antoine, maquette d'app métier) : dans la vue de vavi dans Claude et le panneau de droite, l'app tourne
 * dans un cadre intégré (sandbox) où le stockage de l'onglet est refusé. « Revenir à tous mes rôles » écrivait le choix
 * dans ce stockage puis RECHARGEAIT la page : rechargée, elle perdait son rôle et sa session (gardée en mémoire faute de
 * stockage) et tombait sur la porte de connexion, le code d'entrée du propriétaire déjà échangé. Le rôle par défaut ne
 * tenait pas non plus : sans stockage, le compte voyait tous ses rôles à la fois.
 * Désormais le choix vit en mémoire (le stockage n'en est qu'une copie) et changer de rôle ne recharge jamais la page :
 * la coquille remonte l'app, relue sous ce rôle. Rouge sur le code d'avant (rechargement appelé, rôle perdu, pas
 * d'écoute) ; reproduit et vérifié sur une app bâtie, dans un cadre `sandbox="allow-scripts"` de Chromium.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

// Le module est chargé par son chemin, hors des types de la plateforme : le gabarit a les siens (`import.meta.env` de Vite).
const MODULE = '@/squelette/gabarit/src/lib/supabase';
interface LeModule {
  roleEssaye(): string | null;
  essayerEnTantQue(role: string | null, par?: 'la-personne' | 'le-cadre'): void;
  roleChoisiParLaPersonne(): boolean;
  roleParDefaut(roles: readonly string[], declares: readonly { readonly nom: string; readonly obtenu: string }[]): string | null;
  surLEssai(f: () => void): () => void;
  generationDeLEssai(): number;
}
const charger = async (): Promise<LeModule> => (await import(/* @vite-ignore */ MODULE)) as LeModule;

async function dansUnCadre(stockage: 'refuse' | 'permis'): Promise<{ m: LeModule; recharger: ReturnType<typeof vi.fn>; garde: Map<string, string> }> {
  vi.resetModules();
  const recharger = vi.fn();
  const garde = new Map<string, string>();
  const permis = { getItem: (k: string) => garde.get(k) ?? null, setItem: (k: string, v: string) => { garde.set(k, v); }, removeItem: (k: string) => { garde.delete(k); } };
  const refus = () => { throw new DOMException('The document is sandboxed and lacks the allow-same-origin flag.', 'SecurityError'); };
  const fenetre = { location: { reload: recharger, hostname: 'app.test', pathname: '/', search: '', hash: '' }, addEventListener: () => {}, history: { replaceState: () => {}, state: null } };
  for (const nom of ['sessionStorage', 'localStorage']) Object.defineProperty(fenetre, nom, stockage === 'refuse' ? { get: refus } : { value: permis });
  vi.stubGlobal('window', fenetre);
  return { m: await charger(), recharger, garde };
}

afterEach(() => { vi.unstubAllGlobals(); });

const ROLES = [{ nom: 'gestionnaire', obtenu: 'proprietaire' }, { nom: 'client', obtenu: 'invitation' }];

describe('le rôle essayé, dans un cadre qui refuse le stockage', () => {
  it('« Revenir à tous mes rôles » et « Essayer en tant que » ne rechargent jamais la page, et le choix tient', async () => {
    const { m, recharger } = await dansUnCadre('refuse');
    const ecoute = vi.fn();
    m.surLEssai(ecoute);
    const avant = m.generationDeLEssai();
    m.essayerEnTantQue('client');
    expect(m.roleEssaye()).toBe('client');
    m.essayerEnTantQue(null);
    expect(m.roleEssaye()).toBeNull();
    expect(recharger).not.toHaveBeenCalled();
    expect(ecoute).toHaveBeenCalledTimes(2);
    expect(m.generationDeLEssai()).toBe(avant + 2);
  });

  it('le compte de plusieurs rôles entre sous le sien même sans stockage', async () => {
    const { m } = await dansUnCadre('refuse');
    expect(m.roleParDefaut(['client', 'gestionnaire'], ROLES)).toBe('gestionnaire');
    expect(m.roleEssaye()).toBe('gestionnaire');
    // Un choix fait n'est pas repris par le rôle par défaut à la lecture suivante des rôles.
    m.essayerEnTantQue(null);
    expect(m.roleParDefaut(['client', 'gestionnaire'], ROLES)).toBeNull();
    expect(m.roleEssaye()).toBeNull();
  });
});

describe('le rôle essayé, dans un onglet', () => {
  it('le choix est copié dans le stockage de l’onglet, et relu au chargement suivant', async () => {
    const { m, recharger, garde } = await dansUnCadre('permis');
    m.essayerEnTantQue('client');
    expect([...garde.values()]).toEqual(['client', 'oui']);
    expect(recharger).not.toHaveBeenCalled();
    vi.resetModules();
    const relu = await charger();
    expect(relu.roleEssaye()).toBe('client');
  });
});

/**
 * INCIDENT 04/12 (Antoine, « Direction commerciale » publiée) : le propriétaire, qui porte tous les rôles, entrait sous
 * le sien et voyait sur l'app EN LIGNE le bandeau « Vous voyez l'app en tant que Dirigeant… Essayer l'app en tant que ».
 * Désormais, en ligne, le bandeau ne paraît que pour un rôle que la personne a choisi elle-même (« Mon compte ») ; le
 * rôle d'entrée et le passage automatique vers le rôle qui ouvre un écran ne comptent pas. Rouge sur le code d'avant
 * (`roleChoisiParLaPersonne` n'existait pas : le bandeau suivait le seul rôle essayé).
 */
describe('le bandeau du rôle, en ligne', () => {
  it('le rôle d’entrée et le rôle suivi par le cadre ne sont pas un choix de la personne', async () => {
    const { m } = await dansUnCadre('permis');
    expect(m.roleParDefaut(['client', 'gestionnaire'], ROLES)).toBe('gestionnaire');
    expect(m.roleChoisiParLaPersonne()).toBe(false);
    m.essayerEnTantQue('client', 'le-cadre');
    expect(m.roleChoisiParLaPersonne()).toBe(false);
  });

  it('un rôle choisi par la personne l’est, et se relit au chargement suivant ; « tous mes rôles » n’en est pas un', async () => {
    const { m } = await dansUnCadre('permis');
    m.essayerEnTantQue('client');
    expect(m.roleChoisiParLaPersonne()).toBe(true);
    vi.resetModules();
    expect((await charger()).roleChoisiParLaPersonne()).toBe(true);
    m.essayerEnTantQue(null);
    expect(m.roleChoisiParLaPersonne()).toBe(false);
  });
});
