/**
 * LE DÉTAIL D'UN CHIFFRE DU TABLEAU DE BORD — chaque tuile de /admin s'ouvre sur ce qu'elle compte (Antoine, 07/12 :
 * « pouvoir cliquer sur un KPI et voir son détail ») : les inscrits avec leur adresse, leur date et leurs projets, les
 * projets avec leur propriétaire et leur état, les builds par projet, les visites par site et par page… Ce qu'il
 * remplace : un chiffre et une courbe, sans moyen de savoir QUI ou QUOI ils comptaient.
 *
 * Même règle que la tuile (`lActivite`) : les comptes administrateurs et leurs projets ne figurent nulle part ; ce qui en
 * est retiré est dit, pour que le détail retombe sur le chiffre de la tuile. Une mesure illisible : `null`, dite. PUR.
 */
import type { LAccueilBrut, LActiviteBrute } from './l-activite';
import type { LeTableau, LigneDeCompte } from './le-tableau';

export const LES_INDICATEURS = {
  inscrits: 'Inscrits', actifs: 'Utilisent vavi dans Claude', appels: 'Appels à vavi depuis Claude', projets: 'Projets créés',
  builds: 'Builds', sites: 'Sites en ligne', accueil: 'Visites de www.vavi.dev', visites: 'Visites des sites', revenu: 'Revenu mensuel TTC',
} as const;
export type Indicateur = keyof typeof LES_INDICATEURS;
export const estUnIndicateur = (x: string): x is Indicateur => Object.hasOwn(LES_INDICATEURS, x);

/** Un build lu de `vavi_builds` ; une visite d'un site lue de `vavi_visites` (sans cookie : la page et la provenance). */
export interface UnBuild { readonly projet: string; readonly vert: boolean; readonly cree_le: string }
export interface UneVisite { readonly projet: string; readonly jour: string; readonly chemin: string; readonly referent: string | null }

export interface Tableau { readonly titre: string; readonly colonnes: readonly string[]; readonly lignes: readonly (readonly string[])[]; readonly vide: string }
export interface Detail {
  readonly titre: string;
  /** La courbe de la tuile, jour par jour ; `null` : sans courbe. */
  readonly serie: readonly { readonly jour: string; readonly visites: number }[] | null;
  readonly tableaux: readonly Tableau[];
  /** Ce que le détail ne peut pas dire, ou ce qui en est retiré. */
  readonly notes: readonly string[];
}

export interface DonneesDuDetail {
  /** Le tableau, déjà sans les administrateurs (`sansLesAdministrateurs`, comptes filtrés). */
  readonly t: LeTableau;
  readonly jours: readonly string[];
  readonly activite: LActiviteBrute | null;
  readonly accueil: LAccueilBrut | null;
  readonly builds: readonly UnBuild[] | null;
  readonly visites: readonly UneVisite[] | null;
  readonly admins: ReadonlySet<string>;
  /** Comment dire un abonnement et une date (la page les écrit déjà). */
  readonly dire: { readonly etat: (c: LigneDeCompte) => string; readonly date: (iso: string | null) => string; readonly euros: (c: number | null) => string };
}

const n = (x: number) => x.toLocaleString('fr-FR');
const leJour = (iso: string) => iso.slice(0, 10);
const parJour = (jours: readonly string[], points: readonly { jour: string; n: number }[]) => {
  const m = new Map<string, number>();
  for (const p of points) m.set(leJour(p.jour), (m.get(leJour(p.jour)) ?? 0) + p.n);
  return jours.map((jour) => ({ jour, visites: m.get(jour) ?? 0 }));
};
const compter = <T>(xs: readonly T[], cle: (x: T) => string) => {
  const m = new Map<string, number>();
  for (const x of xs) m.set(cle(x), (m.get(cle(x)) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]);
};
const jourDit = (j: string) => new Date(`${j}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/Paris' });

/** PURE — le détail d'un chiffre du tableau de bord. */
export function leDetail(k: Indicateur, d: DonneesDuDetail): Detail {
  const { t, jours, dire } = d;
  const debut = jours[0] ?? '';
  const dansLaPeriode = (iso: string | null | undefined) => !!iso && leJour(iso) >= debut;
  const courriel = new Map(t.comptes.map((c) => [c.id, c.courriel ?? c.id.slice(0, 8)]));
  const projet = new Map(t.projets.map((p) => [p.id, p]));
  const projetsDe = (compte: string) => t.projets.filter((p) => p.proprietaire === compte);
  const nomsDes = (compte: string) => projetsDe(compte).map((p) => `${p.nom}${p.en_ligne ? ' (en ligne)' : ''}`).join(', ') || '—';
  const appels = d.activite ? d.activite.appels.filter((a) => !d.admins.has(a.compte) && leJour(a.jour) >= debut) : null;
  const sansActivite = 'La mesure de l’activité ne se lit pas (migration 20261127130000_l_activite.sql).';

  switch (k) {
    case 'inscrits': return {
      titre: LES_INDICATEURS[k],
      serie: parJour(jours, t.comptes.map((c) => ({ jour: c.creeLe, n: 1 }))),
      tableaux: [{ titre: `Les comptes (${t.comptes.length}), du plus récent au plus ancien`, vide: 'Aucun compte.',
        colonnes: ['Compte', 'Inscrit le', 'Dernière connexion', 'Projets', 'Abonnement'],
        lignes: t.comptes.map((c) => [`${c.courriel ?? c.id}${dansLaPeriode(c.creeLe) ? ' · nouveau' : ''}`, dire.date(c.creeLe), dire.date(c.derniereConnexion), nomsDes(c.id), dire.etat(c)]) }],
      notes: ['« nouveau » : inscrit pendant les 30 derniers jours.'],
    };
    case 'actifs':
    case 'appels': {
      if (!appels) return { titre: LES_INDICATEURS[k], serie: null, tableaux: [], notes: [sansActivite] };
      const parCompte = new Map<string, { appels: number; refus: number; jours: Set<string>; outils: Map<string, number> }>();
      for (const a of appels) {
        const c = parCompte.get(a.compte) ?? { appels: 0, refus: 0, jours: new Set(), outils: new Map() };
        c.appels += Number(a.appels); c.refus += Number(a.refus); c.jours.add(leJour(a.jour));
        c.outils.set(a.outil, (c.outils.get(a.outil) ?? 0) + Number(a.appels));
        parCompte.set(a.compte, c);
      }
      const comptes: Tableau = { titre: `Les comptes qui ont appelé vavi depuis Claude (${parCompte.size})`, vide: 'Aucun compte n’a appelé vavi pendant la période.',
        colonnes: ['Compte', 'Appels', 'Refusés', 'Jours d’usage', 'Dernier jour', 'Outils les plus appelés', 'Projets'],
        lignes: [...parCompte].sort((a, b) => b[1].appels - a[1].appels).map(([id, c]) => [courriel.get(id) ?? `Compte effacé (${id.slice(0, 8)})`, n(c.appels), n(c.refus), String(c.jours.size),
          jourDit([...c.jours].sort().at(-1)!), [...c.outils].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([o, x]) => `${o} (${x})`).join(', '), nomsDes(id)]) };
      if (k === 'actifs') {
        const parJourDistincts = new Map<string, Set<string>>();
        for (const a of appels) parJourDistincts.set(leJour(a.jour), (parJourDistincts.get(leJour(a.jour)) ?? new Set()).add(a.compte));
        return { titre: LES_INDICATEURS[k], serie: jours.map((jour) => ({ jour, visites: parJourDistincts.get(jour)?.size ?? 0 })), tableaux: [comptes], notes: ['La courbe compte les comptes distincts de chaque jour.'] };
      }
      const parOutil = new Map<string, number>(), refus = new Map<string, number>();
      for (const a of appels) { parOutil.set(a.outil, (parOutil.get(a.outil) ?? 0) + Number(a.appels)); refus.set(a.outil, (refus.get(a.outil) ?? 0) + Number(a.refus)); }
      const outils = [...parOutil].sort((a, b) => b[1] - a[1]);
      const jour = new Map<string, { appels: number; refus: number; comptes: Set<string> }>();
      for (const a of appels) { const j = jour.get(leJour(a.jour)) ?? { appels: 0, refus: 0, comptes: new Set() }; j.appels += Number(a.appels); j.refus += Number(a.refus); j.comptes.add(a.compte); jour.set(leJour(a.jour), j); }
      return { titre: LES_INDICATEURS[k], serie: parJour(jours, appels.map((a) => ({ jour: a.jour, n: Number(a.appels) }))), notes: ['Un refus : l’outil a refusé et dit à Claude quoi corriger.'],
        tableaux: [
          { titre: 'Par outil', vide: 'Aucun appel.', colonnes: ['Outil', 'Appels', 'Refusés'], lignes: outils.map(([o, x]) => [o, n(x), n(refus.get(o) ?? 0)]) },
          comptes,
          { titre: 'Jour par jour', vide: 'Aucun appel.', colonnes: ['Jour', 'Appels', 'Refusés', 'Comptes'],
            lignes: [...jour].sort((a, b) => b[0].localeCompare(a[0])).map(([j, x]) => [jourDit(j), n(x.appels), n(x.refus), String(x.comptes.size)]) },
        ] };
    }
    case 'projets': {
      const verts = new Map<string, { verts: number; rouges: number }>();
      for (const b of d.builds ?? []) { const v = verts.get(b.projet) ?? { verts: 0, rouges: 0 }; if (b.vert) v.verts += 1; else v.rouges += 1; verts.set(b.projet, v); }
      const tries = [...t.projets].sort((a, b) => b.cree_le.localeCompare(a.cree_le));
      return { titre: LES_INDICATEURS[k], serie: parJour(jours, t.projets.map((p) => ({ jour: p.cree_le, n: 1 }))), notes: ['« nouveau » : créé pendant les 30 derniers jours.'],
        tableaux: [{ titre: `Les projets (${t.projets.length}), du plus récent au plus ancien`, vide: 'Aucun projet.',
          colonnes: ['Projet', 'Propriétaire', 'Nature', 'Créé le', 'État', 'Builds (30 j) réussis · en échec', 'Modifié le'],
          lignes: tries.map((p) => { const v = verts.get(p.id); return [`${p.nom}${dansLaPeriode(p.cree_le) ? ' · nouveau' : ''}`, p.courriel ?? '—', p.nature ?? 'pas encore déclarée', dire.date(p.cree_le),
            p.en_ligne ? `en ligne depuis le ${dire.date(p.en_ligne_le)}` : 'en aperçu', d.builds ? `${v?.verts ?? 0} · ${v?.rouges ?? 0}` : '—', dire.date(p.modifie_le)]; }) }] };
    }
    case 'builds': {
      if (!d.builds) return { titre: 'Builds', serie: null, tableaux: [], notes: ['Les builds ne se lisent pas de la base.'] };
      const siens = d.builds.filter((b) => projet.has(b.projet));
      const parProjet = new Map<string, UnBuild[]>();
      for (const b of siens) parProjet.set(b.projet, [...(parProjet.get(b.projet) ?? []), b]);
      const enEchec = t.buildsEnEchec;
      const retires = d.builds.length - siens.length;
      return { titre: 'Builds', serie: parJour(jours, siens.filter((b) => b.vert).map((b) => ({ jour: b.cree_le, n: 1 }))),
        notes: ['La courbe compte les builds réussis. Un build en échec n’est pas une panne : Claude lit l’erreur, corrige, puis rebâtit.',
          ...(retires ? [`${retires} build(s) de projets d’administrateurs ou effacés ne sont pas comptés ici.`] : [])],
        tableaux: [
          { titre: `Par projet (${parProjet.size})`, vide: 'Aucun build pendant la période.', colonnes: ['Projet', 'Propriétaire', 'Réussis', 'En échec', 'Réussite', 'Dernier build'],
            lignes: [...parProjet].sort((a, b) => b[1].length - a[1].length).map(([id, bs]) => { const p = projet.get(id)!; const v = bs.filter((b) => b.vert).length; const der = bs.reduce((a, b) => (a.cree_le > b.cree_le ? a : b));
              return [p.nom, p.courriel ?? '—', String(v), String(bs.length - v), `${Math.round((v / bs.length) * 100)} %`, `${dire.date(der.cree_le)} · ${der.vert ? 'réussi' : 'en échec'}`]; }) },
          { titre: `Les échecs, avec leur première erreur (${enEchec.length})`, vide: 'Aucun échec.', colonnes: ['Projet', 'Le', 'Erreurs', 'Première erreur'],
            lignes: enEchec.map((b) => [projet.get(b.projet)?.nom ?? `Projet effacé (${b.projet.slice(0, 8)})`, new Date(b.le).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Paris' }), String(b.ecarts), b.erreur ?? '—']) },
        ] };
    }
    case 'sites': {
      const enLigne = t.projets.filter((p) => p.en_ligne).sort((a, b) => (b.en_ligne_le ?? '').localeCompare(a.en_ligne_le ?? ''));
      return { titre: LES_INDICATEURS[k], serie: parJour(jours, enLigne.filter((p) => p.en_ligne_le).map((p) => ({ jour: p.en_ligne_le!, n: 1 }))), notes: [],
        tableaux: [{ titre: `Les sites en ligne (${enLigne.length})`, vide: 'Aucun site en ligne.', colonnes: ['Site', 'Propriétaire', 'Nature', 'En ligne depuis', 'Visites (30 j)', 'Ventes payées'],
          lignes: enLigne.map((p) => [p.nom, p.courriel ?? '—', p.nature ?? '—', dire.date(p.en_ligne_le), n(Number(p.visites)), p.ventes ? `${p.ventes.nombre} · ${p.ventes.montants}` : '—']) }] };
    }
    case 'accueil': {
      const a = d.accueil;
      if (!a) return { titre: LES_INDICATEURS[k], serie: null, tableaux: [], notes: ['Les visites de l’accueil ne se lisent pas (migration 20261127180000).'] };
      const clics = new Map((a.clics ?? []).map((c) => [leJour(c.jour), Number(c.visites)]));
      const vues = new Map(a.visites.map((v) => [leJour(v.jour), Number(v.visites)]));
      return { titre: LES_INDICATEURS[k], serie: parJour(jours, a.visites.map((v) => ({ jour: v.jour, n: Number(v.visites) }))),
        notes: ['Pages vues, sans cookie ni dédoublonnage : un visiteur qui ouvre trois pages compte trois fois. Les comptes administrateurs ne sont pas reconnaissables ici (aucun identifiant n’est noté).'],
        tableaux: [
          { titre: 'D’où viennent les visiteurs (8 premières provenances)', vide: 'Aucune visite.', colonnes: ['Provenance', 'Visites'],
            lignes: a.provenances.map((p) => [p.referent === 'direct' ? 'Accès direct ou lien sans provenance' : p.referent, n(Number(p.visites))]) },
          ...(a.appareils ? [{ titre: 'Appareils', vide: '', colonnes: ['Appareil', 'Visites'], lignes: [['Téléphone', n(Number(a.appareils.telephone))], ['Ordinateur', n(Number(a.appareils.ordinateur))], ['… dont navigateur d’une app (Facebook, Instagram…)', n(Number(a.appareils.integre))]] }] : []),
          { titre: 'Jour par jour', vide: 'Aucune visite.', colonnes: ['Jour', 'Visites', 'Clics « Ajouter vavi à Claude »'],
            lignes: [...jours].reverse().filter((j) => vues.get(j) || clics.get(j)).map((j) => [jourDit(j), n(vues.get(j) ?? 0), a.clics ? n(clics.get(j) ?? 0) : '—']) },
        ] };
    }
    case 'visites': {
      if (!d.visites) return { titre: LES_INDICATEURS[k], serie: null, tableaux: [], notes: ['Les visites des sites ne se lisent pas de la base.'] };
      const siennes = d.visites.filter((v) => projet.has(v.projet));
      const retirees = d.visites.length - siennes.length;
      const parSite = compter(siennes, (v) => v.projet);
      return { titre: LES_INDICATEURS[k], serie: parJour(jours, siennes.map((v) => ({ jour: v.jour, n: 1 }))),
        notes: ['Pages vues sur les sites en ligne des clients, sans cookie.', ...(retirees ? [`${n(retirees)} visite(s) de sites d’administrateurs (ou de projets effacés) ne sont pas comptées ici : la tuile les compte encore.`] : [])],
        tableaux: [
          { titre: `Par site (${parSite.length})`, vide: 'Aucune visite.', colonnes: ['Site', 'Propriétaire', 'Visites', 'Cette semaine'],
            lignes: parSite.map(([id, x]) => [projet.get(id)!.nom, projet.get(id)!.courriel ?? '—', n(x), n(siennes.filter((v) => v.projet === id && jours.slice(-7).includes(leJour(v.jour))).length)]) },
          { titre: 'Pages les plus vues', vide: 'Aucune visite.', colonnes: ['Site', 'Page', 'Visites'],
            lignes: compter(siennes, (v) => `${v.projet}\u0000${v.chemin}`).slice(0, 15).map(([c, x]) => { const [id, chemin] = c.split('\u0000'); return [projet.get(id!)!.nom, chemin!, n(x)]; }) },
          { titre: 'Provenances', vide: 'Aucune visite.', colonnes: ['Provenance', 'Visites'],
            lignes: compter(siennes, (v) => v.referent || 'direct').slice(0, 10).map(([r, x]) => [r === 'direct' ? 'Accès direct ou lien sans provenance' : r, n(x)]) },
        ] };
    }
    case 'revenu': {
      const payants = t.comptes.filter((c) => c.etat.etat === 'grace' || (c.etat.etat === 'actif' && !c.etat.offert));
      const autres = t.comptes.filter((c) => !payants.includes(c));
      const ligne = (c: LigneDeCompte) => [c.courriel ?? c.id, dire.etat(c), dire.euros(c.montant), `${c.projets} (${c.enLigne} en ligne)`, dire.date(c.creeLe)];
      const colonnes = ['Compte', 'Abonnement', 'Facturé / mois', 'Projets', 'Inscrit le'];
      return { titre: LES_INDICATEURS[k], serie: null, notes: ['Ce que Stripe facture chaque mois, avant réductions. Un abonnement offert ne rapporte rien.'],
        tableaux: [
          { titre: `Abonnés payants (${payants.length})`, vide: 'Aucun abonné payant pour l’instant.', colonnes, lignes: payants.map(ligne) },
          { titre: `Les autres comptes (${autres.length}) : à l’essai, offerts ou en pause`, vide: 'Aucun.', colonnes, lignes: autres.map(ligne) },
        ] };
    }
  }
}
