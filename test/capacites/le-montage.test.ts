/** Le montage d'une vidéo sur le serveur (29/11) : les fonctions pures. La voix de synthèse est retirée le 15/12 (`test/agents/le-telephone-d-un-agent.test.ts`). */
import { describe, expect, it } from 'vitest';
import { enLignes, laDureeTotale, leFormat, lesArgumentsDuMontage, lesDurees, monterUneVideo } from '@/lib/capacites/le-montage';

describe('le montage', () => {
  it('répare le format dit autrement, refuse l’inconnu', () => {
    expect([leFormat(undefined), leFormat('Reel'), leFormat('story'), leFormat('Square'), leFormat('16:9'), leFormat('cinemascope')]).toEqual(['vertical', 'vertical', 'vertical', 'carre', 'paysage', null]);
  });
  it('coupe un texte au mot, en quatre lignes au plus', () => {
    expect(enLignes('Le pain de campagne sort du four à sept heures', 20)).toEqual(['Le pain de campagne', 'sort du four à sept', 'heures']);
    expect(enLignes('a '.repeat(100), 3)).toHaveLength(4);
  });
  it('donne à chaque plan sa durée : déclarée, ou la voix partagée ; la vidéo couvre toute la voix', () => {
    expect(lesDurees([null, null], null)).toEqual([4, 4]);
    const d = lesDurees([null, null, null], 20);
    expect(laDureeTotale(d)).toBeGreaterThanOrEqual(20.6);
    const fixe = lesDurees([2, 2], 10);
    expect(laDureeTotale(fixe)).toBeCloseTo(10.6, 1);
    expect(lesDurees([99, 0.1], null)).toEqual([20, 1]);
  });
  it('pose les fondus et la voix ; les textes passent par des fichiers, jamais dans le filtre', () => {
    const a = lesArgumentsDuMontage({ format: 'carre', voix: '/t/v.mp3', police: '/p.ttf', sortie: '/t/o.mp4',
      plans: [{ image: '/t/1', lignes: ['/t/l0'], secondes: 4 }, { image: '/t/2', lignes: [], secondes: 4 }] });
    const filtre = a[a.indexOf('-filter_complex') + 1]!;
    expect(filtre).toMatch(/xfade=transition=fade:duration=0.5:offset=3.5\[v\]/);
    expect(filtre).toMatch(/textfile='\/t\/l0':expansion=none/);
    expect(filtre).toMatch(/\[2:a\]apad,atrim=0:7.5/);
    expect(a.slice(-1)).toEqual(['/t/o.mp4']);
  });
  it('refuse une vidéo sans image', async () => {
    expect(await monterUneVideo({ format: 'vertical', plans: [], voix: null })).toMatchObject({ lu: false });
  });
});

