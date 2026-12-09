/** GET /projets/<id>/stripe — l'ancienne adresse de l'inscription Stripe (une page ouverte, une adresse expirée) : la même que `paiements/stripe`. */
import { GET as ouvrir } from '../paiements/stripe/route';

export const dynamic = 'force-dynamic';
export const GET = ouvrir;
