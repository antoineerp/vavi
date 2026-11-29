/**
 * UNE VOIX, SUR LE SERVEUR, SANS SERVICE EXTÉRIEUR (Antoine, 29/11 : « toi tu m'as bien créé des voix sans branchement »).
 * Un texte devient un fichier MP3 par un modèle de synthèse LIBRE qui tourne sur le processeur du serveur de vavi, comme
 * pour la vidéo de démonstration du 28/11 : Kokoro (Apache 2.0 ; français voix de femme, anglais, espagnol, italien,
 * portugais) et Piper « upmc » (voix d'homme française ; données UPMC sous CC BY-SA 4.0), par sherpa-onnx. Rien ne part :
 * aucun tiers ne reçoit le texte. Le modèle tourne dans un processus à part, borné en temps ; sans les modèles posés
 * (`VAVI_VOIX`, image de production), un refus qui le dit.
 *
 * CE QU'IL REMPLACE (interdit 9) : seul le téléphone (Twilio) lisait un texte, pendant un appel ; aucun fichier audio.
 */
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type Issue<T> = { readonly lu: true; readonly valeur: T } | { readonly lu: false; readonly pourquoi: string };

export type LangueDeVoix = 'fr' | 'en' | 'es' | 'it' | 'pt';
export type Timbre = 'femme' | 'homme';
export const TEXTE_AU_PLUS = 1500;
export const DELAI_DE_LA_VOIX_MS = 90_000;

/** Les dossiers des modèles, sous `VAVI_VOIX` (posés par le Dockerfile). */
export const KOKORO = 'kokoro-multi-lang-v1_0';
export const PIPER_FR = 'vits-piper-fr_FR-upmc-medium';

interface Moteur { readonly moteur: 'kokoro' | 'piper'; readonly sid: number; readonly lang: string; readonly nom: string }
/** Chaque langue a une voix de femme et une d'homme ; le numéro est celui du modèle (lu dans ses métadonnées). */
export const VOIX: Readonly<Record<LangueDeVoix, Readonly<Record<Timbre, Moteur>>>> = {
  fr: { femme: { moteur: 'kokoro', sid: 30, lang: 'fr', nom: 'ff_siwis' }, homme: { moteur: 'piper', sid: 1, lang: 'fr', nom: 'upmc pierre' } },
  en: { femme: { moteur: 'kokoro', sid: 3, lang: 'en-us', nom: 'af_heart' }, homme: { moteur: 'kokoro', sid: 16, lang: 'en-us', nom: 'am_michael' } },
  es: { femme: { moteur: 'kokoro', sid: 28, lang: 'es', nom: 'ef_dora' }, homme: { moteur: 'kokoro', sid: 29, lang: 'es', nom: 'em_alex' } },
  it: { femme: { moteur: 'kokoro', sid: 35, lang: 'it', nom: 'if_sara' }, homme: { moteur: 'kokoro', sid: 36, lang: 'it', nom: 'im_nicola' } },
  pt: { femme: { moteur: 'kokoro', sid: 42, lang: 'pt-br', nom: 'pf_dora' }, homme: { moteur: 'kokoro', sid: 43, lang: 'pt-br', nom: 'pm_alex' } },
};

export interface DemandeDeVoix { readonly texte: string; readonly langue: LangueDeVoix; readonly timbre: Timbre; readonly vitesse: number }

const LANGUES: Readonly<Record<string, LangueDeVoix>> = {
  fr: 'fr', francais: 'fr', français: 'fr', french: 'fr', en: 'en', anglais: 'en', english: 'en', es: 'es', espagnol: 'es', spanish: 'es', español: 'es',
  it: 'it', italien: 'it', italian: 'it', italiano: 'it', pt: 'pt', portugais: 'pt', portuguese: 'pt', português: 'pt',
};

/** PURE — la demande, RÉPARÉE quand le sens est sûr (« fr-FR », « Français », « male », vitesse bornée), sinon refusée et dite. */
export function lireLaDemandeDeVoix(x: unknown): Issue<DemandeDeVoix> {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const texte = typeof o.texte === 'string' ? o.texte.replace(/\s+/g, ' ').trim() : '';
  if (!texte) return { lu: false, pourquoi: 'voix.dire: give the `texte` to say' };
  if (texte.length > TEXTE_AU_PLUS) return { lu: false, pourquoi: `voix.dire: ${TEXTE_AU_PLUS} characters at most (about 1 min 40 of speech); cut the text and say it in several files` };
  const l = typeof o.langue === 'string' && o.langue.trim() ? o.langue.trim().toLowerCase().split(/[-_]/)[0]! : 'fr';
  const langue = LANGUES[l];
  if (!langue) return { lu: false, pourquoi: `voix.dire: the voices speak fr, en, es, it, pt; « ${String(o.langue).slice(0, 20)} » is not one of them` };
  const v = typeof o.voix === 'string' ? o.voix.trim().toLowerCase() : 'femme';
  const timbre: Timbre | null = /^(femme|f|woman|female|feminine)$/.test(v) ? 'femme' : /^(homme|h|m|man|male|masculine)$/.test(v) ? 'homme' : null;
  if (!timbre) return { lu: false, pourquoi: 'voix.dire: `voix` is « femme » or « homme »' };
  const s = Number(o.vitesse ?? 1);
  return { lu: true, valeur: { texte, langue, timbre, vitesse: Number.isFinite(s) ? Math.min(Math.max(s, 0.7), 1.4) : 1 } };
}

/** Le programme qui parle, dans un processus à part : il lit sa demande, écrit le WAV. Sa seule dépendance : sherpa-onnx-node. */
export const PROGRAMME_DE_LA_VOIX = String.raw`
const fs = require('node:fs'), path = require('node:path');
const [demande, sortie] = process.argv.slice(2);
const d = JSON.parse(fs.readFileSync(demande, 'utf8'));
const sherpa = require('sherpa-onnx-node');
const m = d.modeles;
const model = d.moteur === 'kokoro'
  ? { kokoro: { model: path.join(m, '${KOKORO}/model.onnx'), voices: path.join(m, '${KOKORO}/voices.bin'), tokens: path.join(m, '${KOKORO}/tokens.txt'),
      dataDir: path.join(m, '${KOKORO}/espeak-ng-data'), lang: d.lang,
      ...(d.lang.startsWith('en') ? { lexicon: path.join(m, '${KOKORO}/lexicon-us-en.txt') } : {}) } }
  : { vits: { model: path.join(m, '${PIPER_FR}/fr_FR-upmc-medium.onnx'), tokens: path.join(m, '${PIPER_FR}/tokens.txt'), dataDir: path.join(m, '${PIPER_FR}/espeak-ng-data') } };
const tts = new sherpa.OfflineTts({ model: { ...model, numThreads: 2, provider: 'cpu', debug: false }, maxNumSentences: 2 });
const a = tts.generate({ text: d.texte, sid: d.sid, speed: d.vitesse });
if (!a.samples || a.samples.length === 0) { console.error('no audio'); process.exit(2); }
sherpa.writeWave(sortie, { samples: a.samples, sampleRate: a.sampleRate });
`;

export type Executer = (commande: string, args: readonly string[], o: { readonly delaiMs: number; readonly env?: NodeJS.ProcessEnv }) => Promise<{ readonly ok: boolean; readonly sortie: string }>;
export const executerPourDeVrai: Executer = (commande, args, o) => new Promise((resoudre) => {
  execFile(commande, [...args], { timeout: o.delaiMs, maxBuffer: 4 * 1024 * 1024, ...(o.env ? { env: o.env } : {}) }, (e, stdout, stderr) => resoudre({ ok: !e, sortie: `${stdout}${stderr}${e && !stderr ? e.message : ''}`.trim().slice(-600) }));
});

/**
 * Une voix ou un montage à la fois sur ce serveur : chacun prend les deux processeurs ; les pages et les autres agents
 * attendent quelques secondes plutôt que de tout ralentir.
 */
let laFile: Promise<unknown> = Promise.resolve();
export function aSonTour<T>(travail: () => Promise<T>): Promise<T> {
  const r = laFile.then(travail, travail);
  laFile = r.catch(() => undefined);
  return r;
}

/** Dit le texte ; rend le MP3 et sa durée, ou le motif. `modeles` : le dossier `VAVI_VOIX`. */
export function direUnTexte(d: DemandeDeVoix, o: { readonly modeles: string | undefined; readonly executer?: Executer }): Promise<Issue<{ readonly octets: Uint8Array; readonly secondes: number; readonly voix: string }>> {
  return aSonTour(() => dire(d, o));
}

async function dire(d: DemandeDeVoix, o: { readonly modeles: string | undefined; readonly executer?: Executer }): Promise<Issue<{ readonly octets: Uint8Array; readonly secondes: number; readonly voix: string }>> {
  if (!o.modeles) return { lu: false, pourquoi: 'voix.dire: the voices are not installed on this vavi server' };
  const executer = o.executer ?? executerPourDeVrai;
  const v = VOIX[d.langue][d.timbre];
  const dossier = mkdtempSync(join(tmpdir(), 'vavi-voix-'));
  try {
    writeFileSync(join(dossier, 'parler.cjs'), PROGRAMME_DE_LA_VOIX);
    writeFileSync(join(dossier, 'demande.json'), JSON.stringify({ modeles: o.modeles, moteur: v.moteur, sid: v.sid, lang: v.lang, texte: d.texte, vitesse: d.vitesse }));
    const wav = join(dossier, 'voix.wav');
    const p = await executer(process.execPath, [join(dossier, 'parler.cjs'), join(dossier, 'demande.json'), wav],
      { delaiMs: DELAI_DE_LA_VOIX_MS, env: { PATH: process.env.PATH ?? '/usr/bin:/bin', NODE_PATH: join(o.modeles, 'node_modules'), NODE_ENV: 'production' } });
    if (!p.ok) return { lu: false, pourquoi: `voix.dire: the voice could not be made (${p.sortie.split('\n').slice(-1)[0]?.slice(0, 200) || 'too long'})` };
    const mp3 = join(dossier, 'voix.mp3');
    const c = await executer('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', wav, '-af', 'apad=pad_dur=0.25', '-c:a', 'libmp3lame', '-b:a', '64k', '-ac', '1', mp3], { delaiMs: 30_000 });
    if (!c.ok) return { lu: false, pourquoi: `voix.dire: the audio could not be encoded (${c.sortie.slice(0, 200)})` };
    const r = await executer('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp3], { delaiMs: 15_000 });
    const secondes = Number(r.sortie.split('\n')[0]);
    return { lu: true, valeur: { octets: new Uint8Array(readFileSync(mp3)), secondes: Number.isFinite(secondes) ? Math.round(secondes * 100) / 100 : 0, voix: v.nom } };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}
