/**
 * L'accord de sous-traitance des données (RGPD art. 28) entre le propriétaire d'une app (responsable du traitement) et
 * vavi (sous-traitant), écrit le 29/11/2026 à la demande d'Antoine : un commentaire public relevait qu'aucun DPA n'était
 * signé pour les données des visiteurs et des clients des apps. Il fait partie des conditions générales (/cgv).
 * Un changement de ce texte change sa date (`version`).
 */
import type { Politique } from '@/app/confidentialite/le-texte';
import { JOURS_DE_CORBEILLE } from '@/lib/projets/la-corbeille';

const CONTACT = 'info@vavi.dev';

export const SOUS_TRAITANCE: Readonly<Record<'fr' | 'en', Politique>> = {
  fr: {
    titre: 'Accord de sous-traitance des données (RGPD, article 28)',
    version: 'Version du 1er décembre 2026',
    sections: [
      { titre: '1. Les parties et l’objet', paragraphes: [
        'Cet accord lie vous, propriétaire d’un compte vavi, responsable du traitement des données que vos applications recueillent, et Antoine Cirier, entrepreneur individuel, qui fournit vavi (voir /mentions-legales), sous-traitant. Il fait partie des conditions générales (/cgv) et s’applique dès la création du compte, sans autre signature. Sur demande à ' + CONTACT + ', nous vous en envoyons un exemplaire signé.',
        'Son objet : héberger vos applications, leur base de données et leurs fichiers, envoyer les courriels et SMS qu’elles déclenchent, et exécuter leurs fonctions (paiements, formulaires, agents), pour la durée de votre compte.',
      ] },
      { titre: '2. Les données et les personnes', liste: [
        'Les personnes : les visiteurs, utilisateurs, clients et contacts de vos applications.',
        'Les données : celles que vos applications déclarent et recueillent (par exemple nom, adresse électronique, téléphone, commandes, messages, fichiers déposés). Vous choisissez lesquelles ; vavi ne les choisit pas.',
        'Vous ne confiez à vavi des données sensibles (santé, opinions, données d’enfants…) que si vous en avez le droit et en informez les personnes.',
      ] },
      { titre: '3. Ce que vavi s’engage à faire', liste: [
        'Traiter les données seulement pour faire fonctionner vos applications, selon vos instructions, qui sont ce que vos applications déclarent et ce que vous faites dans la console. Si une instruction nous paraît contraire au RGPD, nous vous le disons.',
        'Ne jamais les vendre, les louer ni les utiliser pour notre compte, ni pour entraîner un modèle d’IA.',
        'Ne les faire lire qu’aux personnes qui en ont besoin pour le service, tenues à la confidentialité.',
        'Les protéger : une base séparée (schéma) par projet, des droits d’accès qui décident ligne par ligne, le chiffrement des échanges (HTTPS) et des clés secrètes, aucune clé secrète envoyée au navigateur, un journal des connexions.',
        'Vous aider à répondre aux personnes qui exercent leurs droits (accès, rectification, effacement, portabilité) : les données de chaque table se lisent et s’exportent depuis la console.',
        'Vous prévenir d’une violation de données dans les 48 heures après l’avoir constatée, avec ce que nous savons, pour que vous puissiez prévenir la CNIL dans les 72 heures si c’est nécessaire.',
        'Vous aider, sur demande, pour une analyse d’impact ou une question de la CNIL.',
      ] },
      { titre: '4. Les sous-traitants de vavi', paragraphes: [
        'Vous autorisez vavi à faire appel à ces prestataires, tenus aux mêmes obligations par contrat :',
      ], liste: [
        'OVH SAS : hébergement des applications, serveur en France.',
        'Fly.io, Inc. : serveur de secours le temps du changement d’hébergeur, serveurs à Paris.',
        'Supabase, Inc. : base de données, région Europe.',
        'Tigris (stockage de fichiers de Fly.io) : fichiers construits.',
        'Resend : envoi des courriels de la plateforme.',
        'Stripe : paiements, quand votre application vend ou que vous prenez une offre.',
        'Les comptes que vous branchez vous-même (votre Stripe, votre fournisseur de courriels ou de SMS, Google, votre clé d’IA…) sont vos propres prestataires, sous votre contrat avec eux, et non des sous-traitants de vavi.',
        'Nous vous prévenons par courriel au moins 30 jours avant d’ajouter ou de remplacer un sous-traitant. Vous pouvez vous y opposer et, faute d’accord, fermer votre compte après avoir exporté vos projets.',
      ] },
      { titre: '5. Hors de l’Union européenne', paragraphes: [
        'Les données sont stockées en Europe. Certains prestataires sont des sociétés américaines qui peuvent y accéder pour le support ou la sécurité ; ces transferts sont encadrés par les clauses contractuelles types de la Commission européenne ou le cadre de protection des données UE-États-Unis.',
      ] },
      { titre: '6. À la fin', paragraphes: [
        `Vous pouvez exporter à tout moment le code, la base et les données de chaque projet (bouton Exporter). Un projet supprimé reste ${JOURS_DE_CORBEILLE} jours dans la corbeille, puis il est effacé avec ses données. Un compte effacé l’est avec ses projets au plus tard ${JOURS_DE_CORBEILLE} jours après, sauf ce que la loi nous oblige à garder (factures).`,
      ] },
      { titre: '7. Contrôle', paragraphes: [
        `Sur demande à ${CONTACT}, nous vous donnons les informations qui montrent que nous respectons cet accord, et répondons à un audit raisonnable, prévenu 30 jours à l’avance, à vos frais.`,
      ] },
    ],
  },
  en: {
    titre: 'Data processing agreement (GDPR, Article 28)',
    version: 'Version of 1 December 2026',
    sections: [
      { titre: '1. The parties and the purpose', paragraphes: [
        'This agreement binds you, the owner of a vavi account, controller of the data your apps collect, and Antoine Cirier, French sole trader, who provides vavi (see /mentions-legales), processor. It is part of the terms (/cgv) and applies from account creation, with no further signature. On request to ' + CONTACT + ', we send you a signed copy.',
        'Its purpose: hosting your apps, their database and their files, sending the e-mails and text messages they trigger, and running their functions (payments, forms, agents), for as long as your account exists.',
      ] },
      { titre: '2. The data and the people', liste: [
        'The people: the visitors, users, customers and contacts of your apps.',
        'The data: what your apps declare and collect (for example name, e-mail address, phone, orders, messages, uploaded files). You choose which; vavi does not.',
        'You only entrust sensitive data (health, opinions, children’s data…) to vavi if you are allowed to and you inform the people.',
      ] },
      { titre: '3. What vavi commits to', liste: [
        'Process the data only to run your apps, on your instructions, which are what your apps declare and what you do in the console. If an instruction seems contrary to the GDPR, we tell you.',
        'Never sell, rent or use it for our own purposes, nor to train an AI model.',
        'Let only the people who need it for the service read it, bound by confidentiality.',
        'Protect it: a separate database (schema) per project, access rules that decide row by row, encrypted traffic (HTTPS) and secret keys, no secret key sent to the browser, a sign-in log.',
        'Help you answer people who exercise their rights (access, correction, erasure, portability): the data of each table can be read and exported from the console.',
        'Notify you of a data breach within 48 hours of finding it, with what we know, so you can notify the CNIL within 72 hours if required.',
        'Help you, on request, with an impact assessment or a question from the CNIL.',
      ] },
      { titre: '4. vavi’s sub-processors', paragraphes: [
        'You authorise vavi to use these providers, bound by contract to the same obligations:',
      ], liste: [
        'OVH SAS: hosting of the apps, server in France.',
        'Fly.io, Inc.: backup server during the change of host, servers in Paris.',
        'Supabase, Inc.: database, Europe region.',
        'Tigris (file storage of Fly.io): built files.',
        'Resend: sending the platform’s e-mails.',
        'Stripe: payments, when your app sells or you take a plan.',
        'The accounts you connect yourself (your Stripe, your e-mail or text provider, Google, your AI key…) are your own providers, under your contract with them, not sub-processors of vavi.',
        'We notify you by e-mail at least 30 days before adding or replacing a sub-processor. You can object and, failing agreement, close your account after exporting your projects.',
      ] },
      { titre: '5. Outside the European Union', paragraphes: [
        'The data is stored in Europe. Some providers are US companies that may access it for support or security; these transfers are covered by the European Commission’s standard contractual clauses or the EU-US Data Privacy Framework.',
      ] },
      { titre: '6. At the end', paragraphes: [
        `You can export the code, database and data of each project at any time (Export button). A deleted project stays ${JOURS_DE_CORBEILLE} days in the bin, then it is erased with its data. A deleted account is erased with its projects at most ${JOURS_DE_CORBEILLE} days later, except what the law requires us to keep (invoices).`,
      ] },
      { titre: '7. Audit', paragraphes: [
        `On request to ${CONTACT}, we give you the information showing that we comply with this agreement, and accept a reasonable audit, notified 30 days in advance, at your cost.`,
      ] },
    ],
  },
};
