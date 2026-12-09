// Repris de constructor-v13@5bb786e : lib/payments/stripe-signature.ts et lib/ecommerce/payments.ts (la session Checkout)
/**
 * STRIPE, SUR LE COMPTE DU PROPRIÉTAIRE DE L'APP — par la clé de vavi et l'en-tête `Stripe-Account` du compte que vavi
 * lui a relié (Stripe Connect, paiement direct : l'argent va chez lui). Deux gestes, sans SDK :
 *   · `ouvrirUneSessionStripe` — une session Checkout aux articles que la plateforme a chiffrés en base : INTÉGRÉE à la page
 *     du panier de la boutique (`ui_mode: embedded_page`, montée par Stripe.js dans le site ; Antoine, 07/12) quand la
 *     clé publique de vavi est posée, sinon la page hébergée par Stripe (la redirection d'avant). Les moyens de paiement
 *     ne sont jamais nommés ici : Stripe montre ceux que le marchand a activés dans SON tableau de bord (carte, Klarna,
 *     Apple Pay…), selon le montant, la devise et le pays de l'acheteur ; Link seul est retiré de la page intégrée (09/12) ;
 *   · `verifierLaSignature` — le webhook n'est cru que signé : HMAC-SHA256 sur les OCTETS REÇUS, horodatage borné
 *     (le rejeu), toutes les signatures `v1` essayées (la rotation du secret), comparaison à temps constant.
 * Le SDK Stripe exigerait une instance par clé ; un HMAC suffit, et se lit en vingt lignes.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export const TOLERANCE_DE_LA_SIGNATURE_S = 300;

export type VerdictDeSignature = { readonly valide: true } | { readonly valide: false; readonly motif: 'entete-illisible' | 'horodatage-hors-fenetre' | 'signature-non-concordante' };

export function verifierLaSignature(corps: string, entete: string | null | undefined, secret: string, maintenantS = Math.floor(Date.now() / 1000)): VerdictDeSignature {
  if (!entete || !secret) return { valide: false, motif: 'entete-illisible' };
  const parts = new Map<string, string[]>();
  for (const p of entete.split(',')) {
    const i = p.indexOf('=');
    if (i > 0) parts.set(p.slice(0, i).trim(), [...(parts.get(p.slice(0, i).trim()) ?? []), p.slice(i + 1).trim()]);
  }
  const t = Number(parts.get('t')?.[0]);
  const signatures = parts.get('v1') ?? [];
  if (!Number.isFinite(t) || signatures.length === 0) return { valide: false, motif: 'entete-illisible' };
  if (Math.abs(maintenantS - t) > TOLERANCE_DE_LA_SIGNATURE_S) return { valide: false, motif: 'horodatage-hors-fenetre' };
  const attendu = Buffer.from(createHmac('sha256', secret).update(`${t}.`).update(Buffer.from(corps, 'utf8')).digest('hex'), 'utf8');
  const concorde = signatures.some((s) => { const b = Buffer.from(s, 'utf8'); return b.length === attendu.length && timingSafeEqual(b, attendu); });
  return concorde ? { valide: true } : { valide: false, motif: 'signature-non-concordante' };
}

/**
 * Ce qu'un évènement dit du paiement. `checkout.session.completed` ne veut pas dire « payé » : un moyen asynchrone
 * (virement, prélèvement) complète la session avant d'encaisser ; `payment_status` tranche. `null` : rien à faire.
 */
export function lePaiementDeLEvenement(type: string, objet: unknown): 'paye' | 'en_attente' | null {
  const s = (objet ?? {}) as { payment_status?: unknown };
  if (type === 'checkout.session.completed') return s.payment_status === 'paid' ? 'paye' : 'en_attente';
  if (type === 'checkout.session.async_payment_succeeded') return 'paye';
  return null;
}

/** L'appel HTTP vers Stripe : `fetch`, ou un double dans les essais. */
export type AppelStripe = (url: string, init: { method: 'POST' | 'GET'; headers: Record<string, string>; body?: string }) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

export interface SessionAOuvrir {
  readonly devise: string;
  readonly articles: ReadonlyArray<{ readonly libelle: string; readonly centimes: number; readonly quantite: number }>;
  readonly courriel: string | null;
  readonly metadonnees: Readonly<Record<string, string>>;
  readonly retourOk: string; readonly retourAnnule: string;
  /** Intégrée au site : la session rend un secret que Stripe.js monte dans la page du panier, puis revient à `retourOk`. */
  readonly integree?: boolean;
}

/**
 * La version de l'API Stripe de la page intégrée, la même que le Stripe.js chargé par le gabarit
 * (`https://js.stripe.com/dahlia/stripe.js`) : `embedded_page` et `createEmbeddedCheckoutPage` y sont nommés ainsi.
 */
export const VERSION_STRIPE_INTEGREE = '2026-03-25.dahlia';

export type SessionOuverte =
  | { readonly ouverte: true; readonly id: string; readonly url: string }
  | { readonly ouverte: true; readonly id: string; readonly secret: string }
  | { readonly ouverte: false; readonly pourquoi: string };

/** Ouvre une session Checkout : son identifiant et son adresse (hébergée) ou son secret (intégrée), ou pourquoi Stripe a refusé. */
export async function ouvrirUneSessionStripe(appel: AppelStripe, cle: string, compte: string, s: SessionAOuvrir): Promise<SessionOuverte> {
  const corps = s.integree ? new URLSearchParams({ mode: 'payment', ui_mode: 'embedded_page', return_url: s.retourOk })
    : new URLSearchParams({ mode: 'payment', success_url: s.retourOk, cancel_url: s.retourAnnule });
  if (s.courriel) corps.set('customer_email', s.courriel);
  // Link jamais montré dans la page intégrée (Antoine, 09/12) : l'adresse de l'acheteur, déjà saisie au panier, ouvrait Link en
  // premier, qui demandait un code ; l'acheteur devait cliquer « Payer sans Link » pour voir la carte et Klarna. Ce paramètre
  // existe depuis l'API 2025-04-30.basil : la page intégrée l'appelle à sa version (`VERSION_STRIPE_INTEGREE`), la page
  // hébergée à la version du compte de vavi, qui peut le précéder : elle ne l'envoie pas.
  if (s.integree) corps.set('wallet_options[link][display]', 'never');
  s.articles.forEach((a, i) => {
    corps.set(`line_items[${i}][price_data][currency]`, s.devise.toLowerCase());
    corps.set(`line_items[${i}][price_data][unit_amount]`, String(a.centimes));
    corps.set(`line_items[${i}][price_data][product_data][name]`, a.libelle.slice(0, 250));
    corps.set(`line_items[${i}][quantity]`, String(a.quantite));
  });
  for (const [k, v] of Object.entries(s.metadonnees)) {
    corps.set(`metadata[${k}]`, v.slice(0, 500));
    corps.set(`payment_intent_data[metadata][${k}]`, v.slice(0, 500));
  }
  const r = await appel('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST', body: corps.toString(), headers: { authorization: `Bearer ${cle}`, 'stripe-account': compte, 'content-type': 'application/x-www-form-urlencoded',
      ...(s.integree ? { 'stripe-version': VERSION_STRIPE_INTEGREE } : {}) },
  });
  const d = (await r.json().catch(() => ({}))) as { url?: unknown; id?: unknown; client_secret?: unknown; error?: { message?: unknown } };
  const pourquoi = String(d.error?.message ?? 'Stripe n’a rendu aucune session');
  if (!r.ok || typeof d.id !== 'string') return { ouverte: false, pourquoi };
  if (s.integree) return typeof d.client_secret === 'string' ? { ouverte: true, id: d.id, secret: d.client_secret } : { ouverte: false, pourquoi };
  return typeof d.url === 'string' ? { ouverte: true, id: d.id, url: d.url } : { ouverte: false, pourquoi };
}

export type Remboursement = { readonly fait: true; readonly id: string; readonly centimes: number } | { readonly fait: false; readonly pourquoi: string };

/**
 * Rembourse un paiement fait par une session Checkout, sur le compte relié du propriétaire : la session dit son paiement
 * (`payment_intent`), Stripe le rembourse de `centimes` (le reste payé au plus : Stripe refuse au-delà). `idempotence` : la
 * même clé, le même remboursement, jamais deux (un double clic, un rejeu).
 */
export async function rembourserUnPaiement(appel: AppelStripe, cle: string, compte: string, r: {
  readonly session: string; readonly centimes: number; readonly idempotence: string; readonly metadonnees: Readonly<Record<string, string>>;
}): Promise<Remboursement> {
  const entetes = { authorization: `Bearer ${cle}`, 'stripe-account': compte };
  const s = await appel(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(r.session)}`, { method: 'GET', headers: entetes });
  const session = (await s.json().catch(() => ({}))) as { payment_intent?: unknown; error?: { message?: unknown } };
  const paiement = typeof session.payment_intent === 'string' ? session.payment_intent
    : (session.payment_intent as { id?: unknown } | null)?.id;
  if (!s.ok || typeof paiement !== 'string') return { fait: false, pourquoi: String(session.error?.message ?? 'Stripe ne retrouve pas le paiement de cette commande') };
  const corps = new URLSearchParams({ payment_intent: paiement, amount: String(r.centimes) });
  for (const [k, v] of Object.entries(r.metadonnees)) corps.set(`metadata[${k}]`, v.slice(0, 500));
  const x = await appel('https://api.stripe.com/v1/refunds', { method: 'POST', body: corps.toString(),
    headers: { ...entetes, 'content-type': 'application/x-www-form-urlencoded', 'idempotency-key': r.idempotence } });
  const d = (await x.json().catch(() => ({}))) as { id?: unknown; amount?: unknown; status?: unknown; error?: { message?: unknown } };
  if (!x.ok || typeof d.id !== 'string' || d.status === 'failed' || d.status === 'canceled') return { fait: false, pourquoi: String(d.error?.message ?? `Stripe n’a pas remboursé (${String(d.status ?? 'sans réponse')})`) };
  return { fait: true, id: d.id, centimes: typeof d.amount === 'number' ? d.amount : r.centimes };
}
