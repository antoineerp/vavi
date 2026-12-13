/**
 * Le tableau de bord qui ouvre /admin (Antoine, 27/11) : inscrits, usage de vavi dans Claude, projets, builds, sites en
 * ligne, visites, revenu ; une courbe par chiffre sur la période, deux grandes courbes, les outils les plus appelés et le
 * passage des comptes à l'usage. Les comptes administrateurs n'y comptent pas (`lActivite`).
 */
import Link from 'next/link';
import { Aire, Courbe } from '@/app/_partage/les-graphiques';
import type { LActivite, Mesure } from '@/lib/administration/l-activite';
import type { Indicateur } from '@/lib/administration/le-detail';
import type { LesTentatives } from '@/lib/administration/les-tentatives-du-connecteur';

const nombre = (n: number) => n.toLocaleString('fr-FR');
const part = (n: number, sur: number) => (sur ? `${Math.round((n / sur) * 100)} %` : '—');

function Tuile({ titre, chiffre, detail, serie, jours, vers }: { readonly titre: string; readonly chiffre: string; readonly detail: string; readonly serie?: readonly number[]; readonly jours: readonly string[];
  /** Le détail de ce chiffre (`/admin/<vers>`, `le-detail.ts`). */
  readonly vers: Indicateur }) {
  return (
    <Link href={`/admin/${vers}`} className="chiffre-du-compte chiffre-qui-s-ouvre" title={`Voir le détail : ${titre}`}>
      <span className="attenue">{titre}</span>
      <strong>{chiffre}</strong>
      <span className="attenue">{detail}</span>
      {serie && <Courbe serie={serie.map((visites, i) => ({ jour: jours[i]!, visites }))} largeur={180} hauteur={34} />}
    </Link>
  );
}

const enCourbe = (m: Mesure, jours: readonly string[]) => m.serie.map((visites, i) => ({ jour: jours[i]!, visites }));

export function TableauDeBord({ a, jours, revenu, abonnes, essais, masques, migration, tentatives, premierPas }: {
  readonly a: LActivite; readonly jours: number; readonly revenu: string; readonly abonnes: number; readonly essais: number;
  /** Les projets des comptes administrateurs, hors du tableau de bord. */
  readonly masques: number;
  /** La raison pour laquelle l'usage du connecteur ne se lit pas (migration à coller) ; `null` : il se lit. */
  readonly migration: string | null;
  /** Les tentatives de brancher vavi dans Claude ; `null` : elles ne se lisent pas (migration du 29/11 pas encore appliquée). */
  readonly tentatives: LesTentatives | null;
  /** Les comptes de la période connectés à la console sans jamais brancher Claude, et ceux qui ont reçu le rappel (08/12) ;
   * `null` : illisible. */
  readonly premierPas: { readonly sansBranchement: number; readonly jamaisEntres: number; readonly rappeles: number } | null;
}) {
  const j = a.jours;
  const tauxDeRefus = a.appels && a.appels.periode ? ` · ${part(a.appels.refus, a.appels.periode)} refusés` : '';
  return (
    <section aria-labelledby="tableau-de-bord">
      <h2 id="tableau-de-bord">Tableau de bord <span className="attenue">· {jours} derniers jours</span></h2>
      {migration && <p className="carte" role="alert">L’usage de vavi dans Claude ne se lit pas encore ({migration}) : colle la migration 20261127130000_l_activite.sql dans Supabase.</p>}
      <div className="chiffres-du-compte">
        <Tuile vers="inscrits" titre="Inscrits" chiffre={nombre(a.inscrits.total)} detail={`+${a.inscrits.periode} en ${jours} j · +${a.inscrits.semaine} cette semaine`} serie={a.inscrits.serie} jours={j} />
        <Tuile vers="actifs" titre="Utilisent vavi dans Claude" chiffre={a.actifs ? nombre(a.actifs.semaine) : '—'} detail={a.actifs ? `comptes cette semaine · ${a.actifs.periode} en ${jours} j` : 'mesure à poser'} serie={a.actifs?.serie} jours={j} />
        <Tuile vers="appels" titre="Appels à vavi depuis Claude" chiffre={a.appels ? nombre(a.appels.periode) : '—'} detail={a.appels ? `${nombre(a.appels.semaine)} cette semaine${tauxDeRefus}` : 'mesure à poser'} serie={a.appels?.serie} jours={j} />
        <Tuile vers="projets" titre="Projets créés" chiffre={nombre(a.projets.periode)} detail={`${a.projets.semaine} cette semaine · ${a.projets.total} en tout`} serie={a.projets.serie} jours={j} />
        <Tuile vers="builds" titre="Builds réussis" chiffre={a.builds ? nombre(a.builds.verts.periode) : '—'} detail={a.builds ? `${a.builds.rouges} en échec · ${part(a.builds.verts.periode, a.builds.verts.periode + a.builds.rouges)} de réussite` : 'mesure à poser'} serie={a.builds?.verts.serie} jours={j} />
        <Tuile vers="sites" titre="Sites en ligne" chiffre={nombre(a.misesEnLigne.enLigne)} detail={`+${a.misesEnLigne.periode} publiés en ${jours} j`} serie={a.misesEnLigne.serie} jours={j} />
        <Tuile vers="accueil" titre="Visites de www.vavi.dev" chiffre={a.accueil ? nombre(a.accueil.periode) : '—'} detail={a.accueil ? `${nombre(a.accueil.semaine)} cette semaine, sans cookie` : 'à poser : migration 20261127180000'} serie={a.accueil?.serie} jours={j} />
        <Tuile vers="visites" titre="Visites des sites" chiffre={a.visites ? nombre(a.visites.periode) : '—'} detail={a.visites ? `${nombre(a.visites.semaine)} cette semaine, sans cookie` : 'mesure à poser'} serie={a.visites?.serie} jours={j} />
        <Tuile vers="revenu" titre="Revenu mensuel TTC" chiffre={revenu} detail={`${abonnes} abonné(s) payant(s) · ${essais} à l’essai`} jours={j} />
      </div>

      <div className="grille-deux">
        <div className="carte"><h3>Appels à vavi depuis Claude, par jour</h3>{a.appels ? <Aire serie={enCourbe(a.appels, j)} langue="fr" /> : <p className="attenue">À poser : la migration de l’activité.</p>}</div>
        <div className="carte"><h3>Inscriptions, par jour</h3><Aire serie={enCourbe(a.inscrits, j)} langue="fr" /></div>
      </div>

      <div className="grille-deux">
        <div className="carte"><h3>De la visite au site en ligne</h3>
          <ul className="liste">
            {a.accueil && <li><span>Visites de l’accueil ({jours} j, pages vues, sans dédoublonnage)</span><strong>{nombre(a.accueil.periode)}</strong></li>}
            {a.accueil?.appareils && <li><span>… depuis un téléphone</span><strong>{a.accueil.appareils.telephone} <span className="attenue">({part(a.accueil.appareils.telephone, a.accueil.appareils.telephone + a.accueil.appareils.ordinateur)}{a.accueil.appareils.integre ? `, dont ${a.accueil.appareils.integre} dans le navigateur d’une app comme Facebook` : ''})</span></strong></li>}
            <li><span>Clics sur « Ajouter vavi à Claude » ({jours} j)</span><strong>{a.accueil?.clics ? nombre(a.accueil.clics.periode) : '—'}{a.accueil?.clics && <span className="attenue"> ({part(a.accueil.clics.periode, a.accueil.periode)} des visites)</span>}</strong></li>
            <li><span>Branchements lancés depuis Claude ({jours} j, page « Autoriser Claude » ouverte)</span><strong>{tentatives ? nombre(tentatives.ouvertes) : '—'}</strong></li>
            {tentatives && <li><span>… menés jusqu’à l’accord</span><strong>{tentatives.autorisees} <span className="attenue">({part(tentatives.autorisees, tentatives.ouvertes)}{tentatives.parUnNouveauCompte ? `, dont ${tentatives.parUnNouveauCompte} par un compte créé pour l’occasion` : ''})</span></strong></li>}
            {tentatives && <li><span>… abandonnés avant l’accord (sans compte, ou sans cliquer « Autoriser »)</span><strong>{tentatives.decrochees}</strong></li>}
            <li><span>Inscrits ({jours} j)</span><strong>{a.inscrits.periode}{a.accueil && <span className="attenue"> ({part(a.inscrits.periode, a.accueil.periode)} des visites)</span>}</strong></li>
            <li><span>… code demandé, jamais tapé : jamais entrés ({jours} j)</span><strong>{premierPas ? premierPas.jamaisEntres : '—'}</strong></li>
            <li><span>… connectés à la console sans jamais brancher Claude ({jours} j)</span><strong>{premierPas ? premierPas.sansBranchement : '—'}{premierPas && premierPas.rappeles > 0 && <span className="attenue"> (rappel envoyé à {premierPas.rappeles})</span>}</strong></li>
            <li><span>Comptes qui ont appelé vavi depuis Claude ({jours} j)</span><strong>{a.actifs ? a.actifs.periode : '—'}</strong></li>
            <li><span>Comptes</span><strong>{a.conversion.comptes}</strong></li>
            <li><span>Avec au moins un projet</span><strong>{a.conversion.avecUnProjet} <span className="attenue">({part(a.conversion.avecUnProjet, a.conversion.comptes)})</span></strong></li>
            <li><span>Avec un site en ligne</span><strong>{a.conversion.avecUnSiteEnLigne} <span className="attenue">({part(a.conversion.avecUnSiteEnLigne, a.conversion.comptes)})</span></strong></li>
            <li><span>Abonnés payants</span><strong>{abonnes} <span className="attenue">({part(abonnes, a.conversion.comptes)})</span></strong></li>
          </ul>
        </div>
        <div className="carte"><h3>Ce que Claude demande à vavi ({jours} j)</h3>
          {!a.appels ? <p className="attenue">À poser : la migration de l’activité.</p> : a.appels.parOutil.length === 0 ? <p className="attenue">Aucun appel pour l’instant.</p> : (
            <ul className="liste">{a.appels.parOutil.slice(0, 10).map((o) => <li key={o.outil}><span><code>{o.outil}</code></span><strong>{nombre(o.appels)}{o.refus ? <span className="attenue"> · {o.refus} refus</span> : null}</strong></li>)}</ul>
          )}
        </div>
      </div>
      {a.accueil && a.accueil.provenances.length > 0 && (
        <div className="carte"><h3>D’où viennent les visiteurs de l’accueil ({jours} j)</h3>
          <ul className="liste">{a.accueil.provenances.map((p) => <li key={p.referent}><span>{p.referent === 'direct' ? 'Accès direct ou lien sans provenance' : p.referent}</span><strong>{nombre(p.visites)}</strong></li>)}</ul>
        </div>
      )}
      <p className="attenue">Sans les comptes administrateurs{masques ? ` (leurs ${masques} projet(s) ne sont comptés nulle part ici)` : ''}. L’usage du connecteur se compte depuis la pose de sa mesure, le 27/11 ; les visites de l’accueil, depuis le 27/11 au soir ; les branchements lancés depuis Claude, depuis le 29/11 ; les clics et les appareils, depuis le 29/11 au soir. Le compte vavi se crée pendant le branchement : sans branchement, pas de compte.</p>
    </section>
  );
}
