/**
 * LE MONTAGE D'UNE VIDÉO SUR LE SERVEUR (Antoine, 29/11 : « toi tu m'as bien créé des vidéos et des voix sans branchement,
 * pourquoi cela ne fonctionnerait pas dans vavi ? »). Des photos, un texte par photo et un son que l'agent a (un fichier audio, jamais une voix synthétisée : la voix d'IA est retirée le 15/12, l'annuaire des connecteurs de Claude refuse un serveur qui fait de l'audio par IA) deviennent
 * un vrai MP4 (H.264, AAC), en format vertical (Reels, Stories), carré ou paysage : un plan par photo, cadré pour remplir
 * l'image, un lent rapprochement, un fondu entre deux plans, le texte en bandeau. Rien n'est inventé : ce sont les photos de
 * l'app. ffmpeg tourne hors du serveur Node, borné en temps ; sans ffmpeg, un refus qui le dit, jamais une vidéo à moitié.
 *
 * CE QU'IL REMPLACE (interdit 9) : un agent ne pouvait pas faire de vidéo ; `capacites.film` (gabarit) monte des photos dans le
 * navigateur de la personne, sans son, et ne sert qu'une page ouverte.
 */
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Un montage à la fois sur ce serveur : il prend les deux processeurs ; les autres agents
 * attendent quelques secondes plutôt que de tout ralentir.
 */
let laFile: Promise<unknown> = Promise.resolve();
export function aSonTour<T>(travail: () => Promise<T>): Promise<T> {
  const r = laFile.then(travail, travail);
  laFile = r.catch(() => undefined);
  return r;
}

export type Issue<T> = { readonly lu: true; readonly valeur: T } | { readonly lu: false; readonly pourquoi: string };

export type FormatDeVideo = 'vertical' | 'carre' | 'paysage';
export const DIMENSIONS: Readonly<Record<FormatDeVideo, { readonly l: number; readonly h: number }>> = {
  vertical: { l: 1080, h: 1920 }, carre: { l: 1080, h: 1080 }, paysage: { l: 1920, h: 1080 },
};
export const PLANS_AU_PLUS = 30;
export const SECONDES_AU_PLUS = 120;
export const SECONDES_PAR_PLAN = 4;
const FONDU = 0.5;
const IMAGES_PAR_SECONDE = 30;
/** Le rapprochement d'un plan, du début à la fin : assez pour que la photo vive. */
const RAPPROCHEMENT = 0.06;
export const TEXTE_PAR_PLAN = 160;
/** Ce qu'un montage a, au plus, pour finir. */
export const DELAI_DU_MONTAGE_MS = 100_000;
/** La police des bandeaux (paquet Debian fonts-dejavu-core). */
export const POLICE = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';

/** PURE — les formats dits autrement (« reel », « story », « portrait », « square », « landscape ») sont RÉPARÉS. */
export function leFormat(x: unknown): FormatDeVideo | null {
  const t = typeof x === 'string' ? x.trim().toLowerCase() : '';
  if (t === '' ) return 'vertical';
  if (/^(vertical|portrait|reel|reels|story|stories|9:16|tiktok)$/.test(t)) return 'vertical';
  if (/^(carre|carré|square|1:1)$/.test(t)) return 'carre';
  if (/^(paysage|landscape|horizontal|16:9|youtube)$/.test(t)) return 'paysage';
  return null;
}

/** PURE — un texte coupé en lignes d'au plus `largeur` caractères, au mot ; au plus 4 lignes. */
export function enLignes(texte: string, largeur: number): string[] {
  const mots = texte.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lignes: string[] = [];
  let l = '';
  for (const m of mots) {
    if (!l) l = m.slice(0, largeur);
    else if ((l + ' ' + m).length <= largeur) l += ' ' + m;
    else { lignes.push(l); l = m.slice(0, largeur); }
  }
  if (l) lignes.push(l);
  if (lignes.length > 4) { lignes.length = 4; lignes[3] = `${lignes[3]!.slice(0, largeur - 1)}…`; }
  return lignes;
}

/** PURE — la durée de chaque plan : déclarée, sinon le temps de la voix partagé, sinon 4 s ; la vidéo couvre toute la voix. */
export function lesDurees(declarees: readonly (number | null)[], voix: number | null): number[] {
  const n = declarees.length;
  const libres = declarees.filter((d) => d === null).length;
  const fixe = declarees.reduce<number>((s, d) => s + (d ?? 0), 0);
  // Les fondus mangent un peu de chaque plan : ils sont rendus au total.
  const aCouvrir = voix === null ? 0 : voix + 0.6 + FONDU * (n - 1);
  const parLibre = libres > 0 ? Math.max(SECONDES_PAR_PLAN * (voix === null ? 1 : 0.5), (aCouvrir - fixe) / libres) : 0;
  const d = declarees.map((x) => Math.min(Math.max(x ?? (voix === null ? SECONDES_PAR_PLAN : parLibre), 1), 20));
  // Toutes déclarées et trop courtes pour la voix : le dernier plan s'allonge.
  const total = d.reduce((s, x) => s + x, 0) - FONDU * (n - 1);
  if (voix !== null && total < voix + 0.6) d[n - 1] = d[n - 1]! + (voix + 0.6 - total);
  return d.map((x) => Math.round(x * 100) / 100);
}

export const laDureeTotale = (durees: readonly number[]): number => Math.round((durees.reduce((s, x) => s + x, 0) - FONDU * Math.max(durees.length - 1, 0)) * 100) / 100;

export interface PlanPose { readonly image: string; readonly lignes: readonly string[]; readonly secondes: number }

/** PURE — les arguments de ffmpeg : un plan par image (cadré, rapproché, bandeau), les fondus, la voix. Les lignes sont des fichiers (aucun échappement). */
export function lesArgumentsDuMontage(o: { readonly format: FormatDeVideo; readonly plans: readonly PlanPose[]; readonly voix: string | null; readonly police: string; readonly sortie: string }): string[] {
  const { l, h } = DIMENSIONS[o.format];
  const taille = Math.round(Math.min(l, h) * 0.05);
  const pas = Math.round(taille * 1.7);
  const args = ['-hide_banner', '-loglevel', 'error', '-y'];
  o.plans.forEach((p) => args.push('-loop', '1', '-framerate', String(IMAGES_PAR_SECONDE), '-t', String(p.secondes), '-i', p.image));
  if (o.voix) args.push('-i', o.voix);
  const filtres: string[] = [];
  o.plans.forEach((p, i) => {
    const images = Math.max(1, Math.round(p.secondes * IMAGES_PAR_SECONDE));
    const bandeau = p.lignes.map((f, k) => {
      const y = `h-${Math.round(h * 0.1)}-${(p.lignes.length - k) * pas}`;
      return `drawtext=fontfile='${o.police}':textfile='${f}':expansion=none:fontsize=${taille}:fontcolor=white:x=(w-text_w)/2:y=${y}:box=1:boxcolor=black@0.55:boxborderw=${Math.round(taille * 0.35)}`;
    });
    filtres.push(`[${i}:v]scale=${l}:${h}:force_original_aspect_ratio=increase,crop=${l}:${h},setsar=1,`
      + `zoompan=z='1+${RAPPROCHEMENT}*on/${images}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${l}x${h}:fps=${IMAGES_PAR_SECONDE},`
      + `${bandeau.length ? `${bandeau.join(',')},` : ''}format=yuv420p,settb=AVTB[p${i}]`);
  });
  let courant = 'p0';
  let decalage = 0;
  for (let i = 1; i < o.plans.length; i++) {
    decalage += o.plans[i - 1]!.secondes - FONDU;
    const sortie = i === o.plans.length - 1 ? 'v' : `x${i}`;
    filtres.push(`[${courant}][p${i}]xfade=transition=fade:duration=${FONDU}:offset=${Math.round(decalage * 100) / 100}[${sortie}]`);
    courant = sortie;
  }
  if (o.plans.length === 1) filtres.push('[p0]null[v]');
  const total = laDureeTotale(o.plans.map((p) => p.secondes));
  if (o.voix) filtres.push(`[${o.plans.length}:a]apad,atrim=0:${total},afade=t=out:st=${Math.max(total - 0.4, 0)}:d=0.4[a]`);
  args.push('-filter_complex', filtres.join(';'), '-map', '[v]', ...(o.voix ? ['-map', '[a]', '-c:a', 'aac', '-b:a', '128k'] : []),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-r', String(IMAGES_PAR_SECONDE), '-t', String(total), '-movflags', '+faststart', o.sortie);
  return args;
}

export interface PlanDemande { readonly image: Uint8Array; readonly texte: string | null; readonly secondes: number | null }

export type Executer = (commande: string, args: readonly string[], delaiMs: number) => Promise<{ readonly ok: boolean; readonly sortie: string }>;
export const executerPourDeVrai: Executer = (commande, args, delaiMs) => new Promise((resoudre) => {
  execFile(commande, [...args], { timeout: delaiMs, maxBuffer: 4 * 1024 * 1024 }, (e, stdout, stderr) => resoudre({ ok: !e, sortie: `${stdout}${stderr}${e && !stderr ? e.message : ''}`.trim().slice(-600) }));
});

/** La durée d'un fichier audio (ffprobe) ; `null` s'il ne se lit pas. */
export async function laDureeDe(chemin: string, executer: Executer = executerPourDeVrai): Promise<number | null> {
  const r = await executer('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', chemin], 15_000);
  const d = Number(r.sortie.split('\n')[0]);
  return r.ok && Number.isFinite(d) && d > 0 ? d : null;
}

/** Monte la vidéo ; rend le MP4 et sa durée, ou le motif. */
export interface DemandeDeMontage { readonly format: FormatDeVideo; readonly plans: readonly PlanDemande[]; readonly voix: Uint8Array | null; readonly executer?: Executer; readonly police?: string }
export function monterUneVideo(o: DemandeDeMontage): Promise<Issue<{ readonly octets: Uint8Array; readonly secondes: number }>> {
  return aSonTour(() => monter(o));
}

async function monter(o: DemandeDeMontage): Promise<Issue<{ readonly octets: Uint8Array; readonly secondes: number }>> {
  const executer = o.executer ?? executerPourDeVrai;
  if (o.plans.length === 0) return { lu: false, pourquoi: 'video.monter: give at least one image in `plans`' };
  if (o.plans.length > PLANS_AU_PLUS) return { lu: false, pourquoi: `video.monter: ${PLANS_AU_PLUS} images at most` };
  const dossier = mkdtempSync(join(tmpdir(), 'vavi-montage-'));
  try {
    let voix: string | null = null;
    let dureeVoix: number | null = null;
    if (o.voix) {
      voix = join(dossier, 'voix.audio');
      writeFileSync(voix, o.voix);
      dureeVoix = await laDureeDe(voix, executer);
      if (dureeVoix === null) return { lu: false, pourquoi: 'video.monter: the sound is not an audio file' };
      if (dureeVoix > SECONDES_AU_PLUS) return { lu: false, pourquoi: `video.monter: the sound lasts more than ${SECONDES_AU_PLUS} s` };
    }
    const durees = lesDurees(o.plans.map((p) => p.secondes), dureeVoix);
    if (laDureeTotale(durees) > SECONDES_AU_PLUS + 1) return { lu: false, pourquoi: `video.monter: the video would last more than ${SECONDES_AU_PLUS} s; fewer images, or shorter ones` };
    const largeur = o.format === 'paysage' ? 46 : 28;
    const plans: PlanPose[] = o.plans.map((p, i) => {
      const image = join(dossier, `plan-${i}.image`);
      writeFileSync(image, p.image);
      const lignes = enLignes((p.texte ?? '').slice(0, TEXTE_PAR_PLAN), largeur).map((t, k) => {
        const f = join(dossier, `plan-${i}-ligne-${k}.txt`);
        writeFileSync(f, t);
        return f;
      });
      return { image, lignes, secondes: durees[i]! };
    });
    const sortie = join(dossier, 'video.mp4');
    const r = await executer('ffmpeg', lesArgumentsDuMontage({ format: o.format, plans, voix, police: o.police ?? POLICE, sortie }), DELAI_DU_MONTAGE_MS);
    if (!r.ok) {
      if (/ENOENT|not found/i.test(r.sortie)) return { lu: false, pourquoi: 'video.monter: ffmpeg is not installed on this vavi server' };
      if (/Invalid data|could not find codec|Error opening input/i.test(r.sortie)) return { lu: false, pourquoi: 'video.monter: an image could not be read (give PNG, JPEG or WebP images)' };
      return { lu: false, pourquoi: `video.monter: the montage failed (${r.sortie.split('\n').slice(-2).join(' ').slice(0, 240) || 'too long'})` };
    }
    return { lu: true, valeur: { octets: new Uint8Array(readFileSync(sortie)), secondes: laDureeTotale(durees) } };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}
