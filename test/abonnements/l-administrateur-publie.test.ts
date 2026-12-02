/**
 * UN ADMINISTRATEUR DE VAVI PUBLIE SANS OFFRE (Antoine, 02/12 : « j'arrive sur la page de paiement alors que je ne dois
 * rien payer puisque je suis le créateur de vavi »). Rouge avant : `lOffert` ne lisait que la table des offerts, vide.
 */
import { describe, expect, it } from 'vitest';
import { abonnementsSurSupabase } from '@/lib/abonnements/sur-supabase';
import { lEtatDuCompte, leDroitDePublier } from '@/lib/abonnements/l-abonnement';

const ADMIN = '11111111-2222-4333-8444-555555555555';
const AUTRE = '99999999-2222-4333-8444-555555555555';

// Une base sans aucun abonnement ni offert, rien en ligne ; l'annuaire connaît l'adresse de l'administrateur.
function base(adresseConfirmee = true) {
  const vide = { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) };
  return {
    from: () => vide,
    rpc: async () => ({ data: 0, error: null }),
    auth: { admin: { getUserById: async (id: string) => ({ data: { user: { id, email: id === ADMIN ? 'Antoine@Exemple.fr' : 'autre@exemple.fr', email_confirmed_at: adresseConfirmee ? '2026-11-24' : null } }, error: null }) } },
  } as never;
}

const etat = async (compte: string, liste: string, b = base()) => {
  const e = await lEtatDuCompte({ ...abonnementsSurSupabase(b, liste), maintenant: Date.parse('2026-12-02') }, compte);
  return e.lu ? e.valeur : null;
};

describe('un administrateur publie sans offre', () => {
  it('nommé par son identifiant : l’offert sans limite, sans rien lire de plus', async () => {
    expect(await etat(ADMIN, ADMIN)).toMatchObject({ etat: 'actif', offre: 'agence', offert: true });
  });
  it('nommé par son adresse confirmée, quelle que soit la casse', async () => {
    expect(await etat(ADMIN, ' antoine@exemple.fr , x@y.fr')).toMatchObject({ etat: 'actif', offre: 'agence' });
  });
  it('une adresse non confirmée ne fait pas un administrateur', async () => {
    expect(await etat(ADMIN, 'antoine@exemple.fr', base(false))).toMatchObject({ etat: 'aucun' });
  });
  it('un autre compte reste à son offre (ici aucune), liste vide : personne', async () => {
    expect(await etat(AUTRE, `${ADMIN},antoine@exemple.fr`)).toMatchObject({ etat: 'aucun' });
    expect(await etat(ADMIN, '')).toMatchObject({ etat: 'aucun' });
  });
  it('le geste « Publier » est permis à l’administrateur, quelle que soit la nature', async () => {
    const d = { ...abonnementsSurSupabase(base(), ADMIN), autresEnLigne: async () => ({ lu: true as const, valeur: 40 }), maintenant: Date.now() };
    const r = await leDroitDePublier(d, ADMIN, 'p', { nature: 'app' } as never);
    expect(r).toEqual({ lu: true, valeur: { permis: true } });
  });
});
