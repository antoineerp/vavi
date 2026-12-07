/** Comment /admin et le détail d'un chiffre disent une date, un montant, un abonnement. */
import { OFFRES, lesProjetsDits, type EtatDeLAbonnement } from '@/lib/abonnements/les-offres';

export const date = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { dateStyle: 'medium', timeZone: 'Europe/Paris' }) : '—');
export const euros = (c: number | null) => (c === null ? '—' : `${(c / 100).toLocaleString('fr-FR', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })} €`);
export const lEtat = (e: EtatDeLAbonnement) => e.etat === 'aucun' ? 'essai'
  : e.etat === 'actif' ? `${OFFRES[e.offre].nom.fr}${e.offert ? ' (offert)' : ''} · ${lesProjetsDits(e.projets, 'fr')} projet(s)${e.resilieALaFin && !e.offert ? ' · résilié à la fin' : ''}`
    : e.etat === 'grace' ? `${OFFRES[e.offre].nom.fr} · impayé, pause le ${date(e.pauseLe)}` : `${OFFRES[e.offre].nom.fr} · en pause`;
