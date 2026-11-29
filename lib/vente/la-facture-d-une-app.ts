/**
 * LA FACTURE ÉLECTRONIQUE D'UNE APP — PUR (Antoine, 29/11 : « que vavi sache faire tout ce qui manque », étape 3). Une app
 * qui facture ses clients sans passer par la boutique (des prestations, un abonnement tenu dans ses tables) fait émettre sa
 * facture par un agent : il la décrit (numéro, date, acheteur, lignes), vavi rend le XML Factur-X au profil EN 16931, par
 * le MÊME calcul que la boutique (`leXmlFacturX` : une base par taux, la TVA arrondie sur cette base). Le vendeur est celui
 * qu'app.json déclare (`editeur`, et `vente` s'il y en a une) : jamais saisi par l'agent, jamais inventé ; ce qui manque est
 * nommé, et rien n'est rendu. L'agent l'envoie ensuite à la plateforme agréée du propriétaire par un connecteur.
 *
 * Ce qu'il remplace : rien ; seule une commande payée dans la boutique avait sa facture électronique.
 */
import type { Manifeste } from '@/lib/backend/app/manifeste';
import { laTva, leSiren, leXmlFacturX, type FactureElectronique, type VendeurElectronique } from './le-factur-x';
import type { CommandeFacturee } from './la-facture';

type Issue<T> = { readonly lu: true; readonly valeur: T } | { readonly lu: false; readonly pourquoi: string };

export const LIGNES_D_UNE_FACTURE = 500;
const DEVISE = /^[A-Z]{3}$/;
const PAYS = /^[A-Z]{2}$/;
const JOUR = /^\d{4}-\d{2}-\d{2}$/;

export interface AdresseDeLAcheteur { readonly ligne1: string | null; readonly ligne2: string | null; readonly cp: string | null; readonly ville: string | null; readonly pays: string | null }
export interface FactureDUneApp {
  readonly numero: string; readonly date: string; readonly devise: string | null;
  readonly acheteur: { readonly nom: string | null; readonly adresse: AdresseDeLAcheteur; readonly siren: string | null; readonly tva: string | null; readonly courriel: string | null };
  /** Le prix TTC d'une unité, en centimes : un prix HT donné est porté au TTC de son taux. */
  readonly lignes: readonly { readonly libelle: string; readonly quantite: number; readonly ttcCentimes: number; readonly taux: number }[];
  /** Ce que l'acheteur a déjà payé, en centimes ; le reste est dû. */
  readonly payeCentimes: number;
  readonly regime: 'assujettie' | 'franchise' | null;
  readonly paysDuVendeur: string | null;
}

const objet = (x: unknown): x is Record<string, unknown> => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
const texte = (v: unknown, max = 250): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const nombre = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Ce que l'agent décrit, relu : la forme seule (les manques du droit sont dits par `leXmlDUneFacture`). PUR. */
export function lireLaFactureDUneApp(brut: unknown): Issue<FactureDUneApp> {
  const o = objet(brut) ? brut : {};
  const refus = (pourquoi: string): Issue<never> => ({ lu: false, pourquoi });
  const numero = texte(o.numero, 60);
  if (!numero) return refus('`numero` is the number of the invoice, unique and in sequence (« 2026-014 »)');
  const date = texte(o.date, 10);
  if (!date || !JOUR.test(date) || Number.isNaN(Date.parse(date))) return refus('`date` is the issue date, « YYYY-MM-DD »');
  const devise = o.devise === undefined || o.devise === null ? null : texte(o.devise, 3)?.toUpperCase() ?? '';
  if (devise !== null && !DEVISE.test(devise)) return refus('`devise` is a currency code (« EUR »)');
  const a = objet(o.acheteur) ? o.acheteur : {};
  const ad = objet(a.adresse) ? a.adresse : {};
  const pays = texte(ad.pays, 2)?.toUpperCase() ?? null;
  if (pays !== null && !PAYS.test(pays)) return refus('`acheteur.adresse.pays` is a country code in two capitals (« FR »)');
  const brutes = Array.isArray(o.lignes) ? o.lignes : [];
  if (brutes.length === 0 || brutes.length > LIGNES_D_UNE_FACTURE) return refus(`\`lignes\` lists 1 to ${LIGNES_D_UNE_FACTURE} lines { libelle, quantite, prix_ttc or prix_ht (one unit, in the currency), taux (VAT %) }`);
  const lignes: FactureDUneApp['lignes'][number][] = [];
  for (const [i, l] of brutes.entries()) {
    const x = objet(l) ? l : {};
    const libelle = texte(x.libelle);
    const quantite = nombre(x.quantite) ?? 1;
    const taux = nombre(x.taux);
    const ttc = nombre(x.prix_ttc), ht = nombre(x.prix_ht);
    if (!libelle) return refus(`line ${i + 1}: \`libelle\` names what is billed`);
    if (quantite <= 0) return refus(`line ${i + 1}: \`quantite\` is above 0`);
    if (taux === null || taux < 0 || taux > 100) return refus(`line ${i + 1}: \`taux\` is the VAT rate in % (20, 10, 5.5, 0)`);
    if ((ttc === null) === (ht === null) || (ttc ?? ht)! < 0) return refus(`line ${i + 1}: give either \`prix_ttc\` or \`prix_ht\`, the price of one unit in the currency`);
    lignes.push({ libelle, quantite, taux, ttcCentimes: ttc !== null ? Math.round(ttc * 100) : Math.round(ht! * (100 + taux)) });
  }
  const paye = o.deja_paye === undefined || o.deja_paye === null ? 0 : nombre(o.deja_paye);
  if (paye === null || paye < 0) return refus('`deja_paye` is what the buyer already paid, in the currency (0 by default)');
  const regime = o.tva === 'assujettie' || o.tva === 'franchise' ? o.tva : o.tva === undefined || o.tva === null ? null : '';
  if (regime === '') return refus('`tva` is « assujettie » or « franchise » (the VAT regime of the seller)');
  const paysDuVendeur = o.pays_du_vendeur === undefined || o.pays_du_vendeur === null ? null : texte(o.pays_du_vendeur, 2)?.toUpperCase() ?? '';
  if (paysDuVendeur !== null && !PAYS.test(paysDuVendeur)) return refus('`pays_du_vendeur` is a country code in two capitals (« FR »)');
  return { lu: true, valeur: {
    numero, date, devise, lignes, payeCentimes: Math.round(paye * 100), regime, paysDuVendeur,
    acheteur: { nom: texte(a.nom), siren: texte(a.siren, 20), tva: texte(a.tva, 20), courriel: texte(a.courriel, 200),
      adresse: { ligne1: texte(ad.ligne1), ligne2: texte(ad.ligne2), cp: texte(ad.cp, 20), ville: texte(ad.ville, 120), pays } },
  } };
}

/** Le XML Factur-X d'une facture décrite par un agent, le vendeur lu d'app.json ; ou ce qui manque. PUR. */
export function leXmlDUneFacture(m: Pick<Manifeste, 'nom' | 'editeur' | 'vente'>, f: FactureDUneApp): FactureElectronique {
  const e = m.editeur;
  const tva = laTva(e?.tva);
  const pays = f.paysDuVendeur ?? m.vente?.pays ?? (tva && /^[A-Z]{2}/.test(tva) ? tva.slice(0, 2).replace('EL', 'GR') : null);
  const regime = f.regime ?? m.vente?.tva ?? (tva ? 'assujettie' : null);
  const manques: string[] = [];
  if (!e?.nom) manques.push('le nom légal du vendeur (app.json `editeur.nom`)');
  if (!pays) manques.push('le pays du vendeur (app.json `vente.pays`, son n° de TVA, ou `pays_du_vendeur`)');
  if (!regime) manques.push('le régime de TVA du vendeur (`tva` : « assujettie » ou « franchise »)');
  if (manques.length > 0 || !pays || !regime) return { forme: 'manque', manques };
  const vendeur: VendeurElectronique = { nom: e!.nom!, adresse: e?.adresse ?? null, pays, siren: leSiren(e?.immatriculation), tva, courriel: e?.courriel ?? null };
  const a = f.acheteur;
  const c: CommandeFacturee = {
    id: f.numero, vente_facture: { numero: f.numero, emise_le: `${f.date}T12:00:00Z` },
    vente_lignes: f.lignes.map((l) => ({ libelle: l.libelle, centimes: l.ttcCentimes, quantite: l.quantite, taux: l.taux })),
    vente_livraison_centimes: 0, vente_montant_centimes: f.payeCentimes, vente_devise: f.devise ?? m.vente?.devise ?? 'EUR',
    vente_nom: a.nom, vente_courriel: a.courriel,
    vente_adresse: { line1: a.adresse.ligne1, line2: a.adresse.ligne2, postal_code: a.adresse.cp, city: a.adresse.ville, country: a.adresse.pays, siren: a.siren, tva: a.tva },
  };
  return leXmlFacturX({ tva: { assujettie: regime === 'assujettie', taux: null }, devise: c.vente_devise! }, vendeur, c, 'Livraison', false);
}
