/**
 * Une vidéo de l'app (`lib/images/la-video.ts`) : `/videos/<projet>/<empreinte>.<mp4|webm>`, lue au magasin et servie à
 * toute app, par morceaux quand le navigateur les demande (Safari ne lit une vidéo qu'ainsi). Son nom est son empreinte :
 * gardée en cache un an. Rien d'autre que ces noms n'est lu, et la réponse ne s'interprète jamais comme une page.
 */
import { magasinS3 } from '@/lib/publication/le-magasin';
import { FICHIER_D_UNE_VIDEO, TYPES_DES_VIDEOS, laCleDeLaVideo, leMorceauDemande } from '@/lib/images/la-video';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function GET(r: Request, { params }: { params: Promise<{ projet: string; fichier: string }> }) {
  const { projet, fichier } = await params;
  if (!ID.test(projet) || !FICHIER_D_UNE_VIDEO.test(fichier)) return new Response('introuvable', { status: 404 });
  const magasin = magasinS3();
  if (!magasin.lu) return new Response('indisponible', { status: 503 });
  const cle = laCleDeLaVideo(projet, fichier);
  const entetes = {
    'content-type': TYPES_DES_VIDEOS[fichier.split('.')[1]!]!, 'cache-control': 'public, max-age=31536000, immutable', 'accept-ranges': 'bytes',
    'content-security-policy': "default-src 'none'; sandbox", 'cross-origin-resource-policy': 'cross-origin', 'access-control-allow-origin': '*',
  };
  const range = r.headers.get('range');
  const m = magasin.magasin;
  if (range && m.lireUnMorceau) {
    const t = await m.tete(cle).catch(() => null);
    if (t === null) return new Response('indisponible', { status: 503 });
    if (t === 'absent') return new Response('introuvable', { status: 404 });
    const morceau = leMorceauDemande(range, t.taille);
    if (morceau === 'hors') return new Response(null, { status: 416, headers: { ...entetes, 'content-range': `bytes */${t.taille}` } });
    if (morceau) {
      const o = await m.lireUnMorceau(cle, morceau.debut, morceau.fin).catch(() => null);
      if (o === null) return new Response('indisponible', { status: 503 });
      if (o === 'absent') return new Response('introuvable', { status: 404 });
      return new Response(new Uint8Array(o.octets), { status: 206, headers: { ...entetes, 'content-range': `bytes ${morceau.debut}-${morceau.debut + o.octets.length - 1}/${t.taille}`, 'content-length': String(o.octets.length) } });
    }
  }
  const o = await m.lire(cle).catch(() => null);
  if (o === null) return new Response('indisponible', { status: 503 });
  if (o === 'absent') return new Response('introuvable', { status: 404 });
  return new Response(new Uint8Array(o.octets), { headers: { ...entetes, 'content-length': String(o.octets.length) } });
}
