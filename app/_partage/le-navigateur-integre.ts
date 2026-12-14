/**
 * LE NAVIGATEUR INTÉGRÉ D'UNE APP (Antoine, 28/11 : des visites de www.vavi.dev venues de Facebook, aucun compte créé).
 * Un lien ouvert dans Facebook, Instagram, Messenger, LinkedIn, TikTok… s'ouvre dans le navigateur intégré de l'app, pas
 * dans celui du téléphone. Google y refuse toute connexion (« Erreur 403 : disallowed_useragent », sa règle pour les vues
 * web intégrées) : « Continuer avec Google » y menait à une impasse. Ce qu'il remplace : un bouton Google montré partout,
 * même là où il ne peut pas aboutir. La page dit où l'on est et propose ce qui marche : ouvrir la page dans le navigateur
 * du téléphone, ou recevoir le lien par e-mail (le lien du courriel marche dans n'importe quel navigateur). PUR.
 */

/** Les marques des navigateurs intégrés dans le User-Agent, et le nom de l'app à dire. */
const LES_APPS: readonly (readonly [RegExp, string])[] = [
  [/FBAN\/Messenger|FB_IAB\/MESSENGER|MessengerForiOS|\bOrca-Android\b/i, 'Messenger'],
  [/Instagram/i, 'Instagram'],
  [/\bFBAN\/|\bFBAV\/|\bFB_IAB\/|\bFBIOS\b|\bFB4A\b/i, 'Facebook'],
  [/\bThreads\b|Barcelona/i, 'Threads'],
  [/LinkedInApp/i, 'LinkedIn'],
  [/musical_ly|BytedanceWebview|\bTikTok\b|\btrill_/i, 'TikTok'],
  [/Snapchat/i, 'Snapchat'],
  [/Pinterest/i, 'Pinterest'],
  [/\bLine\//, 'LINE'],
  [/Twitter for|TwitterAndroid/i, 'X'],
  [/MicroMessenger/i, 'WeChat'],
];

export interface NavigateurIntegre { readonly app: string | null; readonly android: boolean }

/** Les mêmes marques, en texte : ce que lit le script joué dans la page (`leScriptVersClaude`). */
const LES_MARQUES: readonly (readonly [string, string, string])[] = LES_APPS.map(([m, app]) => [m.source, m.flags, app] as const);

/** PURE et AUTONOME (aucune référence hors d'elle : le script de la page la porte telle quelle) — d'après les marques. */
export function leNavigateurIntegreSelon(ua: string, marques: readonly (readonly [string, string, string])[]): NavigateurIntegre | null {
  const android = /Android/i.test(ua);
  for (const [source, drapeaux, app] of marques) if (new RegExp(source, drapeaux).test(ua)) return { app, android };
  // Une vue web Android sans nom d'app (« ; wv) ») : Google la refuse de la même façon.
  if (android && /;\s*wv\)/.test(ua)) return { app: null, android };
  return null;
}

/** PURE — le navigateur est-il celui, intégré, d'une app (et laquelle si elle se dit) ? `null` : un vrai navigateur. */
export const leNavigateurIntegre = (ua: string): NavigateurIntegre | null => leNavigateurIntegreSelon(ua, LES_MARQUES);

/**
 * PURE et AUTONOME — l'adresse qui ouvre une page dans Chrome, hors du navigateur intégré : sur Android, un lien `intent:`
 * qui NOMME Chrome (14/12 : sans nom, une adresse claude.ai pouvait partir vers l'app Claude, qui n'ajoute pas de
 * connecteur ; Chrome est sur tout Android à services Google ; absent, le repli rouvre l'adresse sur place). Sur iPhone,
 * aucune adresse ne sort du navigateur intégré à coup sûr : `null`, la page dit le geste (menu ⋯ > Ouvrir dans Safari).
 */
export function lAdresseDansLeNavigateur(adresse: string, n: NavigateurIntegre): string | null {
  if (!n.android) return null;
  let u: URL;
  try { u = new URL(adresse); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  const repli = encodeURIComponent(u.href);
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;action=android.intent.action.VIEW;package=com.android.chrome;S.browser_fallback_url=${repli};end`;
}

/**
 * VERS CLAUDE DEPUIS LE NAVIGATEUR D'UNE APP (Antoine, 14/12 : inscrits venus de Facebook sur Android, aucun n'a branché
 * Claude). Prouvé le 14/12 en navigateur Facebook émulé : côté vavi tout aboutit (code, « Mes projets », Autoriser, appel
 * du connecteur) ; mais chaque bouton vers claude.ai ouvrait Claude DANS Facebook, où la personne n'est pas connectée à
 * Claude et où Google refuse la connexion, et l'app Claude, elle, n'ajoute pas de connecteur (seul claude.ai le fait).
 * Ce qu'il remplace : des liens claude.ai identiques partout, et un avertissement montré sur la seule page de connexion.
 * La règle, pour TOUT lien vers claude.ai de vavi (accueil, Commencer, Mes projets, un projet, les branchements) :
 * dans le navigateur d'une app, un bandeau le dit au-dessus de la page ; sur Android, le lien part dans Chrome ; sur
 * iPhone, le bandeau donne le geste et l'adresse de la page à copier. Ailleurs, le script ne fait rien. Un seul script,
 * joué par l'accueil statique et par la console (`<VersClaude />`).
 */
const LES_MOTS_DU_BANDEAU = {
  fr: {
    ou: (app: string | null) => `Vous êtes dans le navigateur ${app ? `de ${app}` : 'd’une app'} : Claude n’y est pas connecté, et Google y refuse la connexion.`,
    android: 'Les boutons vers Claude s’ouvrent donc dans Chrome : connectez-vous à Claude là-bas (Google y marche), puis ajoutez vavi.',
    iphone: 'Pour brancher Claude, touchez ⋯ (ou ↗) en haut de l’écran, puis « Ouvrir dans Safari » (ou « dans le navigateur »).',
    copier: 'Copier l’adresse de cette page', copie: 'Adresse copiée : collez-la dans Safari.',
  },
  en: {
    ou: (app: string | null) => `You are in ${app ? `${app}’s` : 'an app’s'} browser: you are not signed in to Claude here, and Google refuses to sign you in.`,
    android: 'So the Claude buttons open in Chrome: sign in to Claude there (Google works), then add vavi.',
    iphone: 'To connect Claude, tap ⋯ (or ↗) at the top of the screen, then “Open in Safari” (or “in browser”).',
    copier: 'Copy this page’s address', copie: 'Address copied: paste it in Safari.',
  },
} as const;

/** PURE — le script (texte) joué dans la page, dans sa langue : rien hors du navigateur d'une app ; une fois par page. */
export const leScriptVersClaude = (langue: 'fr' | 'en'): string => {
  const m = LES_MOTS_DU_BANDEAU[langue];
  const textes = { ou: [m.ou('\u0001'), m.ou(null)], android: m.android, iphone: m.iphone, copier: m.copier, copie: m.copie };
  return `(function(){if(window.__vaviVersClaude)return;window.__vaviVersClaude=1;
var lire=${leNavigateurIntegreSelon.toString()};var hors=${lAdresseDansLeNavigateur.toString()};
var n=lire(navigator.userAgent,${JSON.stringify(LES_MARQUES)});if(!n)return;
var t=${JSON.stringify(textes)};
var CLAUDE='a[href^="https://claude.ai/"]';
document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest(CLAUDE);if(!a)return;var i=hors(a.href,n);if(i){e.preventDefault();location.href=i;}},true);
var poser=function(){if(!document.body||document.getElementById('vavi-hors-de-l-app')||!document.querySelector(CLAUDE))return;
var d=document.createElement('div');d.id='vavi-hors-de-l-app';d.setAttribute('role','note');
d.style.cssText='margin:0;padding:12px 16px;background:#fff7e0;color:#3a2a00;border-bottom:1px solid #e6c66b;font:15px/1.45 system-ui,sans-serif';
var p=document.createElement('p');p.style.margin='0';p.textContent=(n.app?t.ou[0].replace('\u0001',n.app):t.ou[1])+' '+(n.android?t.android:t.iphone);d.appendChild(p);
if(!n.android){var b=document.createElement('button');b.type='button';b.textContent=t.copier;b.style.cssText='margin-top:8px;padding:8px 12px;border-radius:8px;border:1px solid #c9a43a;background:#fff;font:inherit;cursor:pointer';
var montrer=function(){b.textContent=location.href;b.style.userSelect='all';b.style.wordBreak='break-all'};
b.onclick=function(){try{navigator.clipboard.writeText(location.href).then(function(){b.textContent=t.copie},montrer)}catch(x){montrer()}};d.appendChild(b);}
document.body.insertBefore(d,document.body.firstChild);};
poser();if(window.MutationObserver&&document.body)new MutationObserver(poser).observe(document.body,{childList:true,subtree:true});
})();`;
};
