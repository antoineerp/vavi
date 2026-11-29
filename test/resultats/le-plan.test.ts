/** Le plan marketing et commercial (29/11) : lu sans être réécrit, chaque écart dit ; l'avancement face au rythme du mois. */
import { describe, expect, it } from 'vitest';
import { lAvancement, lireLePlan, LE_PLAN_PAS_A_PAS } from '@/lib/resultats/le-plan';
import { lePrompt } from '@/lib/consignes/prompts';

describe('le plan', () => {
  it('absent : null ; illisible : dit', () => {
    expect(lireLePlan(undefined, [])).toBeNull();
    expect(lireLePlan('{', [])?.ecarts).toEqual(['src/plan.json is not valid JSON']);
  });
  it('lit offre, cibles, objectifs, actions ; laisse de côté et dit ce qui ne se lit pas', () => {
    const p = lireLePlan(JSON.stringify({
      offre: 'Sites pour artisans', cibles: [{ nom: 'Plombiers du Rhône', pourquoi: 'pas de site' }, 'Électriciens'],
      objectifs: [{ mesure: 'messages', par_mois: 20 }, { mesure: 'abonnes', par_mois: 3 }, { mesure: 'ventes', par_mois: -1 }],
      canaux: ['courriel', 'LinkedIn'], budget_par_mois: 50,
      actions: [
        { titre: 'Trouver 20 entreprises', qui: 'agent:prospecter', quand: 'chaque lundi' },
        { titre: 'Relancer', qui: 'agent:inconnu' },
        { titre: 'Salon', qui: 'moi', campagne: 'Salon Lyon' },
        { titre: 'Poster', qui: 'Claude' },
      ],
    }), ['prospecter']);
    expect(p?.plan).toMatchObject({ offre: 'Sites pour artisans', cibles: [{ nom: 'Plombiers du Rhône' }, { nom: 'Électriciens', pourquoi: null }], objectifs: [{ mesure: 'messages', par_mois: 20 }], budget_par_mois: 50 });
    expect(p?.plan.actions.map((a) => a.qui)).toEqual([{ agent: 'prospecter' }, { agent: 'inconnu' }, 'moi']);
    expect(p?.plan.actions[2]?.campagne).toBeNull();
    expect(p?.ecarts).toEqual([
      expect.stringMatching(/^objectifs\[1\]/), expect.stringMatching(/^objectifs\[2\]/),
      'actions[1]: app.json declares no agent « inconnu »', expect.stringMatching(/^actions\[2\]\.campagne/), expect.stringMatching(/^actions\[3\]\.qui/),
    ]);
  });
  it('l’avancement : la part atteinte et le rythme attendu au jour du mois', () => {
    expect(lAvancement({ mesure: 'messages', par_mois: 30 }, 12, 15, 30)).toEqual({ reel: 12, part: 40, attendu: 15, enAvance: false });
    expect(lAvancement({ mesure: 'ventes', par_mois: 4 }, 3, 10, 30)).toMatchObject({ part: 75, enAvance: true });
  });
  it('Claude reçoit le pas-à-pas et le prompt « Trouver des clients » y renvoie', () => {
    expect(LE_PLAN_PAS_A_PAS.join(' ')).toMatch(/ctx\.courriel\.preparer/);
    const p = lePrompt('vendre', { projet: 'Atelier' }, 'fr');
    expect(p.trouve && p.messages[0].content.text).toMatch(/console\.how_to\.marketing_plan/);
  });
});
