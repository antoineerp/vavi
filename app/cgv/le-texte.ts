/**
 * Les conditions générales d'utilisation et de vente de vavi (la plateforme), écrites le 29/11/2026 à la demande d'Antoine :
 * un commentaire public relevait qu'aucun cadre ne disait les recours en cas de panne, de perte de données ou d'erreur
 * d'encaissement. Les chiffres viennent du code qui les applique (offres, grâce, engagement, corbeille), jamais recopiés.
 * Un changement de ce texte change sa date (`version`).
 */
import type { Politique } from '@/app/confidentialite/le-texte';
import { JOURS_DE_GRACE, MOIS_D_ENGAGEMENT } from '@/lib/abonnements/les-offres';
import { JOURS_DE_CORBEILLE } from '@/lib/projets/la-corbeille';

const CONTACT = 'info@vavi.dev';

export const CONDITIONS: Readonly<Record<'fr' | 'en', Politique>> = {
  fr: {
    titre: 'Conditions générales d’utilisation et de vente',
    version: 'Version du 29 novembre 2026',
    sections: [
      { titre: '1. Qui fournit le service', paragraphes: [
        `vavi est fourni par Antoine Cirier, entrepreneur individuel (identité, SIRET et adresse dans les mentions légales, /mentions-legales). Contact : ${CONTACT}.`,
        'Ces conditions s’appliquent à toute personne qui crée un compte sur vavi (« vous »). Créer un compte, ou souscrire une offre, vaut acceptation de ces conditions, de la politique de confidentialité (/confidentialite) et de l’accord de sous-traitance des données (/sous-traitance).',
      ] },
      { titre: '2. Ce que fait vavi', paragraphes: [
        'vavi est une plateforme qui héberge et fait fonctionner les sites et applications que vous construisez avec Claude, l’assistant d’Anthropic, branché à vavi comme connecteur. vavi fournit la base de données de chaque projet, ses règles d’accès, l’aperçu, la publication, l’hébergement, la console et les fonctions déclarées (paiements, courriels, agents…).',
        'Claude est un service d’Anthropic, distinct de vavi : son accès, son abonnement et ses conditions sont les vôtres auprès d’Anthropic. vavi ne génère aucun contenu à votre place et ne lit pas vos conversations avec Claude.',
      ] },
      { titre: '3. Essai gratuit et offres payantes', liste: [
        'Sans offre, vous construisez vos projets et voyez leur aperçu. Une fois par compte, un premier projet peut être mis en ligne gratuitement sur l’adresse vavi pendant 30 jours à compter de sa publication ; au terme, il se met en pause, sans que rien ne soit effacé, jusqu’au choix d’une offre. Cet essai n’engage à rien et ne demande aucune carte bancaire.',
        'Au-delà de cet essai, publier exige une offre payante. Les offres, ce qu’elles comprennent et leurs prix sont ceux affichés sur www.vavi.dev et sur la page de paiement au moment où vous souscrivez.',
        `Une offre engage pour ${MOIS_D_ENGAGEMENT} mois, payés chaque mois par carte via Stripe. Elle se renouvelle ensuite tacitement, et vous l’arrêtez quand vous voulez, à la fin du mois payé. Pendant l’engagement, une résiliation prend effet à son terme.`,
        `Si un paiement échoue, vos sites restent en ligne ${JOURS_DE_GRACE} jours ; ensuite ils se mettent en pause, sans que rien ne soit effacé, jusqu’au règlement.`,
        'Une facture est émise pour chaque paiement, dans « Mon compte ».',
      ] },
      { titre: '4. Si vous êtes un consommateur', paragraphes: [
        'Vous disposez d’un droit de rétractation de 14 jours à compter de la souscription, en écrivant à ' + CONTACT + '. Si vous avez demandé que le service commence avant la fin de ce délai (en publiant un projet), vous payez la part du service déjà fournie. Avant chaque renouvellement d’une période d’engagement, nous vous prévenons par courriel de votre faculté de ne pas reconduire.',
        'En cas de litige, vous pouvez recourir gratuitement à un médiateur de la consommation ; son nom et ses coordonnées seront indiqués ici dès sa désignation. Vous pouvez aussi saisir les tribunaux compétents.',
      ] },
      { titre: '5. Vos projets vous appartiennent', liste: [
        'Le code, les textes, les images et les données de vos projets sont à vous. Vous nous accordez seulement le droit de les héberger, de les reproduire et de les servir, le temps nécessaire au service.',
        'À tout moment, avec ou sans offre, vous exportez le code et les données de chaque projet (une archive avec une base PostgreSQL standard) pour les héberger ailleurs.',
        `Un projet supprimé va à la corbeille : il se restaure pendant ${JOURS_DE_CORBEILLE} jours, puis il est effacé pour de bon.`,
      ] },
      { titre: '6. Vos responsabilités', liste: [
        'Le contenu de vos sites, leurs prix, leurs calculs de TVA, leurs courriels et leurs mentions légales relèvent de vous, même lorsque Claude les a écrits. Relisez et essayez vos parcours (commande, paiement, courriels) avant de les ouvrir au public.',
        'Pour les données que vos visiteurs et vos clients saisissent dans vos applications, vous êtes responsable du traitement et vavi votre sous-traitant (voir /sous-traitance).',
        'Les comptes que vous branchez (Stripe, fournisseur de courriels, Twilio, Google, clé d’IA…) sont les vôtres, à vos conditions et à vos frais auprès de chaque fournisseur. vavi garde leurs clés chiffrées et ne les montre jamais.',
        'Il est interdit d’utiliser vavi pour un contenu illicite, trompeur ou portant atteinte aux droits d’autrui, pour envoyer des messages non sollicités, ou pour attaquer la plateforme ou d’autres personnes. Un tel usage peut entraîner la mise en pause du projet, après vous avoir prévenu sauf urgence.',
      ] },
      { titre: '7. Disponibilité, sauvegardes et responsabilité de vavi', liste: [
        'Nous faisons tout notre possible pour que le service soit disponible, sûr et sans perte de données : hébergement en Europe, accès chiffré, règles d’accès posées par la base, versions gardées de chaque projet. Il s’agit d’une obligation de moyens : des interruptions peuvent survenir, notamment pour maintenance, et nous les annonçons quand elles sont prévues.',
        'Si vous êtes un professionnel, la responsabilité de vavi est limitée aux dommages directs et prouvés, et plafonnée aux sommes que vous nous avez payées pendant les 12 mois qui précèdent le fait en cause. vavi ne répond pas des pertes indirectes (chiffre d’affaires, clientèle, données que vous n’avez pas exportées), ni des services tiers (Anthropic, Stripe, fournisseurs que vous branchez).',
        'Si vous êtes un consommateur, ces limites ne s’appliquent pas au-delà de ce que la loi permet.',
      ] },
      { titre: '8. Changements, durée et fin', liste: [
        'Nous pouvons faire évoluer vavi et ces conditions. Un changement important vous est annoncé par courriel au moins 30 jours avant de s’appliquer ; un changement de prix ne s’applique pas à la période d’engagement en cours.',
        'Vous pouvez effacer votre compte à tout moment depuis « Mon compte » ; une offre en cours d’engagement reste due jusqu’à son terme. Pensez à exporter vos projets avant.',
        'Nous pouvons fermer un compte qui enfreint gravement ces conditions, après vous avoir prévenu et laissé le temps d’exporter vos projets, sauf urgence ou obligation légale.',
      ] },
      { titre: '9. Droit applicable', paragraphes: [
        'Ces conditions sont soumises au droit français. Entre professionnels, tout litige qui n’a pas trouvé de solution amiable relève des tribunaux de Lyon. Un consommateur peut saisir le tribunal de son domicile.',
      ] },
    ],
  },
  en: {
    titre: 'Terms of use and sale',
    version: 'Version of 29 November 2026',
    sections: [
      { titre: '1. Who provides the service', paragraphes: [
        `vavi is provided by Antoine Cirier, a French sole trader (identity, SIRET and address in the legal notice, /mentions-legales). Contact: ${CONTACT}.`,
        'These terms apply to anyone who creates an account on vavi (“you”). Creating an account, or subscribing to a plan, means you accept these terms, the privacy policy (/confidentialite) and the data processing agreement (/sous-traitance).',
      ] },
      { titre: '2. What vavi does', paragraphes: [
        'vavi is a platform that hosts and runs the sites and apps you build with Claude, Anthropic’s assistant, connected to vavi as a connector. vavi provides each project’s database, its access rules, the preview, publishing, hosting, the console and the declared features (payments, e-mails, agents…).',
        'Claude is a service of Anthropic, separate from vavi: your access, subscription and terms are yours with Anthropic. vavi generates no content for you and does not read your conversations with Claude.',
      ] },
      { titre: '3. Free trial and paid plans', liste: [
        'Without a plan, you build your projects and see their preview, without publishing them to the public.',
        'Publishing requires a paid plan. The plans, what they include and their prices are those shown on www.vavi.dev and on the payment page when you subscribe.',
        `A plan commits you for ${MOIS_D_ENGAGEMENT} months, paid monthly by card through Stripe. It then renews tacitly, and you stop it whenever you want, at the end of the paid month. During the commitment, a cancellation takes effect at its end.`,
        `If a payment fails, your sites stay online for ${JOURS_DE_GRACE} days; then they are paused, with nothing erased, until payment.`,
        'An invoice is issued for each payment, in “My account”.',
      ] },
      { titre: '4. If you are a consumer', paragraphes: [
        'You have a 14-day right of withdrawal from subscription, by writing to ' + CONTACT + '. If you asked for the service to start before the end of that period (by publishing a project), you pay for the part of the service already provided. Before each renewal of a commitment period, we remind you by e-mail that you may choose not to renew.',
        'In case of dispute, you may use a consumer mediator free of charge; their name and details will be given here as soon as they are appointed. You may also go to the competent courts.',
      ] },
      { titre: '5. Your projects belong to you', liste: [
        'The code, texts, images and data of your projects are yours. You only grant us the right to host, reproduce and serve them, for as long as the service requires.',
        'At any time, with or without a plan, you export each project’s code and data (an archive with a standard PostgreSQL database) to host them elsewhere.',
        `A deleted project goes to the bin: it can be restored for ${JOURS_DE_CORBEILLE} days, then it is erased for good.`,
      ] },
      { titre: '6. Your responsibilities', liste: [
        'The content of your sites, their prices, their VAT calculations, their e-mails and their legal notices are yours, even when Claude wrote them. Read and try your journeys (order, payment, e-mails) before opening them to the public.',
        'For the data your visitors and customers enter in your apps, you are the controller and vavi your processor (see /sous-traitance).',
        'The accounts you connect (Stripe, e-mail provider, Twilio, Google, AI key…) are yours, on each provider’s terms and at your cost. vavi keeps their keys encrypted and never shows them.',
        'You may not use vavi for unlawful or misleading content or content that infringes the rights of others, to send unsolicited messages, or to attack the platform or other people. Such use may lead to the project being paused, after notice except in an emergency.',
      ] },
      { titre: '7. Availability, backups and vavi’s liability', liste: [
        'We do our best for the service to be available, secure and free of data loss: hosting in Europe, encrypted access, access rules enforced by the database, kept versions of each project. This is a best-efforts obligation: interruptions may occur, in particular for maintenance, and we announce them when they are planned.',
        'If you are a business, vavi’s liability is limited to direct and proven damage, and capped at the amounts you paid us during the 12 months before the event. vavi is not liable for indirect losses (revenue, customers, data you did not export), nor for third-party services (Anthropic, Stripe, providers you connect).',
        'If you are a consumer, these limits do not apply beyond what the law allows.',
      ] },
      { titre: '8. Changes, duration and end', liste: [
        'We may change vavi and these terms. A significant change is announced to you by e-mail at least 30 days before it applies; a price change does not apply to the current commitment period.',
        'You may erase your account at any time from “My account”; a plan still under commitment remains due until its end. Remember to export your projects first.',
        'We may close an account that seriously breaches these terms, after notice and time to export your projects, except in an emergency or legal obligation.',
      ] },
      { titre: '9. Governing law', paragraphes: [
        'These terms are governed by French law. Between businesses, any dispute not settled amicably falls under the courts of Lyon. A consumer may go to the court of their home.',
      ] },
    ],
  },
};
