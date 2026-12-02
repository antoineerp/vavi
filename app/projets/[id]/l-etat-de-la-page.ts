/** PURE — ce qui change l'écran d'un projet, en une ligne : la version, l'aperçu, le site en ligne, le travail en cours. */
import type { Projet } from '@/lib/projets/les-projets';

export const lEtatDuProjetEnUneLigne = (p: Pick<Projet, 'version' | 'apercuEmpreinte' | 'enLigneEmpreinte' | 'chantier'>): string =>
  [p.version, p.apercuEmpreinte ?? '', p.enLigneEmpreinte ?? '', p.chantier?.id ?? ''].join(':');
