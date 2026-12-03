import { describe, expect, it, vi } from 'vitest';
import type { Decouverte } from '@/lib/seo/la-decouverte';
import { laProprieteDuSite, leLundi, lesEcarts, lireLaReponseGoogle, type Releve } from '@/lib/veille-seo/le-releve';
import { laDemande, laPhrasePourClaude, lireLesPropositions, type Proposition } from '@/lib/veille-seo/les-propositions';
import { veiller, EN_ATTENTE_AU_PLUS, type DependancesDeLaVeille } from '@/lib/veille-seo/la-veille';
import { laMigrationDeLaVeille } from '@/lib/veille-seo/le-sql-de-la-veille';

const D: Decouverte = {
  nom: 'Atelier Lune', description: 'Cours de poterie à Lyon', langue: 'fr', routes: ['/', '/cours', '/secret'], editeur: { nom: 'Atelier Lune', adresse: '3 rue X, Lyon' },
  pages: [
    { adresse: '/', titre: 'Accueil', description: '', texte: 'Cours de poterie pour adultes à Lyon, le soir et le samedi.' },
    { adresse: '/cours', titre: 'Nos cours de poterie à Lyon — Atelier Lune', description: 'Tournage et modelage pour débutants et confirmés, en petits groupes de six, le soir et le samedi.', texte: 'Tournage, modelage.' },
    { adresse: '/secret', titre: 'Cachée', description: '', cachee: true },
  ],
};
const BON = { titre: 'Cours de poterie à Lyon | Atelier Lune', description: 'Apprenez le tournage et le modelage à Lyon, en petits groupes, le soir ou le samedi. Premier cours d’essai possible.' };

describe('le relevé', () => {
  it('le lundi de la semaine', () => {
    expect(leLundi(new Date('2026-12-02T18:00:00Z'))).toBe('2026-11-30');
    expect(leLundi(new Date('2026-11-30T01:00:00Z'))).toBe('2026-11-30');
    expect(leLundi(new Date('2026-12-06T23:00:00Z'))).toBe('2026-11-30');
  });
  it('trouve la propriété Search Console du site : adresse exacte, ou domaine', () => {
    const sites = { siteEntry: [{ siteUrl: 'https://autre.fr/', permissionLevel: 'siteOwner' }, { siteUrl: 'sc-domain:atelier-lune.fr', permissionLevel: 'siteOwner' }, { siteUrl: 'https://lune.sites.vavi.dev/', permissionLevel: 'siteUnverifiedUser' }] };
    expect(laProprieteDuSite(sites, 'https://www.atelier-lune.fr')).toBe('sc-domain:atelier-lune.fr');
    expect(laProprieteDuSite(sites, 'https://lune.sites.vavi.dev')).toBeNull();
    expect(laProprieteDuSite({ siteEntry: [{ siteUrl: 'https://lune.sites.vavi.dev/', permissionLevel: 'siteFullUser' }] }, 'https://lune.sites.vavi.dev')).toBe('https://lune.sites.vavi.dev/');
    expect(laProprieteDuSite(null, 'https://x.fr')).toBeNull();
  });
  it('lit la réponse de Search Console : totaux, position pondérée, page ramenée à son chemin', () => {
    const g = lireLaReponseGoogle({ rows: [
      { keys: ['https://x.fr/cours/', 'poterie lyon'], clicks: 3, impressions: 100, position: 8 },
      { keys: ['https://x.fr/', 'atelier lune'], clicks: 5, impressions: 20, position: 1.5 },
    ] })!;
    expect(g.clics).toBe(8);
    expect(g.impressions).toBe(120);
    expect(g.position).toBe(6.9);
    expect(g.recherches[0]).toEqual({ requete: 'poterie lyon', page: '/cours', clics: 3, impressions: 100, position: 8 });
    expect(lireLaReponseGoogle({})!.clics).toBe(0);
  });
  it('dit ce qui a bougé, sans inventer d’écart quand on part de rien', () => {
    const r = (a: number, v: number): Releve => ({ semaine: 's', note: 50, pages: 2, lectures: { assistant: a, moteur: 0, entrainement: 0 }, visites: { total: v, moteurs: 0, assistants: v }, google: null, pagesLuesParLesAssistants: [] });
    expect(lesEcarts(r(15, 0), r(10, 0)).lecturesIa).toEqual({ avant: 10, apres: 15, ecart: 50 });
    expect(lesEcarts(r(15, 3), r(10, 0)).visitesIa.ecart).toBeNull();
    expect(lesEcarts(r(1, 1), null).lecturesIa.ecart).toBeNull();
  });
});

describe('les propositions, relues contre le site réel', () => {
  it('garde une proposition juste, écarte page inventée, page cachée, hors bornes, sans changement, déjà en attente', () => {
    const enAttente: Proposition[] = [{ genre: 'referencement', page: '/cours', avant: { titre: '', description: '' }, apres: BON, raison: 'r' }];
    const l = lireLesPropositions({ resume: ' Le site est peu lu. ', referencement: [
      { page: '/', ...BON, raison: 'Le titre « Accueil » ne dit rien.' },
      { page: '/', ...BON, raison: 'doublon' },
      { page: '/inventee', ...BON, raison: 'x' },
      { page: '/secret', ...BON, raison: 'x' },
      { page: '/cours', ...BON, raison: 'déjà en attente' },
      { page: '/', titre: 'Court', description: BON.description, raison: 'x' },
    ], a_claude: [{ page: '/', demande: 'Ajoute en haut de l’accueil une réponse courte : prix, durée, lieu des cours.', raison: 'Les IA citent les réponses directes.' }, { page: '/', demande: 'court', raison: 'x' }] }, D, enAttente);
    expect(l.resume).toBe('Le site est peu lu.');
    expect(l.propositions.map((p) => `${p.genre} ${p.page}`)).toEqual(['referencement /', 'claude /']);
    expect(l.ecartees).toBe(6);
    const c = l.propositions[1]!;
    expect(c.genre === 'claude' && laPhrasePourClaude('Atelier Lune', c)).toMatch(/^Dans mon site vavi « Atelier Lune », page \/ : Ajoute/);
  });
  it('la demande montre les pages publiques, leurs critères ratés et ce qui attend, jamais une page cachée', () => {
    const releve: Releve = { semaine: '2026-11-30', note: 50, pages: 2, lectures: { assistant: 4, moteur: 9, entrainement: 1 }, visites: { total: 30, moteurs: 5, assistants: 2 },
      google: { clics: 3, impressions: 100, position: 8, recherches: [{ requete: 'poterie lyon', page: '/cours', clics: 3, impressions: 100, position: 8 }] }, pagesLuesParLesAssistants: [{ chemin: '/cours', nombre: 4 }] };
    const q = laDemande({ decouverte: D, notes: [{ adresse: '/', titre: 'Accueil', description: '', note: 30, points: [{ critere: 'titre', ok: false, mesure: 7 }] }], releve, precedent: null,
      enAttente: [{ genre: 'claude', page: '/', demande: 'Ajouter une FAQ', raison: 'r' }] });
    expect(q.prompt).toContain('## Page /cours');
    expect(q.prompt).toContain('"poterie lyon" (100 impressions');
    expect(q.prompt).toContain('Failing criteria: titre (7)');
    expect(q.prompt).toContain('Ajouter une FAQ');
    expect(q.prompt).not.toContain('/secret');
    expect(q.system).toMatch(/never invent/);
  });
});

function deps(o: Partial<DependancesDeLaVeille> = {}): DependancesDeLaVeille & { gardes: { releve: Releve | null; propositions: Proposition[] } } {
  const gardes = { releve: null as Releve | null, propositions: [] as Proposition[] };
  return {
    gardes, semaine: '2026-11-30', modele: 'm',
    decouverte: async () => D, imageDePartage: async () => false,
    passages: async () => [{ jour: '2026-12-01', robot: 'ChatGPT-User', famille: 'assistant', chemin: '/cours', nombre: 2 }],
    visites: async () => [{ chemin: '/', referent: 'chatgpt.com', campagne: null }, { chemin: '/', referent: 'www.google.fr', campagne: null }, { chemin: '/', referent: null, campagne: null }],
    google: async () => null, precedent: async () => null, enAttente: async () => [], cleIA: async () => null,
    appeler: async () => ({ lu: false, pourquoi: 'non appelé' }),
    garderLeReleve: async (r) => { gardes.releve = r; return true; },
    garderLesPropositions: async (ps) => { gardes.propositions.push(...ps); return true; },
    ...o,
  };
}

describe('une course de l’agent', () => {
  it('sans clé : relève et garde la semaine, ne propose rien, le dit', async () => {
    const d = deps();
    const r = await veiller(d);
    expect(r).toMatchObject({ fait: true, propositions: 0, sansIA: 'sans_cle' });
    expect(d.gardes.releve).toMatchObject({ semaine: '2026-11-30', pages: 2, lectures: { assistant: 2 }, visites: { total: 3, moteurs: 1, assistants: 1 }, google: null });
  });
  it('avec la clé du propriétaire : les propositions du modèle relues puis gardées', async () => {
    const appeler = vi.fn(async () => ({ lu: true as const, valeur: { stop_reason: 'tool_use', usage: { input_tokens: 1000, output_tokens: 200 },
      content: [{ type: 'tool_use', name: 'reponse', input: { resume: 'Peu lu.', referencement: [{ page: '/', ...BON, raison: 'Titre vide de sens.' }, { page: '/x', ...BON, raison: 'x' }], a_claude: [] } }] } }));
    const d = deps({ cleIA: async () => 'sk-ant-proprietaire', appeler });
    const r = await veiller(d);
    expect(r).toMatchObject({ fait: true, propositions: 1, ecartees: 1, jetons: 1200 });
    expect(appeler).toHaveBeenCalledWith('sk-ant-proprietaire', expect.objectContaining({ model: 'm', tools: [expect.objectContaining({ name: 'reponse' })] }));
    expect(d.gardes.propositions).toEqual([{ genre: 'referencement', page: '/', avant: { titre: 'Accueil', description: '' }, apres: BON, raison: 'Titre vide de sens.' }]);
  });
  it('trop de propositions en attente : mesure sans appeler le modèle', async () => {
    const appeler = vi.fn();
    const attente = Array.from({ length: EN_ATTENTE_AU_PLUS }, (): Proposition => ({ genre: 'claude', page: '/', demande: 'x'.repeat(30), raison: 'r' }));
    const r = await veiller(deps({ cleIA: async () => 'k', appeler, enAttente: async () => attente }));
    expect(r).toMatchObject({ fait: true, sansIA: 'en_attente' });
    expect(appeler).not.toHaveBeenCalled();
  });
  it('un refus d’Anthropic est dit, le relevé reste gardé', async () => {
    const d = deps({ cleIA: async () => 'k', appeler: async () => ({ lu: false, pourquoi: 'le compte Anthropic du propriétaire n’a plus de crédit' }) });
    expect(await veiller(d)).toMatchObject({ fait: true, sansIA: 'le compte Anthropic du propriétaire n’a plus de crédit' });
    expect(d.gardes.releve).not.toBeNull();
  });
  it('sans découverte ni base : rien n’est gardé, l’étape est nommée', async () => {
    expect(await veiller(deps({ decouverte: async () => null }))).toMatchObject({ fait: false });
    expect(await veiller(deps({ passages: async () => null }))).toEqual({ fait: false, pourquoi: 'the database did not answer' });
  });
  it('la migration : clé de service seule, réveil du lundi', () => {
    const sql = laMigrationDeLaVeille();
    expect(sql).toMatch(/REVOKE ALL ON public\.vavi_seo_propositions FROM PUBLIC, anon, authenticated/);
    expect(sql).toMatch(/cron\.schedule\('vavi-agent-seo', '0 5-9 \* \* 1'/);
  });
});

import { lesConstats, enMots } from '@/lib/veille-seo/les-constats';
describe('les constats, sans modèle (incident du 03/12 : sans clé, l’agent ne disait rien de ce qu’il avait vu)', () => {
  it('dit le site entier puis chaque page, et où corriger', () => {
    const c = lesConstats([
      { adresse: '/', titre: 'Agence Vavi', description: 'x', note: 50, points: [{ critere: 'titre', ok: false, mesure: 11 }, { critere: 'image', ok: false }, { critere: 'editeur', ok: false }] },
      { adresse: '/contact', titre: 'Contact · Agence Vavi', description: 'y', note: 67, points: [{ critere: 'titre', ok: true, mesure: 21 }, { critere: 'image', ok: false }] },
    ], { google: null, lectures: { assistant: 0, moteur: 0, entrainement: 0 } });
    expect(c.map((x) => x.code)).toEqual(['editeur', 'image', 'google', 'aucune_lecture_ia', 'titre']);
    expect(enMots(c[4]!, 'fr')).toMatch(/^Le titre de l’accueil fait 11 caractères : trop court/);
  });
  it('une course sans clé garde ses constats et dit pourquoi rien n’est rédigé', async () => {
    const d = deps();
    await veiller(d);
    expect(d.gardes.releve?.ia).toEqual({ etat: 'sans_cle', propositions: 0 });
    expect(d.gardes.releve?.constats?.some((x) => x.code === 'titre' && x.page === '/')).toBe(true);
  });
});
