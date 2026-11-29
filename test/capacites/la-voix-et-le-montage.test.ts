/** La voix et le montage d'une vidéo sur le serveur (29/11) : les fonctions pures, puis le vrai, là où les modèles et ffmpeg sont posés. */
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { direUnTexte, lireLaDemandeDeVoix, VOIX } from '@/lib/capacites/la-voix';
import { enLignes, laDureeTotale, leFormat, lesArgumentsDuMontage, lesDurees, monterUneVideo } from '@/lib/capacites/le-montage';

describe('la demande d’une voix', () => {
  it('répare ce dont le sens est sûr', () => {
    expect(lireLaDemandeDeVoix({ texte: ' Bonjour \n à tous ', langue: 'fr-FR', voix: 'Male', vitesse: 3 })).toEqual({ lu: true, valeur: { texte: 'Bonjour à tous', langue: 'fr', timbre: 'homme', vitesse: 1.4 } });
    expect(lireLaDemandeDeVoix({ texte: 'Hi', langue: 'English' })).toEqual({ lu: true, valeur: { texte: 'Hi', langue: 'en', timbre: 'femme', vitesse: 1 } });
    expect(lireLaDemandeDeVoix({ texte: 'Olá', langue: 'pt_BR', vitesse: 'vite' })).toMatchObject({ lu: true, valeur: { langue: 'pt', vitesse: 1 } });
  });
  it('refuse le reste, en disant quoi donner', () => {
    expect(lireLaDemandeDeVoix({})).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/texte/) });
    expect(lireLaDemandeDeVoix({ texte: 'x'.repeat(1501) })).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/1500 characters/) });
    expect(lireLaDemandeDeVoix({ texte: 'x', langue: 'ja' })).toMatchObject({ lu: false });
    expect(lireLaDemandeDeVoix({ texte: 'x', voix: 'robot' })).toMatchObject({ lu: false });
  });
  it('chaque langue a une voix de femme et une d’homme', () => {
    for (const l of Object.values(VOIX)) { expect(l.femme.nom).toBeTruthy(); expect(l.homme.nom).toBeTruthy(); expect(l.femme.sid).not.toBe(l.homme.sid); }
  });
  it('sans les voix posées sur le serveur, un refus qui le dit', async () => {
    expect(await direUnTexte({ texte: 'x', langue: 'fr', timbre: 'femme', vitesse: 1 }, { modeles: undefined })).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/not installed/) });
  });
});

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

const ffmpeg = (() => { try { execFileSync('ffmpeg', ['-version']); return true; } catch { return false; } })();
describe.runIf(Boolean(process.env.VAVI_VOIX) && ffmpeg)('pour de vrai (les voix posées, ffmpeg)', () => {
  it('dit un texte en MP3, puis le monte sous deux photos en MP4', async () => {
    const v = await direUnTexte({ texte: 'Bonjour, voici notre nouvelle boutique.', langue: 'fr', timbre: 'homme', vitesse: 1 }, { modeles: process.env.VAVI_VOIX });
    expect(v).toMatchObject({ lu: true, valeur: { voix: 'upmc pierre' } });
    if (!v.lu) return;
    expect(v.valeur.secondes).toBeGreaterThan(1);
    const fichier = join(mkdtempSync(join(tmpdir(), 'essai-montage-')), 'photo.jpg');
    execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=640x480', '-frames:v', '1', fichier]);
    const image = readFileSync(fichier);
    const m = await monterUneVideo({ format: 'vertical', voix: v.valeur.octets, plans: [{ image, texte: 'Nouveau', secondes: null }, { image, texte: null, secondes: null }] });
    expect(m).toMatchObject({ lu: true });
    if (m.lu) expect(Buffer.from(m.valeur.octets.slice(4, 8)).toString()).toBe('ftyp');
  }, 120_000);
});
