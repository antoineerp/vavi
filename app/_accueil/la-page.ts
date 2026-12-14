/**
 * LA PAGE D'ACCUEIL PUBLIQUE de vavi (vavi.dev), refaite le 03/12 après le retour d'un freelance (« trop de texte »,
 * « vous parlez de sécurité sans montrer comment ») : peu de mots, la démo, le SQL réellement généré
 * (`le-sql-montre.ts`, tenu par le test). Elle ne promet rien que
 * vavi ne fasse déjà : le domaine à soi est marqué « bientôt ». Les trous `__…__` sont remplis par `laPageDAccueil`.
 */
import { adresseDeLaPlateforme, adresseMcp, lienDInstallation } from '@/lib/mcp/l-adresse';
import { leScriptVersClaude } from '@/app/_partage/le-navigateur-integre';
import { EN, NEUTRES } from './en-anglais';
import { lesPrixDeLAccueil } from './les-prix';
import { SQL_EN_HTML } from './le-sql-montre';
import { lesSitesMontres } from './les-sites-montres';
import { GRILLE_DU_CODE, type Grille, type Reduction } from '@/lib/abonnements/les-offres';

const GABARIT = String.raw`<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>vavi : le site que Claude écrit, en ligne et tenu</title>
<meta name="description" content="Claude écrit votre site ou votre app. vavi l'héberge en Europe avec la base de données, les comptes, la réservation et le paiement, et montre comment c'est sécurisé.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="/icone/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/icone/favicon-32.png" type="image/png" sizes="32x32">
<link rel="apple-touch-icon" href="/icone/apple-touch-icon.png">
<link rel="canonical" href="__CONSOLE__/__LANGUE__">
<link rel="alternate" hreflang="fr" href="__CONSOLE__/fr">
<link rel="alternate" hreflang="en" href="__CONSOLE__/en">
<link rel="alternate" hreflang="x-default" href="__CONSOLE__/">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap">
<style>
/* Mise en page : une colonne nette, des preuves (la démo, le SQL, les commandes) plutôt que des promesses ; la sécurité sur une bande sombre, comme un éditeur. */
:root{
  --fond:#ffffff; --fond-2:#f3f4f7; --carte:#ffffff; --encre:#111c2e; --douce:#5b6576; --trait:#e4e7ec;
  --accent:#e4572e; --accent-fonce:#c9461f; --sur-accent:#ffffff; --jaune:#f6d94a; --code:#f3f4f6;
  --nuit:#0f1c36; --nuit-2:#18284a; --nuit-trait:#26375a; --nuit-texte:#e6ebf2; --nuit-douce:#9aa7bd;
  --mot:#7cc4ff; --chaine:#f2c879; --nom:#9be7b4;
  --ombre:0 1px 2px rgba(14,23,38,.06),0 12px 32px rgba(14,23,38,.10);
  --f-titre:"Geist","Helvetica Neue",Arial,sans-serif;
  --f-texte:"Geist",system-ui,-apple-system,"Segoe UI",sans-serif;
  --f-mono:"Geist Mono",ui-monospace,Menlo,Consolas,monospace;
}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){
  --fond:#0b1018; --fond-2:#0f151f; --carte:#121a26; --encre:#e8edf3; --douce:#97a3b4; --trait:#222c3a;
  --accent:#f0764f; --accent-fonce:#e4572e; --sur-accent:#ffffff; --jaune:#e8c93a; --code:#18212e;
  --nuit:#070b12; --nuit-2:#0d1420; --nuit-trait:#1c2636; --ombre:0 1px 2px rgba(0,0,0,.4),0 12px 32px rgba(0,0,0,.5); color-scheme:dark}}
:root[data-theme="dark"]{
  --fond:#0b1018; --fond-2:#0f151f; --carte:#121a26; --encre:#e8edf3; --douce:#97a3b4; --trait:#222c3a;
  --accent:#f0764f; --accent-fonce:#e4572e; --sur-accent:#ffffff; --jaune:#e8c93a; --code:#18212e;
  --nuit:#070b12; --nuit-2:#0d1420; --nuit-trait:#1c2636; --ombre:0 1px 2px rgba(0,0,0,.4),0 12px 32px rgba(0,0,0,.5); color-scheme:dark}

*{box-sizing:border-box}
body{margin:0;background:var(--fond);color:var(--encre);font:400 17px/1.6 var(--f-texte);-webkit-font-smoothing:antialiased}
.enveloppe{max-width:1120px;margin:0 auto;padding-left:max(20px,env(safe-area-inset-left,0px));padding-right:max(20px,env(safe-area-inset-right,0px))}
h1,h2,h3{font-family:var(--f-titre);text-wrap:balance;margin:0;line-height:1.08}
h2{font-size:clamp(1.75rem,3.4vw,2.5rem);font-weight:700;letter-spacing:-.03em}
h3{font-size:1.05rem;font-weight:600;letter-spacing:-.01em}
p{margin:0}
a{color:inherit}
:focus-visible{outline:2px solid var(--accent);outline-offset:3px;border-radius:6px}
section{padding-block:6rem}
.repere{font:500 .78rem var(--f-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--accent);margin-bottom:.9rem;display:block}
.chapeau{color:var(--douce);max-width:58ch;margin-top:1rem;font-size:1.06rem}
code,kbd{font:.86em var(--f-mono);background:var(--code);padding:.1rem .4rem;border-radius:5px}

.entete{position:sticky;top:env(safe-area-inset-top,0px);z-index:5;background:color-mix(in srgb,var(--fond) 88%,transparent);backdrop-filter:saturate(1.4) blur(10px);border-bottom:1px solid var(--trait)}
body::before{content:"";position:fixed;inset:0 0 auto;height:env(safe-area-inset-top,0px);z-index:10;background:var(--fond)}
.entete .enveloppe{display:flex;align-items:center;gap:1.6rem;padding-block:.8rem}
.logo{display:flex;align-items:center;gap:.45rem;text-decoration:none;font:700 1.3rem var(--f-titre);letter-spacing:-.02em}
.logo svg{width:26px;height:26px}
.nav{display:flex;gap:1.6rem;margin-left:auto;font-size:.92rem;color:var(--douce)}
.nav a{text-decoration:none}
.nav a:hover{color:var(--encre)}
.langue{font:.82rem var(--f-mono);color:var(--douce);text-decoration:none;white-space:nowrap}
.entete .bouton{padding:.45rem .85rem;font-size:.9rem}
@media (max-width:860px){.nav{display:none}.langue{margin-left:auto}}

.bouton{display:inline-flex;align-items:center;gap:.5rem;padding:.75rem 1.15rem;border-radius:9px;font:500 .98rem var(--f-texte);text-decoration:none;border:1px solid var(--trait);background:var(--carte);color:var(--encre);transition:border-color .15s,background .15s}
.bouton:hover{border-color:var(--douce)}
.bouton.plein{background:var(--encre);color:var(--fond);border-color:var(--encre)}
.bouton.plein:hover{background:color-mix(in srgb,var(--encre) 86%,var(--fond))}
.actions{display:flex;gap:.7rem;flex-wrap:wrap}

.ouverture{padding-block:5rem 0;background:linear-gradient(var(--fond),var(--fond-2))}
.ouverture .enveloppe{display:grid;gap:1.5rem}
.ouverture h1{font-size:clamp(2.5rem,6vw,4.4rem);font-weight:700;letter-spacing:-.045em;max-width:15ch}
.ouverture h1 span{color:var(--accent)}
.ouverture .chapeau{font-size:1.2rem;margin-top:0;max-width:52ch}
.fenetre{margin:2.5rem 0 0;border:1px solid var(--trait);border-bottom:0;border-radius:14px 14px 0 0;background:var(--carte);box-shadow:var(--ombre);overflow:hidden}
.fenetre .barre{display:flex;gap:6px;align-items:center;padding:.7rem .9rem;border-bottom:1px solid var(--trait);font:.75rem var(--f-mono);color:var(--douce)}
.fenetre .barre i{width:10px;height:10px;border-radius:50%;background:var(--trait);display:inline-block}
.fenetre .barre span{margin-left:.6rem}
.fenetre video{display:block;width:100%;height:auto;max-width:100%;background:var(--code)}
.preuves{border-top:1px solid var(--trait);border-bottom:1px solid var(--trait);background:var(--fond)}
.preuves ul{list-style:none;margin-block:0;padding-block:1.1rem;display:flex;flex-wrap:wrap;gap:.6rem 2.2rem;font:.82rem var(--f-mono);color:var(--douce)}
.preuves li::before{content:"✓ ";color:var(--accent)}

.trois{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1px;margin-top:2.5rem;background:var(--trait);border:1px solid var(--trait);border-radius:14px;overflow:hidden}
.trois>div{display:grid;gap:.6rem;align-content:start;min-width:0;background:var(--carte);padding:1.8rem}
.trois p{color:var(--douce);font-size:.98rem}
.trois .chiffre{font:500 .8rem var(--f-mono);color:var(--accent)}

.sites{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1.4rem;margin-top:2.5rem}
.site{display:grid;gap:.6rem;min-width:0;text-decoration:none}
.site img{width:100%;height:auto;border:1px solid var(--trait);border-radius:12px;box-shadow:var(--ombre)}
.site span{color:var(--douce);font-size:.92rem}

.securite{background:var(--nuit);color:var(--nuit-texte)}
.securite .repere{color:var(--nom)}
.securite .chapeau,.securite .faits p{color:var(--nuit-douce)}
.securite code{background:var(--nuit-2);color:var(--nuit-texte)}
.secu{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:3rem;margin-top:3rem;align-items:start}
.faits{display:grid;gap:1.6rem}
.faits>div{display:grid;gap:.35rem;padding-left:1rem;border-left:1px solid var(--nuit-trait)}
.faits p{font-size:.96rem}
.editeur{margin:0;border:1px solid var(--nuit-trait);border-radius:12px;background:var(--nuit-2);overflow:hidden;min-width:0;position:sticky;top:5rem}
.editeur .barre{display:flex;align-items:center;gap:6px;padding:.65rem .9rem;border-bottom:1px solid var(--nuit-trait);font:.75rem var(--f-mono);color:var(--nuit-douce)}
.editeur .barre i{width:10px;height:10px;border-radius:50%;background:var(--nuit-trait);display:inline-block}
.editeur .barre span{margin-left:.6rem}
.editeur pre{margin:0;padding:1rem 1.1rem 1.2rem 0;overflow-x:auto;font:400 .78rem/1.75 var(--f-mono);color:var(--nuit-texte);counter-reset:l}
.editeur pre>span{display:block;padding-left:3.2rem;position:relative;white-space:pre}
.editeur pre>span::before{counter-increment:l;content:counter(l);position:absolute;left:0;width:2.3rem;text-align:right;color:var(--nuit-douce);opacity:.55}
.editeur .m{color:var(--mot)}
.editeur .s{color:var(--chaine)}
.editeur .c{color:var(--nuit-douce)}
.editeur figcaption{padding:.8rem 1.1rem;border-top:1px solid var(--nuit-trait);font-size:.82rem;color:var(--nuit-douce)}

.etapes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2.5rem;margin-top:2.5rem}
.etapes>div{display:grid;gap:.7rem;align-content:start;min-width:0}
.etapes .num{font:500 .8rem var(--f-mono);color:var(--accent)}
.etapes p{color:var(--douce);font-size:.98rem}
.copie{display:flex;gap:.5rem;align-items:center;flex-wrap:wrap}
.copie code{padding:.45rem .6rem;word-break:break-all}
.copie button{font:500 .82rem var(--f-texte);padding:.4rem .7rem;border-radius:7px;border:1px solid var(--trait);background:var(--carte);color:var(--encre);cursor:pointer}
details.plus{margin-top:2.5rem;border-top:1px solid var(--trait);padding-top:1.2rem}
details.plus summary{cursor:pointer;font-weight:500}
details.plus>div{display:grid;gap:.8rem;margin-top:1rem;color:var(--douce);max-width:70ch}

.tarifs{background:var(--fond-2);border-top:1px solid var(--trait);border-bottom:1px solid var(--trait)}
.bandeau-promo{margin-top:1.5rem;padding:.8rem 1rem;border-radius:10px;background:var(--carte);border:1px solid var(--trait)}
.offres{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:.9rem;margin-top:2.5rem}
.offre{border:1px solid var(--trait);border-radius:12px;padding:1.3rem;display:grid;gap:.6rem;background:var(--carte);align-content:start;min-width:0}
.offre.vedette{border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 18%,transparent)}
.offre h3{font-size:.95rem}
.offre .prix{font:700 1.7rem var(--f-titre);letter-spacing:-.03em;font-variant-numeric:tabular-nums}
.offre .prix small{font:400 .82rem var(--f-texte);color:var(--douce);letter-spacing:0}
.offre .promo{color:var(--accent);font-size:.82rem;font-weight:600}
.offre ul{margin:0;padding:0;list-style:none;color:var(--douce);font-size:.88rem;display:grid;gap:.35rem}
.offre li::before{content:"✓ ";color:var(--accent)}
.en-plus{margin-top:1.4rem;color:var(--douce);font-size:.9rem;max-width:80ch}

.questions{display:grid;margin-top:2rem;max-width:75ch;border-top:1px solid var(--trait)}
.questions details{border-bottom:1px solid var(--trait);padding-block:1rem}
.questions summary{cursor:pointer;font-weight:500}
.questions p{color:var(--douce);margin-top:.6rem}

.fin{display:flex;gap:1rem;flex-wrap:wrap;margin-top:2.5rem}

.pied{border-top:1px solid var(--trait)}
.pied .enveloppe{padding-block:2rem;color:var(--douce);font-size:.86rem;display:flex;gap:1.5rem;flex-wrap:wrap;justify-content:space-between}
.pied nav{display:flex;gap:1.2rem;flex-wrap:wrap}
.pied a{text-decoration:none}

@media (max-width:1000px){.offres{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:860px){.trois,.etapes,.sites,.secu{grid-template-columns:1fr}.editeur{position:static}section{padding-block:4.5rem}}
@media (max-width:480px){.offres{grid-template-columns:1fr}}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
/* La même famille que la console (Antoine, 03/12 : « cette cohérence graphique et le même esprit ») : la barre du haut en
   bleu nuit comme la colonne de la console, une seule couleur d'action (orange), des cartes blanches sur fond gris clair,
   des repères en phrases et non en capitales de chasse fixe. */
.entete{background:var(--nuit);border-bottom:0;backdrop-filter:none;color:#fff}
body::before{background:var(--nuit)}
.entete .logo{color:#fff}
.nav,.langue{color:#c9d2e0}
.nav a:hover,.langue:hover{color:#fff}
.entete .bouton{background:var(--accent);border-color:var(--accent);color:var(--sur-accent);font-weight:600}
.entete .bouton:hover{background:var(--accent-fonce);border-color:var(--accent-fonce)}
.bouton{border-radius:8px}
.bouton.plein{background:var(--accent);border-color:var(--accent);color:var(--sur-accent);font-weight:600}
.bouton.plein:hover{background:var(--accent-fonce);border-color:var(--accent-fonce)}
.repere{font:600 .88rem var(--f-texte);letter-spacing:0;text-transform:none}
.preuves ul{font:500 .88rem var(--f-texte)}
.trois .chiffre,.etapes .num{font:600 .85rem var(--f-texte)}
.ouverture{background:var(--fond)}
.ouverture h1{color:var(--encre)}
#freelances,.tarifs{background:var(--fond-2)}
.trois{gap:1rem;background:none;border:0;border-radius:0;overflow:visible}
.trois>div{border:1px solid var(--trait);border-radius:12px;box-shadow:0 1px 2px rgba(16,24,40,.05)}
.offre{box-shadow:0 1px 2px rgba(16,24,40,.05)}
.offre.vedette{border-color:var(--nuit);box-shadow:0 0 0 1px var(--nuit)}
.securite .repere{color:#f6a98d}
.repere{color:#2c4f8f}
.langue{font:500 .88rem var(--f-texte)}
.sous-entete{background:var(--carte);border-bottom:1px solid var(--trait);color:var(--encre)}
.sous-entete .enveloppe{display:flex;gap:2rem;overflow-x:auto}
.sous-entete a{display:block;padding:.85rem 0;font-weight:500;font-size:.95rem;text-decoration:none;color:var(--encre);border-bottom:3px solid transparent;white-space:nowrap}
.sous-entete a:hover{color:var(--accent);border-bottom-color:var(--accent)}
.entete .enveloppe{justify-content:flex-start}
.entete .langue{margin-left:auto}
.preuves ul{gap:.5rem}
.preuves li{padding:.35rem .8rem;border-radius:999px;background:#eaf1fb;color:#1e3f75;font-size:.85rem}
.preuves li::before{color:#1e3f75}
.trois h3,.offre h3,.etapes h3,.faits h3{text-transform:uppercase;letter-spacing:.02em;font-size:1rem;font-weight:650}
.offre h3{font-size:.9rem}
.console-exemple{margin:2.5rem 0 0;border:1px solid var(--trait);border-radius:12px;overflow:hidden;background:var(--carte);box-shadow:0 1px 2px rgba(16,24,40,.05),0 16px 40px -20px rgba(16,24,40,.25)}
.console-exemple .barre{display:flex;gap:6px;align-items:center;padding:.6rem .9rem;border-bottom:1px solid var(--trait);font:.75rem var(--f-mono);color:var(--douce)}
.console-exemple .barre i{width:10px;height:10px;border-radius:50%;background:var(--trait);display:inline-block}
.console-exemple .barre span{margin-left:.6rem}
.console-exemple img{display:block;width:100%;height:auto}
.console-exemple figcaption{padding:.7rem 1rem;border-top:1px solid var(--trait);font-size:.85rem;color:var(--douce)}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]) .preuves li{background:#1a2740;color:#c7d6f2}}
:root[data-theme="dark"] .preuves li{background:#1a2740;color:#c7d6f2}
.pied{background:var(--nuit);border-top:0}
.pied .enveloppe,.pied a{color:#c9d2e0}
.pied a:hover{color:#fff}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]) .repere{color:#8fb0e8}}
:root[data-theme="dark"] .repere{color:#8fb0e8}
</style>
</head>
<body>
<header class="entete">
  <div class="enveloppe">
    <a class="logo" href="#haut" aria-label="vavi, accueil">
      <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="6" y="12" width="20" height="18" rx="5" fill="var(--jaune)"/><path d="M12 12V5M20 12V5M26 21h8"/>
      </svg>
      vavi
    </a>
    __AUTRE_LANGUE__
    <a class="bouton" href="__CONSOLE__/projets">Ma console</a>
  </div>
  <nav class="sous-entete" aria-label="Sections">
    <div class="enveloppe">
      <a href="#freelances">Freelances</a>
      <a href="#developpeurs">Développeurs</a>
      <a href="#securite">Sécurité</a>
      <a href="#etapes">Comment ça marche</a>
      <a href="#prix">Prix</a>
    </div>
  </nav>
</header>
<main id="haut">
<div class="ouverture">
  <div class="enveloppe">
    <h1>Ce que Claude construit, <span>en ligne et tenu</span>.</h1>
    <p class="chapeau">vavi ajoute à Claude ce qui manque pour la production : l'hébergement en Europe, la base de données, les comptes, les paiements et une console pour votre client. Claude reste celui qui écrit.</p>
    <div class="actions">
      <a class="bouton plein" href="__CONSOLE__/connexion?suite=%2Fcommencer">Créer mon compte gratuit</a>
      <a class="bouton" href="__LIEN_D_INSTALLATION__" target="_blank" rel="noopener">Ajouter vavi à Claude</a>
    </div>
    <p style="margin-top:.8rem;color:var(--douce);font-size:.92rem">Essai sans carte bancaire : un premier projet en ligne 30 jours, son code et ses données exportables.</p>
    <figure class="fenetre">
      <div class="barre" aria-hidden="true"><i></i><i></i><i></i><span>claude.ai</span></div>
      <video controls preload="metadata" playsinline width="1280" height="720" poster="__IMAGES__/demo-affiche.jpg" aria-label="Démonstration de vavi : brancher vavi à Claude, Claude construit l'app, puis la console vavi">
        <source src="__IMAGES__/demo.mp4" type="video/mp4">
      </video>
    </figure>
  </div>
</div>
<div class="preuves">
  <ul class="enveloppe" aria-label="En bref">
    <li>Hébergé en Europe</li>
    <li>PostgreSQL, accès par ligne</li>
    <li>Paiements Stripe</li>
    <li>Code et données exportables</li>
    <li>Démo d’une minute, sous-titrée</li>
  </ul>
</div>
__SITES__
<section id="freelances" aria-labelledby="t-freelances">
  <div class="enveloppe">
    <span class="repere">Freelances et agences</span>
    <h2 id="t-freelances">Livrez à vos clients ce que Claude a construit</h2>
    <p class="chapeau">Claude écrit très bien le site, la réservation ou l'espace client. Ce qu'il n'a pas, c'est un serveur qui garde tout cela en marche une fois la conversation fermée. C'est ce que vavi ajoute.</p>
    <div class="trois">
      <div><h3>Ça tourne sans la conversation</h3><p>Hébergement, base de données, comptes et versions. Les paiements confirmés par Stripe, les calendriers synchronisés, les tâches à l'heure dite : le serveur que Claude n'a pas.</p></div>
      <div><h3>Votre client modifie seul</h3><p>Il change un prix, un texte ou une photo sur son site, à l'adresse /manage. Il ne voit ni Claude ni le code.</p></div>
      <div><h3>À votre nom</h3><p>L'espace de votre client porte le nom de votre agence. L'offre Agence couvre dix projets.</p></div>
    </div>
    <figure class="console-exemple">
      <div class="barre" aria-hidden="true"><i></i><i></i><i></i><span>vavi.dev/projets</span></div>
      <img src="__CONSOLE__/accueil/console.jpg" alt="La console de vavi : vos projets, leur état, leurs visites" width="1440" height="900" loading="lazy">
      <figcaption>La console, montrée ici avec des projets d'exemple (données fictives).</figcaption>
    </figure>
  </div>
</section>
<section id="developpeurs" aria-labelledby="t-developpeurs">
  <div class="enveloppe">
    <span class="repere">Développeurs</span>
    <h2 id="t-developpeurs">Le backend se déclare, il ne s'écrit plus</h2>
    <p class="chapeau">Claude écrit déjà votre front. Avec vavi, vous déclarez les tables, les rôles et les règles ; vavi écrit la base, ses droits, les comptes et la mise en ligne, et Claude reçoit les erreurs avec leur fichier et leur ligne.</p>
    <div class="trois">
      <div><h3>PostgreSQL et RLS dérivés</h3><p>Un schéma par app, row level security forcée sur chaque table, droits tirés de la déclaration. Claude n'écrit jamais de SQL.</p></div>
      <div><h3>Comptes et rôles</h3><p>Inscription, confirmation par courriel, mot de passe oublié, invitations et rôles, sans serveur à monter.</p></div>
      <div><h3>Les règles tenues par la base</h3><p>Créneaux qui se chevauchent, valeurs uniques, plafonds : refusés par PostgreSQL, avec une phrase lisible, sur chaque écran.</p></div>
      <div><h3>Une stack connue</h3><p>Vite, React 19, TypeScript strict, Tailwind 4, shadcn/ui. Chaque version passe tsc puis le build avant l'aperçu.</p></div>
      <div><h3>Dans Claude Code aussi</h3><p>Le connecteur suit le standard MCP avec OAuth : une commande, puis Autoriser dans le navigateur.</p></div>
      <div><h3>Les limites, franchement</h3><p>Pas encore de dépôt git : le code change par Claude, versionné dans la console. L'export fait tourner ailleurs les pages, et les formulaires avec votre service d'envoi ; pas les comptes ni le paiement.</p></div>
    </div>
    <div class="copie" style="margin-top:1.5rem"><code id="commande-claude-code">claude mcp add --transport http vavi https://www.vavi.dev/api/mcp</code><button type="button" data-copier="commande-claude-code">Copier</button></div>
  </div>
</section>
<section id="securite" class="securite" aria-labelledby="t-securite">
  <div class="enveloppe">
    <span class="repere">Sécurité</span>
    <h2 id="t-securite">Comment c'est sécurisé, concrètement</h2>
    <p class="chapeau">Claude ne touche ni aux droits ni aux clés. Il déclare les tables de l'app ; vavi en déduit la base et ses règles d'accès. Voici ce qui est posé, et comment le vérifier.</p>
    <div class="secu">
      <div class="faits">
        <div><h3>Une base par app, fermée par défaut</h3><p>PostgreSQL chez Supabase, région Europe. Chaque app a son propre schéma, qui n'est pas exposé à l'API publique. Le row level security est activé et forcé sur chaque table.</p></div>
        <div><h3>L'IA n'écrit jamais de SQL</h3><p>Les règles d'accès sont générées par vavi depuis la déclaration de l'app. Par défaut, une ligne n'est lisible que par le compte qui l'a créée. Un visiteur sans compte ne lit une table que si l'app le déclare, et seulement en lecture.</p></div>
        <div><h3>Les clés restent sur le serveur</h3><p>Clé Stripe, clé de courriel : rangées dans une table que seul le serveur peut lire. Jamais dans le code, jamais dans le navigateur. Claude peut en poser une, pas la relire.</p></div>
        <div><h3>Le paiement vient de Stripe, pas de la page</h3><p>Le prix est lu en base. Une commande n'est payée que sur le webhook signé de Stripe.</p></div>
        <div><h3>Hébergé en Europe</h3><p>Sites et apps sur un serveur OVH en France, base de données en Europe. HTTPS forcé (HSTS), aucune page affichée dans le cadre d'un autre site. À vérifier vous-même :</p><p><code>curl -I https://www.vavi.dev</code></p></div>
      </div>
      <figure class="editeur">
        <div class="barre" aria-hidden="true"><i></i><i></i><i></i><span>notes.sql</span></div>
<pre>__SQL_DE_L_EXEMPLE__</pre>
        <figcaption>Le SQL que vavi génère, tel quel, pour la table des notes d'une app de notes de frais. Chaque modification de vavi rejoue ces règles sur un vrai PostgreSQL avant de partir en ligne.</figcaption>
      </figure>
    </div>
  </div>
</section>
<section id="etapes" aria-labelledby="t-etapes">
  <div class="enveloppe">
    <span class="repere">Comment ça marche</span>
    <h2 id="t-etapes">Deux minutes pour brancher, puis vous parlez à Claude</h2>
    <div class="etapes">
      <div>
        <span class="num">Étape 1</span>
        <h3>Ajoutez vavi à Claude</h3>
        <p>Un bouton, puis Autoriser. Un compte Claude gratuit suffit : il permet un connecteur personnalisé.</p>
        <a class="bouton plein" href="__LIEN_D_INSTALLATION__" target="_blank" rel="noopener">Ajouter vavi à Claude</a>
        <p>Le bouton ne s'ouvre pas ? Dans Claude.ai, Réglages, Connecteurs, Ajouter un connecteur personnalisé, avec cette adresse :</p>
        <div class="copie"><code id="adresse-mcp">__ADRESSE_MCP__</code><button type="button" data-copier="adresse-mcp">Copier</button></div>
      </div>
      <div>
        <span class="num">Étape 2</span>
        <h3>Décrivez le site</h3>
        <p>Dans une nouvelle conversation, activez vavi dans le menu des outils, puis collez ce message et complétez-le :</p>
        <div class="copie"><code id="premier-message">__PREMIER_MESSAGE__…</code><button type="button" data-copier="premier-message" data-texte="__PREMIER_MESSAGE__">Copier</button></div>
        <p>Claude construit le site et l'essaie avant de vous le montrer. L'aperçu s'affiche à côté.</p>
      </div>
      <div>
        <span class="num">Étape 3</span>
        <h3>Publiez</h3>
        <p>Dans votre console, sur une adresse vavi. Vous seul pouvez publier : une version qui ne se construit pas ne part jamais en ligne.</p>
      </div>
    </div>
    <details class="plus">
      <summary>Pour aller plus loin, ou si vous êtes bloqué</summary>
      <div>
        <p>Pour ne plus écrire « Avec vavi » à chaque fois, collez une fois cette phrase dans Claude.ai, Réglages, Préférences personnelles :</p>
        <div class="copie"><code id="preference">__PREFERENCE__</code><button type="button" data-copier="preference">Copier</button></div>
        <p>Claude refuse d'ajouter vavi ? L'offre gratuite de Claude permet un seul connecteur personnalisé : retirez d'abord l'autre.</p>
        <p>Claude ne parle pas de vavi ? Ouvrez le menu des outils sous la zone de texte et cochez vavi.</p>
      </div>
    </details>
  </div>
</section>
<section id="prix" class="tarifs" aria-labelledby="t-prix">
  <div class="enveloppe">
    <span class="repere">Prix</span>
    <h2 id="t-prix">Un prix fixe, sans crédits</h2>
    <p class="chapeau">Construire est gratuit, dans votre abonnement Claude : aucun crédit d'IA à acheter. Vous payez vavi pour mettre en ligne.</p>
    __BANDEAU_PROMO__
    <div class="offres">
      <div class="offre"><h3>Essai</h3><p class="prix">0 € <small>sans carte bancaire</small></p><ul><li>Vos projets en aperçu</li><li>Aperçu à montrer par un lien</li><li>Export du code, des données et des fichiers</li><li>1 projet en ligne 30 jours</li></ul></div>
      <div class="offre"><h3>Site</h3><p class="prix">__PRIX_SITE__ <small>/ mois</small></p>__PROMO_OFFRE__<ul><li>1 site publié</li><li>Votre nom de domaine (bientôt)</li><li>Export du code et des données</li></ul></div>
      <div class="offre vedette"><h3>Boutique ou app</h3><p class="prix">__PRIX_BOUTIQUE__ <small>/ mois</small></p>__PROMO_OFFRE__<ul><li>Paiement Stripe, TVA, factures</li><li>Comptes clients et rôles</li><li>Agents IA de votre app</li></ul></div>
      <div class="offre"><h3>Pro</h3><p class="prix">__PRIX_PRO__ <small>/ mois</small></p>__PROMO_OFFRE__<ul><li>5 projets</li><li>Tout de Boutique ou app</li></ul></div>
      <div class="offre"><h3>Agence</h3><p class="prix">__PRIX_AGENCE__ <small>/ mois</small></p>__PROMO_OFFRE__<ul><li>10 projets</li><li>Vos clients modifient leur site</li><li>À votre nom</li></ul></div>
    </div>
    <p class="en-plus">Un projet de plus : <b>__PRIX_EN_PLUS__ / mois</b>. Sans engagement de durée : payé chaque mois, résiliable à tout moment. Aucune commission sur vos ventes : Stripe prélève ses frais.</p>
  </div>
</section>
<section id="questions" aria-labelledby="t-questions">
  <div class="enveloppe">
    <span class="repere">Questions</span>
    <h2 id="t-questions">Avant de commencer</h2>
    <div class="questions">
      <details><summary>Faut-il savoir coder ?</summary><p>Non. Vous parlez à Claude ; le code existe et vous appartient, mais vous n'avez pas à le lire.</p></details>
      <details><summary>Claude peut-il casser mon site en ligne ?</summary><p>Non. Claude travaille sur l'aperçu. Le site en ligne ne change que lorsque vous cliquez sur Publier, et vous revenez à une version précédente d'un clic.</p></details>
      <details><summary>À qui appartiennent mon site et mes données ?</summary><p>À vous. Vous exportez à tout moment le code, les données (un PostgreSQL standard) et les fichiers. Un site vitrine repart tel quel chez un autre hébergeur ; une app à comptes ou à paiement a encore besoin de vavi pour connecter et encaisser.</p></details>
      <details><summary>Mon site sera-t-il conforme au RGPD ?</summary><p>vavi pose les mentions légales, la politique de confidentialité, une mesure d'audience sans cookie et le registre des traitements tiré de la déclaration de l'app. Le contenu reste sous votre responsabilité.</p></details>
    </div>
    <div class="fin"><a class="bouton plein" href="__LIEN_D_INSTALLATION__" target="_blank" rel="noopener">Ajouter vavi à Claude</a></div>
  </div>
</section>
</main>
<footer class="pied">
  <div class="enveloppe">
    <span>vavi · Antoine Cirier EI</span>
    <nav aria-label="Pied de page"><a href="__CONSOLE__/commencer">Commencer</a><a href="__CONSOLE__/projets">Console</a><a href="__CONSOLE__/confidentialite">Confidentialité</a><a href="__CONSOLE__/mentions-legales">Mentions légales</a></nav>
  </div>
</footer>
<script>__VERS_CLAUDE__</script>
<script>
document.querySelectorAll('[data-copier]').forEach(function(b){
  b.addEventListener('click', function(){
    var cible=document.getElementById(b.getAttribute('data-copier'));
    var t=b.getAttribute('data-texte')||cible.textContent;
    var ok=function(){b.textContent='Copié';setTimeout(function(){b.textContent='Copier'},1600)};
    var selectionner=function(){var r=document.createRange();r.selectNodeContents(cible);var s=getSelection();s.removeAllRanges();s.addRange(r);b.textContent='Sélectionné';};
    try{navigator.clipboard.writeText(t).then(ok,selectionner)}catch(e){selectionner()}
  });
});
var auDebut=function(){document.querySelectorAll('video').forEach(function(v){v.pause();try{v.currentTime=0}catch(e){}})};auDebut();addEventListener('pageshow',auDebut);
try{navigator.sendBeacon('/api/audience/accueil',JSON.stringify({chemin:location.pathname,referent:document.referrer,utm:location.search}))}catch(e){}
document.querySelectorAll('a[href^="https://claude.ai/"]').forEach(function(a){a.addEventListener('click',function(){try{navigator.sendBeacon('/api/audience/accueil',JSON.stringify({chemin:location.pathname,referent:document.referrer,utm:location.search,geste:'clic_claude'}))}catch(e){}})});
</script>
</body>
</html>
`;

export type LangueDeLAccueil = 'fr' | 'en';

const ESPACES = /\s+/g;
/** Un texte à traduire : ni vide, ni neutre, ni un trou du gabarit, ni sans lettre. */
const aTraduire = (cle: string): boolean => cle !== '' && !NEUTRES.includes(cle) && !cle.includes('__') && /\p{L}/u.test(cle);
const traduit = (brut: string): string => {
  const cle = brut.replace(ESPACES, ' ').trim();
  if (!aTraduire(cle)) return brut;
  const en = EN[cle];
  return en === undefined ? brut : `${/^\s*/.exec(brut)![0]}${en}${/\s*$/.exec(brut)![0]}`;
};

/** PURE : les textes de la page (nœuds et attributs lus) qui n'ont pas leur traduction anglaise ; vide, la page est entière. */
export function lesTextesSansTraduction(html: string = GABARIT): readonly string[] {
  const manque = new Set<string>();
  const voir = (brut: string) => { const cle = brut.replace(ESPACES, ' ').trim(); if (aTraduire(cle) && EN[cle] === undefined) manque.add(cle); };
  for (const [i, morceau] of html.split(BLOCS).entries()) {
    if (i % 2 === 1) continue;
    for (const m of morceau.matchAll(/>([^<>]+)</g)) voir(m[1]!);
    for (const m of morceau.matchAll(ATTRIBUTS)) voir(m[2]!);
  }
  return [...manque];
}

const BLOCS = /(<style\b[\s\S]*?<\/style>|<script\b[\s\S]*?<\/script>)/;
const ATTRIBUTS = /\b(alt|title|aria-label|content|placeholder|data-texte)="([^"]*)"/g;

/** Le gabarit en anglais : chaque nœud de texte et chaque attribut lu, traduit par `EN` ; le style intact, le script aux
 * seuls mots qu'il écrit à l'écran. */
function enAnglais(html: string): string {
  return html.replace('<html lang="fr">', '<html lang="en">').split(BLOCS).map((morceau, i) => {
    if (i % 2 === 1) return morceau.startsWith('<script') ? morceau.replace(/'(Copié|Copier|Sélectionné)'/g, (_, m: string) => `'${m === 'Copier' ? 'Copy' : EN[m]}'`) : morceau;
    return morceau.replace(/>([^<>]+)</g, (_, t: string) => `>${traduit(t)}<`).replace(ATTRIBUTS, (_, a: string, v: string) => `${a}="${traduit(v)}"`);
  }).join('');
}

const GABARITS: Readonly<Record<LangueDeLAccueil, string>> = { fr: GABARIT, en: enAnglais(GABARIT) };
const AUTRE_LANGUE: Readonly<Record<LangueDeLAccueil, string>> = {
  fr: '<a class="langue" href="__CONSOLE__/en" hreflang="en" lang="en">English</a>',
  en: '<a class="langue" href="__CONSOLE__/fr" hreflang="fr" lang="fr">Français</a>',
};

/** Le texte, sûr dans un attribut comme dans un élément. */
const enHtml = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** PURE : la page, l'adresse du connecteur, le premier message et la phrase des préférences posés (ceux de la page Commencer).
 * Les liens vers la console sont absolus : servie sous vavi.dev, la page envoie à la console, là où la connexion est réglée. */
export function laPageDAccueil(t: { readonly premier: string; readonly preference: string }, adresse: string = adresseMcp(), console: string = adresseDeLaPlateforme(), langue: LangueDeLAccueil = 'fr',
  prix: { readonly grille: Grille; readonly reduction: Reduction | null } = { grille: GRILLE_DU_CODE, reduction: null }): string {
  let html = GABARITS[langue];
  for (const [repere, morceau] of Object.entries(lesPrixDeLAccueil(prix.grille, prix.reduction, langue))) html = html.split(repere).join(morceau);
  return html.split('__AUTRE_LANGUE__').join(AUTRE_LANGUE[langue]).split('__LANGUE__').join(langue).split('__CONSOLE__').join(enHtml(console))
    .split('__LIEN_D_INSTALLATION__').join(enHtml(lienDInstallation(adresse)))
    .split('__ADRESSE_MCP__').join(enHtml(adresse))
    .split('__PREMIER_MESSAGE__').join(enHtml(t.premier.trim()))
    .split('__PREFERENCE__').join(enHtml(t.preference))
    .split('__IMAGES__').join(`${enHtml(console)}/accueil`)
    .split('__SITES__').join(lesSitesMontres(langue, `${console}/accueil`))
    .split('__SQL_DE_L_EXEMPLE__').join(SQL_EN_HTML)
    // En dernier : le script des navigateurs d'app (`le-navigateur-integre.ts`, 14/12) n'est touché par aucun repère.
    .split('__VERS_CLAUDE__').join(leScriptVersClaude(langue));
}
