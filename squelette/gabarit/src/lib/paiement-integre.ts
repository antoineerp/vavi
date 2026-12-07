/**
 * LA PAGE DE PAIEMENT INTÉGRÉE AU SITE (Antoine, 07/12) — la session Stripe que la plateforme a ouverte, sur le compte
 * Stripe du propriétaire, montée DANS la page du panier par Stripe.js, chargé depuis js.stripe.com comme Stripe l'exige
 * (jamais copié dans l'app). Les moyens de paiement viennent de Stripe : ceux que le marchand a activés dans son tableau
 * de bord (carte, Klarna en plusieurs fois, Apple Pay, Google Pay…), selon le montant, la devise et le pays.
 * Ce qu'elle remplace : la redirection vers la page hébergée par Stripe (gardée quand vavi n'a pas de clé publique, ou
 * quand Stripe.js ne se charge pas). Rien ne se décide ici : l'acheteur revient à l'adresse de retour, et seul le webhook
 * signé fait la commande payée.
 */

/** La version de Stripe.js, la même que l'API de la session (`VERSION_STRIPE_INTEGREE` côté plateforme). */
const STRIPE_JS = 'https://js.stripe.com/dahlia/stripe.js';

interface PageStripe { mount(el: HTMLElement): void; destroy(): void }
interface StripeJs {
  createEmbeddedCheckoutPage?(o: { fetchClientSecret(): Promise<string> }): Promise<PageStripe>;
  initEmbeddedCheckout?(o: { fetchClientSecret(): Promise<string> }): Promise<PageStripe>;
}
type FabriqueStripe = (cle: string, o: { stripeAccount: string }) => StripeJs;

let chargement: Promise<FabriqueStripe> | null = null;

function chargerStripe(): Promise<FabriqueStripe> {
  const deja = (window as { Stripe?: FabriqueStripe }).Stripe;
  if (deja) return Promise.resolve(deja);
  chargement ??= new Promise<FabriqueStripe>((ok, ko) => {
    const s = document.createElement('script');
    s.src = STRIPE_JS;
    s.async = true;
    s.onload = () => { const f = (window as { Stripe?: FabriqueStripe }).Stripe; if (f) ok(f); else ko(new Error('Stripe.js')); };
    s.onerror = () => { chargement = null; ko(new Error('Stripe.js')); };
    document.head.appendChild(s);
  });
  return chargement;
}

/** Monte la page de paiement dans `el` ; rend de quoi la retirer. Rejette si Stripe.js ne se charge pas (le panier passe alors par la page hébergée, s'il le peut). */
export async function monterLePaiement(el: HTMLElement, p: { readonly secret: string; readonly cle: string; readonly compte: string }): Promise<() => void> {
  const stripe = (await chargerStripe())(p.cle, { stripeAccount: p.compte });
  const creer = stripe.createEmbeddedCheckoutPage ?? stripe.initEmbeddedCheckout;
  if (!creer) throw new Error('Stripe.js');
  const page = await creer.call(stripe, { fetchClientSecret: async () => p.secret });
  page.mount(el);
  return () => page.destroy();
}
