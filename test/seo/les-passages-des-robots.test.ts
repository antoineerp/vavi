import { describe, expect, it } from 'vitest';
import { aCompter, laMigrationDesPassages, leRobot, resumerLesPassages, type PassageCompte } from '@/lib/seo/les-passages-des-robots';

describe('les passages des robots', () => {
  it('reconnaît un assistant, un robot d’entraînement et un moteur à leur User-Agent', () => {
    expect(leRobot('Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot')).toEqual({ nom: 'ChatGPT-User', famille: 'assistant' });
    expect(leRobot('Mozilla/5.0 (compatible; Claude-User/1.0; +Claude-User@anthropic.com)')).toEqual({ nom: 'Claude-User', famille: 'assistant' });
    expect(leRobot('Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)')).toEqual({ nom: 'ClaudeBot', famille: 'entrainement' });
    expect(leRobot('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')).toEqual({ nom: 'Googlebot', famille: 'moteur' });
    expect(leRobot('Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)')?.famille).toBe('assistant');
  });

  it('ne prend pas un nom pour un autre, ni un navigateur pour un robot', () => {
    expect(leRobot('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15')).toBeNull();
    expect(leRobot('Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15 (Applebot/0.1)')).toEqual({ nom: 'Applebot', famille: 'moteur' });
    expect(leRobot('Applebot-Extended/1.0')).toBeNull();
    expect(leRobot('')).toBeNull();
    expect(leRobot(null)).toBeNull();
  });

  it('ne compte que le site en ligne servi : pages et fichiers de découverte', () => {
    expect(aCompter('en_ligne', 200, 'text/html; charset=utf-8', '/cours')).toBe(true);
    expect(aCompter('en_ligne', 200, 'text/plain; charset=utf-8', '/llms.txt')).toBe(true);
    expect(aCompter('en_ligne', 200, 'image/png', '/photo.png')).toBe(false);
    expect(aCompter('en_ligne', 404, 'text/html', '/rien')).toBe(false);
    expect(aCompter('apercu', 200, 'text/html', '/')).toBe(false);
  });

  it('résume une période : familles, robots, pages lues par les assistants', () => {
    const l: PassageCompte[] = [
      { jour: '2026-12-01', robot: 'ChatGPT-User', famille: 'assistant', chemin: '/tarifs', nombre: 3 },
      { jour: '2026-12-02', robot: 'Claude-User', famille: 'assistant', chemin: '/tarifs', nombre: 1 },
      { jour: '2026-12-02', robot: 'Claude-User', famille: 'assistant', chemin: '/llms.txt', nombre: 2 },
      { jour: '2026-11-30', robot: 'Googlebot', famille: 'moteur', chemin: '/', nombre: 5 },
    ];
    const r = resumerLesPassages(l);
    expect(r.total).toBe(11);
    expect(r.parFamille).toEqual({ assistant: 6, entrainement: 0, moteur: 5 });
    expect(r.pagesLuesParLesAssistants).toEqual([{ chemin: '/tarifs', nombre: 4 }]);
    expect(r.dernierPassage).toEqual({ assistant: '2026-12-02', entrainement: null, moteur: '2026-11-30' });
    expect(r.parRobot[0]).toEqual({ robot: 'Googlebot', famille: 'moteur', nombre: 5 });
  });

  it('la migration ne s’ouvre qu’à la clé de service', () => {
    const sql = laMigrationDesPassages();
    expect(sql).toMatch(/REVOKE ALL ON public\.vavi_passages_des_robots FROM PUBLIC, anon, authenticated/);
    expect(sql).toMatch(/ON CONFLICT \(projet, jour, robot, chemin\) DO UPDATE/);
  });
});
