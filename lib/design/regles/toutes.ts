// Repris de constructor-v13@5bb786e : generateur-v2/regles/toutes.ts
/**
 * Toutes les règles que le modèle reçoit. Une règle par point ; aucun exemple de métier ; le code entre accents graves.
 * Ajouter une règle exige qu'aucune autre ne dise déjà la même chose : la garde le vérifie.
 */
import { regle, type Regle } from './regle';

export const REGLES: readonly Regle[] = [
  // ── Méthode
  regle({ id: 'lire-le-fige', sujet: 'methode',
    texte: 'Lisez d’abord les fichiers figés donnés en tête de la demande : ils sont la vérité de l’app. Vous ne pouvez pas les modifier ; tout le reste de l’arbre est à vous.',
    tenuePar: { fige: 'app.json' } }),
  regle({ id: 'iterer', sujet: 'methode',
    texte: 'Écrivez par lots cohérents, puis appelez `verifier`. Il rend le fait exact (sortie du compilateur, erreur d’une page, refus de la base) : corrigez ce qu’il nomme, puis vérifiez de nouveau.',
    tenuePar: { controle: 'build' } }),
  regle({ id: 'finir', sujet: 'methode',
    texte: 'L’app est livrée dès que `verifier` ne rend plus rien. Ne réécrivez pas ce qui passe.' }),

  // ── Pages
  regle({ id: 'une-page-un-fichier', sujet: 'pages',
    texte: 'Une page est un fichier de `src/pages/` qui exporte son composant par défaut. Son adresse vient de son chemin : `index.tsx` pour l’accueil, `<nom>.tsx` pour `/<nom>`, `<nom>/$id.tsx` pour la fiche d’une ligne.',
    tenuePar: { fige: 'src/lib/faits.ts' } }),
  regle({ id: 'declarer-la-page', sujet: 'pages',
    texte: 'Une page déclare en littéral `acces` (`PUBLIC`, `COMPTE` ou `reserveA(\'<role>\')` de `@/lib/acces`), `titre` pour paraître au menu, `icone` (un nom de lucide-react) et `ordre`. Toute autre forme arrête le build.',
    tenuePar: { controle: 'build' } }),
  regle({ id: 'pages-qui-s-affichent', sujet: 'pages',
    texte: 'Chaque page s’affiche sans erreur, au bureau comme au téléphone, sans rien qui déborde ; chaque lien (`<Link>` de `react-router`) mène à une page servie.',
    tenuePar: { controle: 'pages' } }),

  // ── Chrome
  regle({ id: 'ecrire-le-chrome', sujet: 'chrome',
    texte: 'Écrivez `src/Chrome.tsx` : un composant par défaut qui reçoit `ChromeProps` de `@/briques/chrome` et rend l’en-tête (chaque entrée de `menu`, `<CommandeDuCompte />` une fois, un menu repliable au téléphone), puis `children`, puis le pied. `<CommandeDuCompte>` et `<LienDuPanier>` prennent l’allure du site : `icone` (l’icône de lucide-react ou le dessin que la direction choisit) et `forme` (les classes du bouton, à la place des leurs).',
    tenuePar: { controle: 'roles' } }),

  regle({ id: 'l-en-tete-de-la-vitrine', porte: 'facade', sujet: 'chrome',
    texte: 'Sur la vitrine (`surface` vaut `public`), l’en-tête porte la marque, chaque entrée par `<LienDuMenu entree={…} />`, puis le compte et le panier, en icônes nommées. Sa forme vient de `intention.chrome` de la direction, jamais d’une habitude : marque centrée et menu dessous, en-tête transparent posé sur la photo d’ouverture, barre d’informations pratiques au-dessus, menu replié même sur grand écran, menu en marge verticale ; la barre collée en haut, marque à gauche et bouton à droite, seulement quand elle sert ce site. Quand l’app promet quelque chose à qui la visite (délais, retours, garanties), `<BarreDePromesse promesses={[…]} />` le dit au-dessus. Ces pièces sont dans `@/briques/vitrine`. Le `<main>` de la vitrine ne pose aucune marge en haut : la première pièce de chaque page pose la sienne.',
    tenuePar: { fige: 'src/briques/vitrine.tsx' } }),
  regle({ id: 'le-pied-de-la-vitrine', porte: 'facade', sujet: 'chrome',
    texte: 'Composez le pied de la vitrine pour ce site, d’après `intention.chrome` : un dernier mot du sujet, une grande image, le plan des pages, les coordonnées et horaires d’`editeur`, une carte, une inscription, ou peu de chose pour un site sobre ; sur la bande `bg-ancre` ou sur le fond de la page. Il finit toujours par `<LigneLegale />` de `@/briques/chrome` (le © et les pages légales que le cadre sert). `<PiedDePage menu={menu} phrase="…" colonnes={[…]} />` est un pied tout fait, une forme parmi d’autres.',
    natures: ['site', 'boutique', 'app', 'document'], tenuePar: { controle: 'couverture' } }),
  regle({ id: 'la-recherche', sujet: 'chrome',
    texte: 'Quand une page publique liste des lignes à photo, l’en-tête de la vitrine monte `<Recherche vers="…" libelle="…" />` vers cette page, qui filtre ses lignes par `useRecherche()`.',
    natures: ['boutique', 'app'], porte: 'vitrine', tenuePar: { controle: 'couverture' } }),
  regle({ id: 'une-app-sans-vitrine', sujet: 'pages',
    texte: 'Personne n’arrive dans cette app sans compte : `src/pages/index.tsx` est son premier écran de travail (`acces` `COMPTE` ou `reserveA(…)`), sans vitrine ni `<Ouverture>`. La connexion est servie par le cadre.',
    natures: ['app'], porte: 'privee', tenuePar: { controle: 'couverture' } }),
  regle({ id: 'la-coquille-de-travail', sujet: 'chrome',
    texte: 'Derrière un compte, `Chrome` rend les écrans dans une coquille dont la forme vient de `intention.chrome` de la direction, jamais d’une habitude : une colonne de la marque et des écrans (`<CoquilleDeTravail marque={…} menu={menu}>{children}</CoquilleDeTravail>` de `@/briques/travail`, cette forme toute faite), une barre en haut aux écrans en onglets, un rail d’icônes nommées, une barre des étapes du travail, ou aucun menu pour un seul écran. Elle porte chaque entrée de `menu`, `<CommandeDuCompte />` une fois, un menu replié au téléphone et le nom de l’écran ouvert, dans les couleurs de la direction (`bg-ancre text-sur-ancre` pour une colonne ou une barre sombre).',
    natures: ['boutique', 'app'], porte: 'comptes', tenuePar: { controle: 'couverture' } }),

  // ── Données
  regle({ id: 'tables-d-app-json', sujet: 'donnees',
    texte: 'Les tables, leurs champs, qui les lit et qui les écrit sont dans `app.json` ; leurs types dans `src/donnees/types.ts`. N’inventez aucune table ni aucune colonne : le compilateur la refuse.',
    natures: ['boutique', 'app'], tenuePar: { controle: 'build' } }),
  regle({ id: 'la-base-garde-tout', sujet: 'donnees', tenuePar: { controle: 'code' },
    texte: 'Une donnée que l’app montre ou que la personne change (une ligne, un état, une note) vit dans une table d’`app.json`, lue par `<Lignes>` ou `useLecture` et écrite par `useEcriture` ; aucune page ne la garde dans le navigateur (`localStorage`, `sessionStorage`, `indexedDB`) ni ne la recopie en liste dans le code.' }),
  regle({ id: 'lire-par-lignes', sujet: 'donnees',
    texte: 'Lisez par `<Lignes>` de `@/lib/donnees`, qui exige l’attente, la panne et le vide ; le vide propose le geste qui lance quand la personne peut créer.',
    natures: ['boutique', 'app'], tenuePar: { fige: 'src/lib/donnees.tsx' } }),
  regle({ id: 'ecrire-par-useecriture', sujet: 'donnees',
    texte: 'Écrivez par `useEcriture` ; quand la base refuse, montrez sa `raison` et son `geste`. L’état d’une ligne à cycle ne s’écrit jamais : il avance par les gestes.',
    natures: ['boutique', 'app'], tenuePar: { fige: 'src/lib/donnees.tsx' } }),
  regle({ id: 'le-dossier-d-une-ligne', sujet: 'dossier',
    texte: 'L’écran d’une ligne à cycle monte `<Dossier table id etat>` de `@/briques/Dossier` : où elle en est, ce qui peut suivre, les gestes que la base permet à ce compte et son histoire. Hors des états où `seModifie(table, etat)`, ni modifier ni supprimer. Ailleurs, un état se lit par `libelleDEtat` ; les deux de `@/lib/app`.',
    natures: ['app'], tenuePar: { fige: 'src/briques/Dossier.tsx' } }),
  regle({ id: 'pieces-jointes', sujet: 'donnees',
    texte: 'Un champ `fichier` ou `image` se joint, s’ouvre et se retire par `<PieceJointe>` de `@/briques/PieceJointe`, sur l’écran de sa ligne ; il ne passe jamais par `useEcriture`. Des lignes qui naissent d’un fichier (un champ `fichier` obligatoire) se créent par `<Deposer table colonne nom valeurs />` de `@/briques/Deposer` : un fichier déposé, une ligne.',
    natures: ['boutique', 'app'], porte: 'fichiers', tenuePar: { fige: 'src/briques/PieceJointe.tsx' } }),
  regle({ id: 'la-piece-en-relief', sujet: 'donnees',
    texte: 'Un fichier que la plateforme mesure se montre en relief par `<Piece3D table id colonne piece alt />` de `@/briques/Piece3D` sur l’écran de sa ligne : la pièce elle-même, jamais une boîte.',
    natures: ['app'], porte: 'reliefs', tenuePar: { fige: 'src/briques/Piece3D.tsx' } }),
  regle({ id: 'la-photo-d-une-ligne', sujet: 'images',
    texte: 'Un champ `image` se montre par `<PhotoDeLaLigne table id colonne piece alt sinon>` de `@/briques/PhotoDeLaLigne`, sur la liste comme sur l’écran de la ligne ; `sinon` nomme une photo posée par `search_images` pour le sujet, montrée tant qu’aucune n’est jointe.',
    natures: ['boutique', 'app'], porte: 'photos', tenuePar: { controle: 'couverture' } }),
  regle({ id: 'les-ecrans-demandes', sujet: 'pages', natures: ['app'], porte: 'ecrans', tenuePar: { controle: 'couverture' },
    texte: 'Construisez chaque écran d’`ecrans`, et lisez d’abord les `demandes` qu’il tient : c’est ce que la personne attend de lui. Chacun est une page dont le `titre` est le sien, réservée aux rôles de son `pour` (`PUBLIC` pour `visiteur`), qui montre ce que son `montre` nomme (`<Lignes>`, `useEcriture`, `<Indicateur>`, `<Agent>`). Au menu de travail, aucune autre page que ces écrans et celle de l’équipe ; l’écran d’une ligne s’ouvre depuis l’un d’eux.' }),
  regle({ id: 'le-parcours-d-abord', sujet: 'pages', natures: ['site', 'boutique', 'app'], porte: 'parcours', tenuePar: { controle: 'pages' },
    texte: 'Le `parcours` d’`app.json` dit qui vient d’abord, ce qu’il vient faire et ce qu’il obtient : le premier écran de l’accueil le dit en ces mots, et son premier bouton, hors du menu, y mène, sans connexion pour un `visiteur` ; ce qu’il obtient s’y voit en exemple.' }),
  regle({ id: 'tout-a-son-ecran', sujet: 'donnees',
    texte: 'Chaque table d’`app.json` se lit sur un écran de ceux qui la lisent, et se crée sur un écran de ceux qui l’écrivent : un parcours promis sans écran est une app incomplète. Écrivez chaque nom de table et de colonne en toutes lettres à l’appel.',
    natures: ['boutique', 'app'], tenuePar: { controle: 'couverture' } }),
  regle({ id: 'l-ia-propose', sujet: 'ia',
    texte: 'L’IA propose, une personne décide : dans une table à `propositions` où aucun agent ne propose, faites proposer une ligne par `<ProposerParLIA table>` de `@/briques/IA`, d’après un texte, une photo ou un document que la personne joint ; montrez `<ProvenanceDeLIA>` sur chaque ligne, et laissez les gestes du cycle en faire un fait. N’appelez jamais le modèle hors de ces briques et de `<Agent>`.',
    natures: ['app'], porte: 'ia', tenuePar: { controle: 'ia' } }),
  regle({ id: 'l-agent-propose', sujet: 'ia',
    texte: 'Chaque agent d’`agents` a son `<Agent nom="…" />` (de `@/briques/Agent`) chez les rôles qui le lancent, près des propositions qu’il enregistre, chacune portant `<ProvenanceDeLIA>` ; un geste du cycle les valide. Une automatisation peut aussi le lancer (étape `agent`).',
    natures: ['boutique', 'app'], porte: 'agents', tenuePar: { controle: 'ia' } }),

  // ── Fonctions de la plateforme : `capacites` de `@/lib/capacites` n'offre que celles qu'app.json déclare.
  regle({ id: 'le-courriel-d-une-page', sujet: 'capacites', porte: 'courriel', tenuePar: { controle: 'couverture' },
    texte: 'Un courriel part d’une page par `capacites.courriel.envoyer({ a, sujet, texte })` de `@/lib/capacites`, quand la personne le décide ; l’écran ne le dit parti qu’au retour de la plateforme.' }),
  regle({ id: 'le-pdf', sujet: 'capacites', porte: 'pdf', tenuePar: { controle: 'couverture' },
    texte: 'Un document à télécharger se compose par `capacites.pdf.generer({ titre, sousTitre, faits, sections, nom })` de `@/lib/capacites` : la plateforme le met en page ; chaque section écrit son contenu par le gabarit `html`, qui échappe chaque valeur. Proposez le `fichier` rendu au téléchargement par `URL.createObjectURL`.' }),
  regle({ id: 'lire-un-fichier', sujet: 'capacites', porte: 'lecture', tenuePar: { controle: 'couverture' },
    texte: 'Le texte d’un fichier que la personne choisit se lit par `capacites.lecture.lire(fichier)`, qui rend aussi les `entetes` d’un tableur. Rien n’est gardé : un fichier à garder se joint par `<PieceJointe>` ou se dépose par `<Deposer>`, et un agent lit lui-même la pièce d’une ligne qu’il lit.' }),
  regle({ id: 'importer-un-tableau', sujet: 'import', natures: ['app'], tenuePar: { fige: 'src/briques/Importer.tsx' },
    texte: 'Des lignes qu’un tableur apporte entrent dans une table par `<Importer table="…" valeurs={{ … }} />` de `@/briques/Importer` : la personne y confirme la colonne de chaque champ et voit l’aperçu ; toutes les lignes entrent en une écriture. `valeurs` donne ce que chaque ligne reçoit sans que le tableau le porte (la ligne mère, une référence).' }),
  regle({ id: 'trouver-un-lieu', sujet: 'capacites', porte: 'lieu', tenuePar: { controle: 'couverture' },
    texte: 'Une adresse se cherche par `capacites.lieu.chercher(adresse)` quand la saisie est faite, jamais à chaque frappe ; une liste vide se dit « aucun lieu trouvé », la personne choisit le sien parmi les autres.' }),
  regle({ id: 'chercher-dans-les-textes', sujet: 'capacites', porte: 'recherche', tenuePar: { controle: 'couverture' },
    texte: 'Un texte devient cherchable par `capacites.recherche.indexer({ texte, titre, ligne })` et se cherche par `capacites.recherche.chercher({ question })` : montrez chaque passage avec sa source, et n’affirmez rien qu’un passage ne dise.' }),
  regle({ id: 'le-logiciel-branche', sujet: 'capacites', porte: 'connecteur', tenuePar: { controle: 'couverture' },
    texte: 'Un logiciel que le propriétaire a branché s’appelle par `capacites.connecteur.appeler(nom, { chemin, methode, corps })`, sous son nom ; tant qu’il n’est pas branché, la page montre le refus et son geste.' }),
  regle({ id: 'le-sms', sujet: 'capacites', porte: 'sms', tenuePar: { controle: 'couverture' },
    texte: 'Un SMS part par `capacites.sms.envoyer({ a, texte })`, sur un geste de la personne, vers un numéro au format international.' }),
  regle({ id: 'le-numero-qui-repond', sujet: 'capacites', porte: 'telephone', tenuePar: { fige: 'src/lib/capacites.ts' },
    texte: 'La plateforme répond aux appels et une automatisation range chaque message : montrez les messages là où on les traite, et le numéro à appeler par `capacites.telephone.numero()` là où un visiteur le cherche.' }),
  regle({ id: 'l-agenda-existant', sujet: 'capacites', porte: 'agenda', tenuePar: { controle: 'couverture' },
    texte: 'Les créneaux occupés de l’agenda du propriétaire se lisent par `capacites.agenda.occupe({ du, au })` : une page ne propose jamais un créneau qu’il rend occupé, et dit les événements `ignores`.' }),
  regle({ id: 'le-ciel-d-une-date', sujet: 'capacites', porte: 'ephemeride', tenuePar: { controle: 'couverture' },
    texte: 'Le ciel d’une date se calcule par `capacites.ephemeride.ciel({ date, heure, fuseau, latitude, longitude })`, le lieu et son fuseau trouvés par `capacites.lieu.chercher` ; une page ne calcule jamais elle-même la position d’un astre, et dit une `ambiguite` de l’heure.' }),
  regle({ id: 'les-photos-de-l-appareil', sujet: 'capacites', porte: 'phototheque', tenuePar: { controle: 'couverture' },
    texte: 'Les photos de la personne se choisissent par `capacites.phototheque.choisir()`, dans le clic même, et se lisent sur son appareil : l’écran dit ce que chaque photo ne porte pas (`manques`), nomme les lieux par `capacites.phototheque.lieux`, et libère les aperçus en quittant.' }),
  regle({ id: 'le-film-monte', sujet: 'capacites', porte: 'film', tenuePar: { controle: 'couverture' },
    texte: 'Un film se monte par `capacites.film.monter({ diapos, format, enCours, signal })` sur l’appareil : l’écran montre l’avancement, offre d’arrêter, nomme les photos écartées, puis propose `enregistrer` ou `partager`.' }),
  regle({ id: 'le-coffre-de-l-organisation', sujet: 'capacites', porte: 'coffre', tenuePar: { controle: 'couverture' },
    texte: 'Le coffre de l’organisation se monte par `<Coffre titre="…" />` de `@/briques/Coffre`, sur un écran derrière un compte : chacun y dépose et y ouvre les documents de son organisation, la base décide qui retire et qui vide. Un fichier qui appartient à une ligne reste un champ `fichier` de sa table.' }),
  regle({ id: 'chercher-des-entreprises', sujet: 'capacites', porte: 'prospects', tenuePar: { controle: 'couverture' },
    texte: 'Des entreprises se cherchent par `capacites.prospects.chercher({ texte, activite, codePostal, departement, effectif })` de `@/lib/capacites`, derrière un compte, page par page. Montrez chacune avec le lien de sa `fiche`, sa source ; seules celles que la personne choisit s’enregistrent, par `useEcriture`, dans la table qui les suit. Un agent d’`agents` les cherche lui-même. Leurs contacts viennent du logiciel branché (`connecteur`), jamais d’une adresse devinée.' }),
  regle({ id: 'calculs-en-base', sujet: 'moteur',
    texte: 'Un chiffre tiré des lignes (une somme, une moyenne, un seuil) est un indicateur d’`app.json` : montrez-le par `<Indicateur nom>` de `@/briques/Indicateur`, que la base calcule pour chaque compte ; un indicateur réparti (`par`) s’y dessine dans sa `forme`, large de plusieurs cartes. Un tableau de bord varie ses formes d’après ce que chaque chiffre dit, jamais des barres partout : en tête, des `tuile` (le chiffre du mois, sa variation, sa courbe) ; une évolution, `courbe` ou `aire` (empilée par une `serie`) ; un solde qui se construit (trésorerie, recettes moins dépenses), `cascade` ou `cumul` ; une activité par jour ou par semaine, `chaleur` ; les étapes d’un cycle, `entonnoir` ; les parts d’un tout, `anneau` ; un budget contre son plafond, `barres` avec `objectif`. Un clic en déroule le détail ; `vers` mène chaque élément compté à sa fiche. Un champ à `calcul` est écrit par la base. Une page n’additionne jamais elle-même des lignes.',
    natures: ['boutique', 'app'], porte: 'moteur', tenuePar: { controle: 'moteur' } }),
  regle({ id: 'securite-en-base', sujet: 'roles',
    texte: 'La sécurité des lignes est posée par la plateforme depuis `app.json` : ce qu’un compte ne doit pas voir, la base ne le lui rend pas. `acces` guide la personne, il ne protège rien.',
    natures: ['boutique', 'app'] }),

  // ── Rôles
  regle({ id: 'la-fiche-du-compte', sujet: 'roles', natures: ['app'], porte: 'comptes', tenuePar: { fige: 'src/lib/ma-fiche.tsx' },
    texte: 'Quand chaque compte d’un rôle est aussi une ligne d’une table (un technicien, un salarié, un client suivi), cette table déclare `personnes: "<role>"` : la base pose `compte_id`, que le propriétaire relie dans sa console. L’écran de ce rôle lit sa fiche par `useMaFiche(\'<table>\')` de `@/lib/ma-fiche` et filtre ses lignes par son `id` ; tant qu’elle vaut `aucune`, il montre `<FicheManquante />`. Jamais un champ d’adresse comparé au courriel du compte.' }),
  regle({ id: 'chaque-role-sa-page', sujet: 'roles',
    texte: 'Chaque rôle d’`app.json` a au moins une page qui lui est réservée et qui paraît au menu : c’est là qu’il arrive en entrant.',
    natures: ['boutique', 'app'], tenuePar: { controle: 'roles' } }),
  regle({ id: 'l-equipe', sujet: 'roles',
    texte: 'Quand un rôle se donne (`invitation`, `habilitation`) ou que le propriétaire sert des clients (`organisations: clients`), montez `<Equipe />` de `@/briques/Equipe` sur une page réservée aux rôles qui gèrent l’organisation (ceux du propriétaire ; avec `organisations: plusieurs`, aussi ceux de qui s’inscrit et fonde la sienne) : on y invite, et on y ouvre l’espace de chaque client.',
    natures: ['boutique', 'app'], tenuePar: { controle: 'roles' } }),
  regle({ id: 'l-acces-paye', sujet: 'roles',
    texte: 'Un rôle obtenu par `paiement` se vend par `<AccesPaye role="…" />` de `@/briques/AccesPaye`, sur une page que la personne voit avant de l’avoir : il montre le prix et la durée de son `offre`, ouvre le paiement de la plateforme, et le rôle arrive à la confirmation du paiement. Le prix ne s’écrit nulle part ailleurs ; sans prix dans la demande, `prix` reste null.',
    natures: ['boutique', 'app'], porte: 'acces', tenuePar: { controle: 'couverture' } }),
  regle({ id: 'pages-du-cadre', sujet: 'roles',
    texte: 'La porte (`/connexion`), l’administration (`/manage`) et « Mon compte » (`/mon-compte`) sont servies par le cadre : ne les écrivez pas. Le propriétaire et son équipe entrent par `/manage` : aucune page publique ni le chrome ne portent de lien « Se connecter », « Espace propriétaire » ou « Administration » ; seul `<CommandeDuCompte />` montre « Se connecter », et seulement quand des visiteurs ont un compte à eux (un rôle obtenu par inscription ou paiement, ou un espace client, et dans toute app qui vend : qui achète y retrouve ses commandes). Dites au propriétaire que l’administration de son site est à l’adresse du site suivie de `/manage`.',
    tenuePar: { fige: 'src/briques/Porte.tsx' } }),

  // ── Formulaires
  regle({ id: 'formulaire-du-visiteur', sujet: 'formulaires',
    texte: 'Un formulaire qu’un visiteur envoie sans compte part par `useEnvoiDuFormulaire` de `@/lib/formulaire`, sa `formKey` écrite en toutes lettres à l’appel. Dites « envoyé » sur sa réponse seulement ; un refus montre sa `raison` et son `geste`. Chaque message arrive par e-mail chez le propriétaire de l’app (l’adresse de son compte vavi, ou celle qu’il choisit dans la console) et reste lisible dans l’écran Messages de sa console : dites-le-lui ainsi, sans autre boîte.',
    tenuePar: { fige: 'src/lib/formulaire.ts' } }),
  regle({ id: 'envoi-sans-compte', sujet: 'formulaires',
    texte: 'Ce qu’un visiteur envoie sans compte (`tous` ou `visiteur` dans le `creer` de son `acces`) part par `envoyerSansCompte(table, ligne, { colonne: fichier })` de `@/lib/envoi`, d’une page publique ; ce que la base a calculé s’y montre au retour, un chiffre vide en « — ». Un refus montre sa `raison` et son `geste`. Ce qui se vend s’achète sans compte (`<AjouterAuPanier table id>`).',
    porte: 'sansCompte', tenuePar: { fige: 'src/lib/envoi.ts' } }),
  regle({ id: 'reservation', sujet: 'formulaires',
    texte: 'Une table à période `exclusive` se réserve : déclarez quand dans `periode.disponibilites` (horaires d’ouverture par jour, `creneau` en minutes, `delai`, `horizon`), la base refuse le reste et le propriétaire change horaires et fermetures dans sa console. La page de réservation monte `<Disponibilites table onChoisir>` de `@/briques/Disponibilites` : `vue="heures"` (rendez-vous, cours, table : la semaine puis les créneaux libres du jour) ou `vue="jours"` avec `nuits` (séjour, location : l’arrivée puis le départ) ; `onChoisir({ debut, fin })` donne les deux valeurs à écrire, puis le formulaire demande le reste. Pour un écran sur mesure : `lesOccupations` de `@/lib/occupations`, avec `lesCreneaux` et `estUnJourLibre`. La base reste seule juge : une place prise entre-temps rend un refus « période déjà prise » à montrer avec son `geste`, puis la page relit.',
    porte: 'reservations', tenuePar: { fige: 'src/lib/occupations.ts' } }),

  regle({ id: 'regles-de-gestion', sujet: 'formulaires',
    texte: 'Les règles de gestion d’`app.json` (`regles`, `uniques`, `plafonds`, les gestes `reservee`) sont tenues par la base, sur chaque écran : ne les recopiez pas en code de page. Un formulaire peut prévenir avant l’envoi (un champ requis, une borne), mais le refus de la base rend la phrase `dit` de la règle comme `raison`, avec son `geste` : montrez-les près du formulaire, sans rien effacer de la saisie.',
    porte: 'regles' }),

  // ── Textes
  regle({ id: 'textes-par-langue', sujet: 'langues',
    texte: 'L’app parle les langues d’`app.json` : chaque texte visible d’une page s’écrit dans `contenus` de `@/lib/textes`, une fois par langue, et s’affiche par `textes(…)` ; chaque `titre` se donne par langue ; le chrome monte `<ChoixDeLaLangue />` de `@/briques/chrome`.',
    porte: 'langues', tenuePar: { controle: 'langues' } }),
  regle({ id: 'textes-dans-les-pages', sujet: 'textes',
    texte: 'Écrivez les textes de l’app dans ses pages, dans les langues d’`app.json`, en vouvoyant la personne. Rien de technique à l’écran : ni nom de table, ni identifiant, ni code d’erreur.' }),

  // ── Document
  regle({ id: 'le-document-se-lit', sujet: 'pages',
    texte: 'Le document se lit d’un bout à l’autre, sans compte : son titre, puis ce qu’il conclut, en tête ; ses parties sous leurs intertitres, un sommaire qui mène à chacune ; ses chiffres en tableaux ou en figures, chaque fait avec sa source. Ni promesse de vitrine, ni appel à s’inscrire : il répond, et il s’imprime proprement.',
    natures: ['document'], tenuePar: { controle: 'couverture' } }),

  // ── Jeu
  regle({ id: 'le-jeu-se-joue', sujet: 'jeu',
    texte: 'L’accueil est le jeu : il se lance sans compte, se joue au clavier comme au toucher (des boutons à l’écran au téléphone) et dit en une ligne comment jouer. Tenez la partie par `useBoucleDeJeu` et `useCommandes`, le meilleur score par `useMeilleurScore`, de `@/lib/jeu`.',
    natures: ['jeu'], tenuePar: { fige: 'src/lib/jeu.ts' } }),

  // ── Boutique
  regle({ id: 'vendre', sujet: 'boutique',
    texte: 'Chaque ligne qui se vend se met au panier par `<AjouterAuPanier table id />` de `@/briques/AjouterAuPanier` (un article à variantes, une table vendue rattachée à la sienne : il fait choisir la variante, sa photo comprise, et `surChoix` rend la choisie à la page pour montrer sa photo et son prix), et l’en-tête monte `<LienDuPanier />` de `@/briques/chrome`. Le prix ne part jamais de la page : la plateforme le lit en base. Le panier (`/panier`) et les conditions de vente (`/conditions-de-vente`) sont servis par le cadre : ne les écrivez pas. Avec `vente.avis`, la page d’un article monte `<LesAvis table id />` de `@/briques/LesAvis` : les avis d’acheteurs vérifiés, rien tant qu’il n’y en a aucun ; n’écrivez jamais d’avis, de note ni d’étoiles vous-même.',
    natures: ['boutique', 'app'], porte: 'panier', tenuePar: { controle: 'vente' } }),
  regle({ id: 'les-commandes', sujet: 'boutique',
    texte: 'Montez `<Commandes />` de `@/briques/Commandes` sur une page réservée aux rôles du propriétaire : qui gère la boutique y fait avancer chaque commande. Qui achète retrouve les siennes dans « Mon compte », servi par le cadre.',
    natures: ['boutique', 'app'], porte: 'panier', tenuePar: { controle: 'vente' } }),

  // ── Design
  regle({ id: 'jetons-seulement', sujet: 'design',
    texte: 'Couleurs, polices et rayons viennent des jetons (`bg-background`, `text-foreground`, `bg-primary`, `text-muted-foreground`, `border-border`, `rounded-lg`, `font-titre`) : aucune couleur écrite en dur, aucune teinte numérotée de Tailwind.',
    tenuePar: { controle: 'code' } }),
  regle({ id: 'la-composition', seulement: 'creation', porte: 'facade', sujet: 'design', tenuePar: { controle: 'couverture' },
    texte: 'Composez chaque page vous-même, avec le kit et les jetons : choisissez pour chacune sa mise en page (le haut, la grille, la taille des photos, la densité, l’en-tête) d’après son sujet, jamais d’après un site existant ni un autre projet de vavi, que vous ne regardez pas. Les pièces de composition sont dans `@/briques/vitrine-des-exemples` : `<GrandePhoto>` (la photo pleine largeur qui porte le titre), `<Mosaique>` de `<TuileDeMosaique>` (des photos de tailles différentes), `<Carrousel>` (des photos qui défilent au geste) ; `<FicheDObjet>` porte sa `galerie` et ses `caracteristiques`. Un site qui publie (articles, actualités) a les siennes dans `@/briques/editorial` : `<ArticleALaUne>`, `<GrilleDArticles>`, `<EnTeteDArticle>`, `<CorpsDArticle>`, `<InscriptionALaLettre>`. Celles de `@/briques/vitrine` (`<Ouverture>`, `<SectionIllustree>`, `<AppelFinal>`) ne servent que là où la page a leur forme ; deux pages ne se ressemblent pas. Une app dont la vitrine ne montre pas de lignes à photo s’y montre elle-même par `<ApercuDuProduit />` de `@/briques/ApercuDuProduit`. Les `promesses` d’`app.json` se montrent par `<Ouverture>` ou `<BarreDePromesse>`, mot pour mot ; aucune page n’écrit de promesse que rien ne tient (relu, vérifié, garanti, sous tel délai), ni logo de client, ni témoignage inventé.' }),
  regle({ id: 'les-sections-pretes', porte: 'facade', sujet: 'design', natures: ['site', 'boutique', 'app'], tenuePar: { fige: 'src/briques/sections.tsx' },
    texte: 'Des sections prêtes sont dans `@/briques/sections` : montez-les là où la page en a besoin plutôt que de les réécrire. `<Galerie titre photos={[{ photo: <Photo … />, legende }]} />` : des photos qui s’agrandissent. `<Tarifs table titre formule={(l) => ({ nom, prix, periode, points, geste, misEnAvant })} />` et `<Avis table titre avis={(l) => ({ texte, auteur, note, detail })} />` : lus dans une table publique déclarée par `configure_backend`, que le propriétaire remplit dans la console ; un prix ou un avis ne s’écrit jamais dans la page, et sans ligne la section ne s’affiche pas. `<Plan adresse horaires />` : le plan ne se charge chez Google qu’au clic du visiteur. `<Contact formKey titre telephone coordonnees forme visuel />` : validé, envoyé à la boîte du projet ; sa `forme` se choisit pour ce site, jamais la même par habitude : `cote` (le titre et les coordonnées à côté du formulaire), `coordonnees` (l’adresse, le téléphone et les horaires en grand, le formulaire dessous), `lettre` (une colonne étroite, des champs soulignés, comme une lettre), `photo` (une photo du lieu, `visuel`, à côté du formulaire). `<QuestionsFrequentes titre questions />`. `<SectionAOnglets titre onglets={[{ nom, titre, texte, points, visuel, geste }]} cote />` : plusieurs facettes d’un même sujet (des formules, des publics, des étapes, des usages) montrées une à la fois, quand les juxtaposer ferait une suite de cartes pareilles ; `cote` range les onglets en colonne sur un grand écran. Elles s’habillent de la direction ; quand la page a une autre forme, écrivez la vôtre.' }),
  // 28/11 (Antoine : « je trouve le site pauvre » ; il propose une petite bibliothèque d'ornements, un ou deux par page selon
  // le profil esthétique) : les pièces sont dans le gabarit, réglées par la direction ; Claude choisit, rien n'est imposé.
  regle({ id: 'les-ornements', porte: 'facade', sujet: 'design', natures: ['site', 'boutique', 'app'], tenuePar: { fige: 'src/briques/ornements.tsx' },
    texte: 'Des ornements d’éditeur sont dans `@/briques/ornements`, réglés par la direction (couleurs, polices, mouvement) : `<TimbreTournant centre={…}>une phrase courte · </TimbreTournant>` (un texte en cercle qui tourne, en coin d’une photo ou près d’un titre), `<EtiquetteVerticale>` (une mention en marge d’une section `relative`), `<VignetteEnLigne><Photo … /></VignetteEnLigne>` (une petite photo entre deux mots d’un titre), `<Lettrine>` (le paragraphe d’introduction), `<ReperesDeCoupe>` et `<Trame motif="points|grille">` (autour d’un bloc, derrière une section), `<Tampon>` (un cachet incliné), `<RegleGraduee reperes>` (à la place d’un filet), `<ListeAApercu elements>` (des titres dont la photo s’affiche au survol), `<BoutonRempli vers>`, `<CadreDecale>` (autour d’une photo).'
      + ' Choisissez-les d’après le registre et la signature de la direction, un ou deux par page au plus, jamais tous les mêmes d’une page à l’autre : le timbre, la lettrine et le tampon vont à un sujet fait main, sensible ou éditorial ; les repères de coupe, la trame et la règle graduée à un sujet technique, construit ou industriel ; le cadre décalé, la vignette et l’aperçu au survol à une page qui montre des photos. Leurs textes sont des faits que la personne a donnés (un lieu, une année, une origine), jamais une garantie ni un numéro en décor. Aucun mot de titre n’est souligné ni entouré d’un trait de feutre (c’est la marque d’un site fait par une IA) ; une boutique ne prend rien de tracé à la main.' }),
  // 08/12 (Antoine : « il manque des animations lorsque c'est utile, comme des blocs qui se superposent lors du scroll, des
  // animations à la main […] tout le travail d'une vraie agence design ») : les effets sont dans le gabarit, réglés par la
  // direction ; le geste signature de la direction en choisit un ; vavi les fait défiler après le build (`le-mouvement`).
  regle({ id: 'les-effets-de-studio', porte: 'facade', sujet: 'design', natures: ['site', 'boutique', 'app'], tenuePar: { fige: 'src/briques/effets.tsx' },
    texte: 'Des effets de studio sont dans `@/briques/effets`, réglés par le `mouvement` de la direction (rien ne bouge en `immobile` ni pour qui demande moins de mouvement ; sans JavaScript, tout est en place) : `<CartesEmpilees>` (chaque enfant une carte entière qui vient recouvrir la précédente au défilement : les étapes d’une méthode, les chapitres d’une histoire, trois à six offres), `<SectionFixee temps={[{ titre, texte, visuel }]} inverse? />` (le visuel reste en place et change avec le texte qui défile : un produit, un lieu, une méthode en trois à cinq temps), `<TraitDessine forme="boucle|fleche|vague|spirale|chemin" />` ou `d` à soi (un trait de plume qui se trace en défilant, pour mener l’œil), `<PhotoDevoilee depuis="bas|gauche|droite|centre">` (la grande photo d’une section dévoilée comme un rideau), `<DefilementHorizontal titre>` (cinq éléments ou plus qui passent de côté pendant qu’on descend : une galerie, des réalisations), `<Bandeau sens>` (des mots ou des logos qui défilent sans fin), `<Parallaxe force>` (une photo ou un ornement qui glisse moins vite que la page), `<TexteQuiSeRevele>` (une grande phrase dont les mots s’allument à la lecture : un manifeste, une citation ; plus bas que l’ouverture, où elle serait déjà lue), `<ChiffreQuiDefile valeur suffixe />` (un chiffre donné par la personne, qui compte en entrant).'
      + ' Le geste signature de la direction (`intention.gesteSignature`) vient du sujet et de son genre : un effet écrit pour ce site (framer-motion, marqué `data-effet="<son nom>"`, en place sans JavaScript) vaut mieux qu’un effet pris tel quel ; sinon il en choisit un ici, réglé sur le sujet, posé là où il sert le récit, et se reconnaît d’une page à l’autre ; ajoutez-en un ou deux ailleurs au plus, jamais un par section, jamais sur un texte à lire d’un bout à l’autre ni dans les pages de gestion. Après chaque build, vavi fait défiler la page : `motion_checks` dit ce qui ne bouge pas ou reste vide, et montre des images prises en plein mouvement.' }),
  // 22/12 (Antoine : « beaucoup plus humain, surtout pas une succession d'information mais une histoire qui se raconte ») :
  // l'accueil suit le récit de la direction, en chapitres liés, avec des gens et une voix. Ce qu'elle remplace : un accueil
  // décrit comme une liste de blocs (ouverture, preuve, offre, méthode, réalisations, contact).
  regle({ id: 'le-recit', seulement: 'creation', porte: 'facade', sujet: 'design', natures: ['site', 'boutique', 'app'],
    texte: 'L’accueil public raconte l’histoire écrite dans `intention.recit`, jamais une suite de blocs d’information, ni la même suite de chapitres d’un site à l’autre : ses chapitres viennent de ce dont CE métier est fait (ses gens, ses gestes, ses matières, ses lieux, ses saisons), autant qu’il en faut, dans l’ordre que l’histoire demande, et il finit sur une chose du sujet. Chaque section est un chapitre qui répond à la question laissée par le précédent ; on passe de l’un à l’autre par une phrase qui ouvre la suite, un trait ou une photo qui franchit la limite, une même personne retrouvée plus bas. Des gens y sont présents (mains, visages, prénoms donnés, le propriétaire qui parle à la première personne), un fait se dit par ce qu’il change pour quelqu’un ; les titres varient de forme d’une section à l’autre (un nom, un fait, une question, une citation, une phrase), jamais la même formule partout ; un surtitre en petites capitales au-dessus d’un titre reste une exception (une ou deux fois par page au plus, quand il dit un lieu, une date, une étape). Si la direction n’a pas encore de récit, écrivez-le avec `configure_backend` avant les pages.' }),
  regle({ id: 'ce-que-le-sujet-montre', sujet: 'design', natures: ['site', 'boutique'],
    texte: 'Chaque partie d’une page publique est une que son sujet aurait vraiment, jamais celle d’un modèle de page générique : ni chiffres, ni atouts en grille, ni tarifs que la demande ne porte pas.' }),
  // 26/11 (Antoine : « toujours un dessin à la main par site web ») REMPLACÉ le 23/12 (Antoine, devant trois sites
  // d'essai qui portaient tous le même petit dessin à bonshommes : « oui » à « un dessin seulement quand il sert le
  // sujet ») : le dessin devient un choix de la direction, jamais un passage obligé. Jamais sur une boutique (11/11).
  regle({ id: 'le-dessin', seulement: 'creation', porte: 'facade', sujet: 'design', natures: ['site', 'app'],
    texte: 'Un `<Dessin titre="…" largeur={…} hauteur={…}>…</Dessin>` de `@/briques/Dessin` ne se pose que si la direction le choisit parce qu’il sert CE sujet (expliquer un geste, un lieu ou un fonctionnement qu’aucune photo ne montre) ; la plupart des sites n’en ont pas, et un dessin posé sur chaque site devient la marque d’un site généré. Il ne prend jamais la place d’une photo : une chose, un produit, un lieu ou une personne se montrent en photo.'
      + ' S’il est là, travaillez-le comme un illustrateur, pas comme un pictogramme : une planche large (`largeur={800} hauteur={520}` environ), soixante à cent cinquante formes, trois plans et un point focal ; des personnages avec une posture, des mains, des vêtements, jamais un bonhomme fait d’un rond et d’une cloche ; la matière et l’ombre par les trames prêtes (`fill="url(#dessin-hachures-foreground)"`, `-primary`, `-seconde` ; `url(#dessin-points-…)`) ; un contour `fill-none stroke-foreground` d’épaisseur variée, des courbes (`Q`, `C`). La brique pose le trait de la main ; `trait="net"` le retire.'
      + ' Couleurs par les jetons seuls : `fill-secondary`, `fill-primary`, `fill-seconde`, `fill-ancre`, `fill-card`, `fill-muted`, `fill-foreground`, leurs nuances et les `stroke-` correspondants ; ni mot, ni image, ni police.' }),
  // 02/12 (Antoine : « un logo à la main et bien travaillé », devant un logo d'IA fait d'un nom en capitales sous une ligne
  // de montagne) précisé le 23/12 (Antoine : « oui » à « le nom dans une vraie police plus un symbole dessiné ») : écrire
  // les lettres en tracés donnait des noms cassés (« KΓNE T »). Le symbole est dessiné ; le nom est composé dans une police.
  regle({ id: 'le-logo', seulement: 'creation', porte: 'facade', sujet: 'design', natures: ['site', 'boutique', 'app'], tenuePar: { controle: 'couverture' },
    texte: 'Chaque création porte son logo tant que le propriétaire n’a pas déposé le sien (`APP.direction.logo` de `@/lib/app` : s’il existe, `<Marque />`) : écrivez `src/Logo.tsx` (un composant `Logo`), posé dans l’en-tête et le pied de `src/Chrome.tsx`. Il assemble deux choses : un SYMBOLE dessiné en SVG pour ce sujet (`<svg role="img" aria-label="<nom>">` : un geste, un outil, un lieu, une initiale dessinée, réduit à l’essentiel, des courbes tenues, deux couleurs de la direction au plus, `currentColor` pour la version claire) et le NOM composé en texte dans une vraie police de la direction (`font-titre` ou `font-etiquette`, réglé à la main : approche, graisse, capitales ou non), jamais des lettres tracées en chemins SVG.'
      + ' Il se lit encore en tout petit, à la hauteur d’une ligne de menu, sans dégradé, sans ombre, sans slogan. Jamais le clip-art des générateurs : une ligne de montagnes au-dessus du nom en capitales, une roue, une feuille, un globe ou un éclair à la place d’une lettre, une icône `lucide-react` à côté du nom.' }),
  regle({ id: 'la-mise-en-page-reprise', sujet: 'design', seulement: 'reprise', natures: ['site', 'boutique', 'app'],
    texte: 'Cette app en reprend une autre, dont les pages d’origine sont jointes : chaque page publique en garde la mise en page, section par section (leur ordre, leurs colonnes, leurs cartes, leurs bandeaux, leurs citations, l’en-tête et le pied), écrite avec le kit et les jetons ; une image de l’origine reste une photo.' }),
  regle({ id: 'montrer-le-resultat', seulement: 'creation', sujet: 'design', natures: ['app'], porte: 'resultat', tenuePar: { controle: 'couverture' },
    texte: 'L’accueil public montre ce que la personne obtient de l’app par `<ExempleDuResultat titre="…" />` de `@/briques/ExempleDuResultat` (les exemples de la table `resultat`), puis dit comment on y arrive, qui fait quoi (la personne, l’IA, l’équipe) et ce que deviennent ses données.' }),
  regle({ id: 'le-haut-des-pages', sujet: 'design',
    texte: 'Le haut d’un écran de travail dit où l’on est, ce qui attend et que faire ensuite ; `<EnTeteDEcran>` de `@/briques/travail` le dit tout fait. Ses blocs prennent la forme de leur travail (liste à côté de la ligne ouverte, colonnes des étapes, tableau pleine largeur, calendrier) ; `<Carte>` est une forme parmi d’autres, jamais posée autour de chaque bloc par habitude.',
    tenuePar: { controle: 'couverture' } }),
  regle({ id: 'la-forme-des-lignes', sujet: 'design',
    texte: 'Une liste prend la forme de la chose, dans `<Lignes table>` : ce qui se compare, en tableau ; à cycle, `<ParEtat table lignes>` (`@/briques/ParEtat`) ; daté, `<Calendrier table lignes date fin vue>` (`@/briques/Calendrier`, au mois ou à la semaine, `fin` pour ce qui dure plusieurs jours) ; qui dure, `<Frise table lignes>` (`@/briques/Frise`), un Gantt coloré par l’état ou par `groupe`, rempli par `avancement` (un champ chiffré, en pourcentage) quand la table en a un.',
    natures: ['app'], tenuePar: { fige: 'src/briques/ParEtat.tsx' } }),
  // 29/11 (Antoine : « Pilote Commercial Finance », fait par Claude seul, « semble bien meilleur ») : l'app de vavi gardait son
  // savoir du métier dans les consignes de ses agents, des écrans génériques et vides ; et une affaire qui avance par étapes,
  // déclarée en `choix`, se rangeait en cartes empilées au lieu de colonnes.
  regle({ id: 'le-savoir-du-metier', sujet: 'design', natures: ['app'], porte: 'comptes',
    texte: 'Les écrans de travail montrent ce que sait un expert de ce métier, que vous apportez : ses étapes, ses méthodes et ses grilles de décision, ses obligations, son vocabulaire, les signaux qu’il guette. Ce savoir vit à l’écran, dans les tables et les choix d’`app.json` (une table `contenu` pour une grille ou une liste de référence), jamais seulement dans les consignes d’un agent. Seuls les faits sur la personne (ses clients, ses chiffres, ses références) ne s’inventent pas.' }),
  regle({ id: 'ce-qui-avance', sujet: 'donnees', natures: ['app'], tenuePar: { fige: 'src/briques/ParEtat.tsx' },
    texte: 'Une ligne qui avance d’étape en étape déclare un `cycle` dans `app.json`, jamais un simple `choix` : son écran la range en colonnes par `<ParEtat>`, et elle passe à l’étape suivante d’un geste.' }),
  regle({ id: 'pas-de-cartes-pareilles', porte: 'facade', sujet: 'design',
    texte: 'Ce qu’une page publique présente en série (ce qu’elle offre, ses atouts, des étapes) ne se range jamais en rangée de cartes pareilles, une icône, un titre et deux lignes chacune, ni en liste à filets, une ligne par élément, son titre à gauche et son texte à droite entre deux traits : chaque élément montre sa propre photo, ou la série prend une autre composition, propre à sa page. Sont permises telles quelles : une grille de nombreux éléments courts en tuiles pareilles, une icône et un mot chacune, et des étapes en colonnes numérotées.',
    natures: ['site', 'boutique', 'app', 'document'], tenuePar: { controle: 'pages' } }),
  regle({ id: 'les-lignes-montrees', sujet: 'design',
    texte: 'Une ligne à photo montrée sur la vitrine se présente sa photo d’abord, la chose elle-même, par `<CarteDObjet>` dans `<GrilleDObjets>` ou par votre mosaïque ; sa page, par `<FicheDObjet>` ou votre fiche, avec ses gestes.',
    natures: ['boutique', 'app'], porte: 'vitrine' }),
  regle({ id: 'des-photos-reelles', porte: 'facade', sujet: 'images',
    texte: 'Une photo se pose par l’outil `search_images`, puis s’affiche par `<Photo nom="…" />` de `@/briques/Photo`. Un accueil public qui ne montre pas l’app par `<ApercuDuProduit />` ouvre sur une photo du sujet. Leurs crédits sont servis par le cadre et liés depuis le pied. Une vidéo (celle qui ouvre l’accueil, le film d’un produit) se déclare par l’outil `set_videos` et s’affiche par `<Video nom="…" />` de `@/briques/Video` (`ouverture` : lue seule, sans le son, en boucle) ; tant que son fichier manque, sa photo d’attente s’affiche à sa place.',
    tenuePar: { controle: 'code' } }),
  regle({ id: 'le-kit', sujet: 'design',
    texte: 'Composez avec le kit `@/ui/*` (shadcn/ui) et les icônes de `lucide-react`. Tailwind est en version quatre : l’opacité d’une couleur s’écrit `bg-primary/10`.',
    tenuePar: { fige: 'src/ui/button.tsx' } }),
];
