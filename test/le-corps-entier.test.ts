/**
 * INCIDENT 07/12 (Antoine, TERAVELO : « la page se rafraîchit mais la photo n'a pas changé ») : en `runtime: 'nodejs'`,
 * Next 15.5 donne au middleware une copie du corps et rend l'original à la route sans attendre sa fin. Un middleware qui
 * rendait la main avant le dernier octet (session lue pendant un envoi lent) laissait la route lire un corps amputé : la
 * photo arrivait « sans fichier ». Le middleware lit désormais le corps jusqu'au bout avant toute suite.
 */
import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';

/** Un corps qui arrive lentement, en morceaux, et dit s'il a été lu jusqu'au bout. */
function unEnvoiLent(morceaux: number) {
  let lus = 0;
  const flux = new ReadableStream<Uint8Array>({
    async pull(c) {
      await new Promise((r) => setTimeout(r, 5));
      if (lus === morceaux) { c.close(); return; }
      lus++;
      c.enqueue(new Uint8Array(16 * 1024));
    },
  }, { highWaterMark: 0 });
  return { flux, toutLu: () => lus === morceaux };
}

describe('le corps d’une requête', () => {
  it('INCIDENT — le middleware ne rend la main qu’une fois le corps arrivé en entier (photo de 200 Ko envoyée lentement)', async () => {
    const e = unEnvoiLent(13);
    const r = new NextRequest('http://localhost:3000/projets/ac803b26-1a1d-40e5-9261-009154af7f99/gerer', {
      method: 'POST', body: e.flux, headers: { 'next-action': '700d58b8f3', 'content-type': 'multipart/form-data; boundary=x' },
      duplex: 'half',
    } as ConstructorParameters<typeof NextRequest>[1]);
    await middleware(r);
    expect(e.toutLu()).toBe(true);
  });
  it('une lecture (GET) n’attend rien', async () => {
    const r = await middleware(new NextRequest('http://localhost:3000/projets'));
    expect(r).toBeDefined();
  });
});
