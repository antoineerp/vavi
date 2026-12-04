/**
 * LA VUE DE VAVI DANS CLAUDE (MCP Apps, spécification 2026-01-26) — sous la réponse de Claude, ou dans le panneau à
 * droite : l'aperçu de l'app lui-même, qui reste affiché, et au-dessus une barre fixe de boutons (voir l'aperçu dans un
 * onglet, l'app à côté ou en grand si l'hôte l'offre, « Publier » que la personne seule clique, le site en ligne, l'offre,
 * la console). Décisions d'Antoine : un maximum dans Claude, Publier aussi (24/11) ; l'aperçu gardé et les boutons seuls,
 * fixes au-dessus de lui (25/11, en haut depuis le 30/11) — versions, messages et visites restent dans la console.
 *
 * La vue est une page HTML sans dépendance, servie par `resources/read` de `ui://vavi/projet`. Elle parle à l'hôte en
 * JSON-RPC par postMessage : `ui/initialize`, puis le résultat de l'outil (`ui/notifications/tool-result`), puis ses
 * propres appels (`tools/call` des outils réservés à la vue). Elle porte le jeton de vue du compte, que le modèle ne voit
 * jamais : c'est lui qui prouve qu'un clic vient de la personne.
 *
 * Neuf dans vavi (24/11). Le 26/11 (Antoine) : elle s'ouvre dès `create_project` et `ouvrir_chantier`, dit ce que Claude
 * construit tant que le chantier est ouvert, et devient l'aperçu au premier build.
 */
/**
 * L'adresse de la vue porte l'empreinte de sa page (10 premiers caractères du SHA-256, jeton `JETON`) : Claude.ai garde
 * la page qu'il a lue à une adresse (26/11 : une vue corrigée et déployée restait l'ancienne chez Antoine) ; une page
 * changée prend une adresse neuve, que l'hôte lit. `test/mcp/la-vue.test.ts` exige l'empreinte de la page servie.
 */
export const EMPREINTE_DE_LA_VUE = '6fa9dbebdc';
export const RESSOURCE_DE_LA_VUE = `ui://vavi/projet/${EMPREINTE_DE_LA_VUE}`;
/**
 * Une adresse de la vue d'une version passée : une conversation ouverte avant un déploiement garde la liste des outils
 * qu'elle a lue, donc l'ancienne adresse (27/11, Antoine : panneau vide dans Claude, « Lire l'état d'un projet »). Elle
 * reçoit la page d'aujourd'hui, à l'adresse demandée.
 */
export const estUneAdresseDeLaVue = (uri: unknown): uri is string => typeof uri === 'string' && /^ui:\/\/vavi\/projet(\/[0-9a-f]{10})?$/.test(uri);
export const TYPE_DE_LA_VUE = 'text/html;profile=mcp-app';

/** Ce qu'un outil porte pour être affiché dans la vue (la clé plate est l'ancienne forme, encore lue par des hôtes). */
export const META_DE_LA_VUE = { ui: { resourceUri: RESSOURCE_DE_LA_VUE }, 'ui/resourceUri': RESSOURCE_DE_LA_VUE } as const;
/** Un outil que seule la vue appelle : l'hôte ne le montre pas au modèle. */
export const META_DE_LA_VUE_SEULE = { ui: { resourceUri: RESSOURCE_DE_LA_VUE, visibility: ['app'] } } as const;

const enScript = (v: unknown): string => JSON.stringify(v).replace(/</g, '\\u003c');

/**
 * PURE — le contenu de `resources/read` : la page, et les domaines que son cadre peut ouvrir (l'aperçu de l'app, à son
 * hôte ou sous la console). Rien d'autre n'est permis : ni script, ni connexion hors de l'hôte.
 */
export function laRessourceDeLaVue(o: { readonly uri?: string; readonly jeton: string; readonly cadres: readonly string[]; readonly ressources?: readonly string[]; readonly connexions?: readonly string[] }) {
  return {
    contents: [{
      uri: o.uri ?? RESSOURCE_DE_LA_VUE, mimeType: TYPE_DE_LA_VUE, text: laPage(o.jeton),
      _meta: { ui: { csp: { frameDomains: [], resourceDomains: [...(o.ressources ?? [])], connectDomains: [...(o.connexions ?? [])] }, prefersBorder: true, preferredDisplayMode: 'fullscreen' } },
    }],
  };
}

/** Les domaines que le cadre de la vue ouvre : les hôtes des apps, sinon l'origine de la console (`/p/`). PURE. */
export const lesCadresPermis = (console: string, domaine: string | null): string[] =>
  domaine ? [`https://*.${domaine}`] : [new URL(console).origin];

/** Les adresses relatives (`./assets/…`, `assets/…`, `/assets/…`) des attributs `src` et `href` d'une page, nommées en
 * entier sous `adresse` (qui finit par `/`). PURE. */
export const lesFichiersEnEntier = (html: string, adresse: string): string =>
  html.replace(/\b(src|href)="(?!https?:|data:|#|\/\/)(?:\.\/|\/)?([^"]*)"/g, (_t, attribut: string, chemin: string) => `${attribut}="${adresse}${chemin}"`);

/**
 * Le script et les feuilles de style de la page, mis DANS la page (`<script type="module">`, `<style>`), lus par `lire`
 * (le chemin sous `adresse`) ; un fichier illisible garde son adresse. Le cadre de Claude.ai ne charge un fichier que
 * des domaines que la vue déclarait quand l'hôte l'a lue, et il la garde : une adresse de la console changée depuis
 * (INCIDENT 25/11, `vavi-essai.fly.dev` → `www.vavi.dev`) laissait l'aperçu blanc, script et style « bloqués ».
 * Ce qu'il remplace : le script et le style chargés depuis l'aperçu. `</script` et `</style` sont neutralisés.
 */
export async function lesFichiersDansLaPage(html: string, adresse: string, lire: (chemin: string) => Promise<string | null>): Promise<string> {
  const echappe = adresse.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const scripts = [...html.matchAll(new RegExp(`<script\\b[^>]*\\bsrc="${echappe}([^"]+\\.js)"[^>]*>\\s*</script>`, 'g'))];
  const styles = [...html.matchAll(new RegExp(`<link\\b[^>]*\\brel="stylesheet"[^>]*\\bhref="${echappe}([^"]+\\.css)"[^>]*>|<link\\b[^>]*\\bhref="${echappe}([^"]+\\.css)"[^>]*\\brel="stylesheet"[^>]*>`, 'g'))];
  let page = html;
  for (const m of scripts) {
    const js = await lire(m[1]!).catch(() => null);
    if (js !== null) page = page.replace(m[0], () => `<script type="module">${js.replace(/<\/script/gi, '<\\/script')}</script>`);
  }
  for (const m of styles) {
    const css = await lire((m[1] ?? m[2])!).catch(() => null);
    if (css !== null) page = page.replace(m[0], () => `<style>${css.replace(/<\/style/gi, '<\\/style')}</style>`);
  }
  return page;
}

function laPage(jeton: string): string {
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>
:root{--fond:#fff;--texte:#1c1c1c;--doux:#666;--trait:#e3e3e3;--vert:#1f7a4a;--accent:#1f7a4a}
@media (prefers-color-scheme:dark){:root{--fond:#1e1e1e;--texte:#eee;--doux:#aaa;--trait:#3a3a3a;--vert:#4cc38a;--accent:#4cc38a}}
*{box-sizing:border-box}body{margin:0;font:14px/1.45 system-ui,-apple-system,sans-serif;background:var(--fond);color:var(--texte)}
main{padding:12px 14px;display:grid;gap:10px}
.doux{color:var(--doux)}
</style></head>
<body><main id="vue"><p class="doux" id="attente">…</p></main>
<script>
(function(){
  var JETON=${enScript(jeton)};
  var fr=(navigator.language||'').toLowerCase().indexOf('fr')===0;
  var T=fr?{attente:'Chargement de l’aperçu…',enLigne:'En ligne',aPublier:'Changements à publier',rien:'Pas encore d’aperçu',
    publierQ:'Confirmer la mise en ligne',publie:'C’est en ligne.',
    erreur:'Cela n’a pas marché :',sansApercu:'Demandez à Claude de construire l’aperçu.',
    ordinateur:'Vue ordinateur',telephone:'Vue téléphone',rafraichir:'Rafraîchir',revenir:'Revenir en arrière',versionN:'Version',confirmer:'Confirmer : revenir à la version',revenu:'Revenu à la version',aConstruire:'Demandez à Claude de reconstruire l’aperçu.',construit:'Claude construit :',prepare:'Claude prépare le premier aperçu, il s’affichera ici.',version:'Version',enCours:'Claude construit',puceAPublier:'À publier',puceRien:'Sans aperçu',panneauNon:'Claude.ai n’a pas ouvert le panneau (fenêtre étroite ?). Agrandissez la fenêtre, puis réessayez.'}
  :{attente:'Loading the preview…',enLigne:'Online',aPublier:'Changes to publish',rien:'No preview yet',
    publierQ:'Confirm: put it online',publie:'It is online.',
    erreur:'That did not work:',sansApercu:'Ask Claude to build the preview.',
    ordinateur:'Desktop view',telephone:'Phone view',rafraichir:'Refresh',revenir:'Go back',versionN:'Version',confirmer:'Confirm: go back to version',revenu:'Back to version',aConstruire:'Ask Claude to build the preview again.',construit:'Claude is building:',prepare:'Claude is preparing the first preview; it will show here.',version:'Version',enCours:'Claude is building',puceAPublier:'To publish',puceRien:'No preview',panneauNon:'Claude.ai did not open the panel (narrow window?). Widen the window, then try again.'};
  document.getElementById('attente').textContent=T.attente;
  var n=0,attendus={};
  // Ce que l'hôte répond (modes, panneau), redit après chaque écriture de l'app : document.open efface la console du cadre.
  var journal=[];console.log('[vavi] vue chargée');function noter(){var x=['[vavi]'].concat([].slice.call(arguments));journal.push(x);console.log.apply(console,x);}
  function envoyer(methode,params,notif){var m={jsonrpc:'2.0',method:methode,params:params||{}};if(!notif){m.id=++n;}
    window.parent.postMessage(m,'*');if(notif)return Promise.resolve();return new Promise(function(ok,non){attendus[m.id]={ok:ok,non:non};});}
  function lien(url){return envoyer('ui/open-link',{url:url}).catch(function(){window.open(url,'_blank','noopener');});}
  function taille(){envoyer('ui/notifications/size-changed',{width:document.body.scrollWidth,height:Math.max(document.body.scrollHeight,140)},true);}
  function el(tag,attrs,enfants){var e=document.createElement(tag);for(var k in attrs||{}){if(k==='texte')e.textContent=attrs[k];else if(k.indexOf('on')===0)e.addEventListener(k.slice(2),attrs[k]);else e.setAttribute(k,attrs[k]);}
    (enfants||[]).forEach(function(c){if(c)e.appendChild(c);});return e;}
  function outil(nom,args){return envoyer('tools/call',{name:nom,arguments:args}).then(function(r){var s=r&&r.structuredContent;if(!s||s.refuse)throw new Error((s&&s.fait)||'refus');return s;});}
  var choix=false,aConfirmer=null,projet=null,entree=null,modes=[],ecrite=null,derniere=null,panneauRefuse=null;
  // L'APERÇU RESTE AFFICHÉ (Antoine, 25/11) : dès qu'il y a un aperçu, la vue devient l'app (son code chargé de vavi,
  // sa base jointe, sans cadre extérieur) ; les boutons tiennent dans une barre fixe au-dessus d'elle. document.open efface les
  // écouteurs de la fenêtre : celui des messages de l'hôte est reposé après chaque écriture. La barre vit dans une ombre
  // (shadow DOM) : ni le style de l'app ne la touche, ni le sien ne touche l'app.
  // L'APERÇU EN ORDINATEUR (Antoine, 30/11 : le panneau de Claude.ai fait la moitié de l'écran, le site s'y voyait en
  // téléphone) : l'app est écrite dans la vue elle-même, ses règles de largeur (@media) lues comme sur un écran de
  // 1024 px (1280 jusqu'au 01/12 : le site devenait minuscule dans le panneau) et la page réduite à la largeur du panneau (zoom du corps) ; « Vue téléphone » les lit à 390 px. Ni le
  // fichier de l'app ni le site en ligne ne changent. Ce qu'il remplace : le cadre srcdoc du 30/11 (INCIDENT 30/11,
  // Antoine : aperçu vide, « Rafraîchir » sans effet) : un document about:srcdoc refuse history.replaceState et
  // pushState, le routeur de l'app tombait avant d'afficher quoi que ce soit.
  var ECRAN=1024,forme=window.innerWidth<560?'telephone':'ordinateur',z=1,origines=new WeakMap();
  function vrai(b){return b?'(min-width:0px)':'(max-width:0px)';}
  function enPx(v,u){return +v*(u==='px'?1:16);}
  function largeurs(css,l){return css.replace(/@media([^{]*)\\{/g,function(t,q){return '@media'+q
    .replace(/\\(\\s*(min|max)-width\\s*:\\s*([\\d.]+)(px|rem|em)\\s*\\)/g,function(_,m,v,u){var x=enPx(v,u);return vrai(m==='min'?l>=x:l<=x);})
    .replace(/\\(\\s*width\\s*(>=|<=|>|<)\\s*([\\d.]+)(px|rem|em)\\s*\\)/g,function(_,o,v,u){var x=enPx(v,u);return vrai(o==='>='?l>=x:o==='<='?l<=x:o==='>'?l>x:l<x);})+'{';});}
  function peindre(){var b=document.body;if(!b||!ecrite)return;var w=window.innerWidth,tel=forme==='telephone',l=tel?Math.min(w,390):Math.max(w,ECRAN);z=tel?1:w/l;
    [].forEach.call(document.querySelectorAll('style'),function(x){if(!origines.has(x))origines.set(x,x.textContent);var o=origines.get(x);var n=l===w?o:largeurs(o,l);if(x.textContent!==n)x.textContent=n;});
    b.style.zoom=z<1?String(z):'';b.style.maxWidth=tel&&w>390?'390px':'';b.style.marginLeft=b.style.marginRight=tel&&w>390?'auto':'';caler();}
  function caler(){if(!hauteur||!document.body)return;document.body.style.paddingTop=((hauteur+8)/z)+'px';decaler();}
  function ecrire(html){if(ecrite===html)return;ecrite=html;if(veille){veille.disconnect();veille=null;}document.open();
    document.write(html);document.close();
    ecouter();journal.forEach(function(x){console.log.apply(console,x);});peindre();
    envoyer('ui/notifications/size-changed',{width:document.body?document.body.scrollWidth:640,height:720},true);}
  // L'APERÇU REVIENT (Antoine, 30/11 : sorti de l'onglet de Claude puis revenu, l'aperçu restait une zone vide) : au retour
  // sur l'onglet, la fiche est relue et un aperçu resté vide (ni texte ni image) est réécrit ; « Rafraîchir » le
  // réécrit à la demande. document.open efface les écouteurs de la page : ils sont reposés après chaque écriture.
  function ecouter(){window.removeEventListener('message',recevoir);window.addEventListener('message',recevoir);
    window.removeEventListener('resize',peindre);window.addEventListener('resize',peindre);
    document.removeEventListener('visibilitychange',auRetour);document.addEventListener('visibilitychange',auRetour);
    window.removeEventListener('pageshow',auRetour);window.addEventListener('pageshow',auRetour);}
  function vide(){var b=document.body;if(!ecrite||!b)return false;return !(b.innerText||'').trim()&&!b.querySelector('img,svg,canvas,video,iframe,picture');}
  function recharger(){if(!derniere||!derniere.app_html){relire();return;}noter('aperçu réécrit');ecrite=null;ecrire(derniere.app_html);laBarre(derniere);}
  var retourMinuteur=null;
  function auRetour(){if(document.visibilityState==='hidden')return;clearTimeout(retourMinuteur);
    debutDuSuivi=Date.now();retourMinuteur=setTimeout(function(){if(vide())recharger();relire();},700);}
  function mode(m){noter('panneau demandé',m);var repondu=false;setTimeout(function(){if(repondu)return;noter('panneau : pas de réponse de l’hôte');panneauRefuse='no answer to '+m;if(derniere)laBarre(derniere);},5000);
    return envoyer('ui/request-display-mode',{mode:m}).then(function(r){repondu=true;modeCourant=(r&&r.mode)||modeCourant;noter('mode accordé',r&&r.mode);if(derniere)laBarre(derniere);},function(x){repondu=true;noter('mode refusé',x&&x.message);panneauRefuse=(x&&x.message)||'refused';if(derniere)laBarre(derniere);});}
  // LA BARRE AUX COULEURS DE CLAUDE (Antoine, 01/12 : « les boutons vavi sont trop simplistes ») : elle prend les jetons
  // de l'hôte (hostContext.styles.variables : fonds, textes, traits, police, arrondis ; son thème clair ou sombre), sur une
  // seule ligne : le nom du projet et son état en pastille, la vue ordinateur ou téléphone en commutateur à deux cases,
  // les gestes secondaires en icônes (leur nom en infobulle et pour les lecteurs d'écran), « Publier » seul en plein, à
  // droite ; une seconde ligne, discrète, dit l'adresse en ligne, ce que Claude construit ou un refus. Ce qu'elle
  // remplace : la barre grise et sarcelle du 27/11 (couleurs écrites en dur, un bouton bordé par geste, deux rangs).
  // Sur téléphone, le nom et Publier en haut, les outils dessous.
  var STYLE=':host{all:initial}.barre{--f:var(--color-background-primary,#fff);--f2:var(--color-background-secondary,#f5f4ef);--t:var(--color-text-primary,#1f1e1d);'
    +'--t2:var(--color-text-secondary,#6f6e69);--b:var(--color-border-primary,rgba(31,30,29,.14));--r:var(--border-radius-md,8px);'
    +'position:fixed;left:0;right:0;top:0;z-index:2147483647;display:flex;flex-direction:column;gap:2px;padding:8px 10px 7px;'
    +'font:13px/1.35 var(--font-sans,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif);background:var(--f);color:var(--t);border-bottom:1px solid var(--b);'
    +'-webkit-font-smoothing:antialiased}'
    +'.barre.sombre{--f:var(--color-background-primary,#262624);--f2:var(--color-background-secondary,#30302e);--t:var(--color-text-primary,#f5f4ef);--t2:var(--color-text-secondary,#a6a49d);--b:var(--color-border-primary,rgba(245,244,239,.14))}'
    +'.rang{display:flex;align-items:center;gap:6px;min-height:34px}'
    +'.titre{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:8px}'
    +'.nom{font-weight:600;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:3em}'
    +'.puce{flex:none;display:inline-flex;align-items:center;gap:6px;padding:2px 9px 2px 8px;border-radius:999px;background:var(--f2);color:var(--t2);font-size:12px;font-weight:500;white-space:nowrap}'
    +'.puce::before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor;opacity:.55}'
    +'.puce.a_publier{color:#c2410c}.puce.a_publier::before{opacity:1}.puce.en_ligne{color:#15803d}.puce.en_ligne::before{opacity:1}'
    +'.puce.construit{color:#2563eb}.puce.construit::before{opacity:1;animation:pouls 1.4s ease-in-out infinite}'
    +'.sombre .puce.a_publier{color:#fb923c}.sombre .puce.en_ligne{color:#4ade80}.sombre .puce.construit{color:#60a5fa}'
    +'@keyframes pouls{50%{transform:scale(.6);opacity:.4}}'
    +'.outils{flex:none;display:flex;align-items:center;gap:2px}.sep{width:1px;height:18px;background:var(--b);margin:0 4px}'
    +'button{font:inherit;color:inherit;margin:0;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap;'
    +'height:32px;padding:0 10px;border-radius:var(--r);border:1px solid transparent;background:transparent;transition:background .12s,border-color .12s,color .12s}'
    +'button svg{flex:none;width:16px;height:16px}button:focus-visible{outline:2px solid #2563eb;outline-offset:1px}button:disabled{opacity:.5;cursor:default}'
    +'button.ico{width:32px;padding:0;color:var(--t2)}button.ico:hover,button.ico[aria-expanded=true]{background:var(--f2);color:var(--t)}'
    +'button.cote{border-color:var(--b);font-weight:500}button.cote:hover{background:var(--f2)}'
    +'.seg{display:inline-flex;padding:2px;gap:2px;border-radius:calc(var(--r) + 2px);background:var(--f2)}'
    +'.seg button{height:28px;width:32px;padding:0;color:var(--t2)}.seg button[aria-pressed=true]{background:var(--f);color:var(--t);box-shadow:0 1px 2px rgba(0,0,0,.12),0 0 0 1px var(--b)}'
    +'button.publier{font-weight:600;padding:0 14px;background:#c2410c;color:#fff;box-shadow:0 1px 2px rgba(0,0,0,.15)}button.publier:hover{background:#9a3412}'
    +'button.publier.sur{background:#7c2d12}'
    +'.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}'
    +'.sous{display:flex;gap:10px;min-width:0;color:var(--t2);font-size:12px}.sous span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}'
    +'.sous .alerte{white-space:normal;font-weight:600;font-size:13px;color:#b42318}.sombre .sous .alerte{color:#ff8a80}.sous .mot{color:var(--t)}'
    +'.versions{margin-top:6px;display:flex;flex-direction:column;gap:2px;max-height:40vh;overflow:auto;padding:4px;border:1px solid var(--b);border-radius:var(--r);background:var(--f)}'
    +'.versions button{justify-content:flex-start;height:auto;min-height:32px;padding:6px 10px;white-space:normal;text-align:left}.versions button:hover{background:var(--f2)}'
    +'.versions button.sur{background:#c2410c;color:#fff}'
    +'@media (max-width:560px){.rang{flex-wrap:wrap;row-gap:6px}.titre{flex:1 1 0}.sep{display:none}.outils{order:3;flex:1 1 100%;justify-content:space-between}}'
    +'@media (max-width:720px){.cote .mot{display:none}.cote{width:32px;padding:0}}';
  // Les icônes (traits 24×24, sans dépendance), une par sorte de bouton (IconeDuBouton).
  var ICONES={panneau:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',apercu:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    publier:'<path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M5 21h14"/>',offre:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
    site:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18"/>',domaine:'<text x="1" y="16" textLength="22" lengthAdjust="spacingAndGlyphs" font-size="11" font-weight="700" font-family="system-ui,sans-serif" fill="currentColor" stroke="none">www</text>',
    ordinateur:'<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>',telephone:'<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
    rafraichir:'<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/>',revenir:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    console:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'};
  var estPublier=function(x){return x.do==='publish'||x.icon==='offre';};
  function icone(nom){var d=ICONES[nom];if(!d)return null;var g=document.createElementNS('http://www.w3.org/2000/svg','svg');g.setAttribute('viewBox','0 0 24 24');g.setAttribute('fill','none');g.setAttribute('stroke','currentColor');
    g.setAttribute('stroke-width','1.8');g.setAttribute('stroke-linecap','round');g.setAttribute('stroke-linejoin','round');g.setAttribute('aria-hidden','true');g.innerHTML=d;return g;}
  // forme : 'ico' (l'icône seule, le mot en infobulle et pour les lecteurs d'écran), 'cote' (bordé, le mot visible), 'publier'.
  function bouton(x,t,clic,forme){var y=el('button',{class:forme||'',type:'button',onclick:clic});var g=icone(x.icon);if(g)y.appendChild(g);
    if(forme==='ico'){y.setAttribute('title',t);y.appendChild(el('span',{class:'sr',texte:t}));}else y.appendChild(el('span',{class:'mot',texte:t}));return y;}
  // Les jetons de l'hôte (couleurs, police, arrondis) et son thème, posés sur la barre à chaque dessin.
  var hoteVars={},theme=null;
  function lireLHote(h){if(!h)return;if(h.styles&&h.styles.variables)hoteVars=h.styles.variables;if(h.theme)theme=h.theme;}
  function sombre(){return theme?theme==='dark':!!(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);}
  function laBarre(f,message,alerte){
    if(!document.body)document.documentElement.appendChild(document.createElement('body'));
    var hote=document.getElementById('vavi-barre');if(!hote){hote=el('div',{id:'vavi-barre'});document.documentElement.appendChild(hote);hote.attachShadow({mode:'open'});}
    for(var k in hoteVars){if(/^--/.test(k)&&typeof hoteVars[k]==='string')hote.style.setProperty(k,hoteVars[k]);}
    var ombre=hote.shadowRoot;ombre.textContent='';ombre.appendChild(el('style',{texte:STYLE}));
    var b=el('div',{class:sombre()?'barre sombre':'barre',role:'toolbar','aria-label':'vavi'});
    // LES BOUTONS VIENNENT DE LA FICHE (lesBoutonsDeLaFiche, 26/11) : l'hôte garde cette page, le serveur décide.
    var rang=el('div',{class:'rang'}),titre=el('div',{class:'titre'}),outils=el('div',{class:'outils'}),sous=el('div',{class:'sous'});
    titre.appendChild(el('span',{class:'nom',texte:f.name||'vavi'}));
    var etat=f.building?'construit':f.state==='en_ligne'?'en_ligne':f.state==='a_publier'?'a_publier':'rien';
    titre.appendChild(el('span',{class:'puce '+etat,role:'status',texte:etat==='construit'?T.enCours:etat==='en_ligne'?T.enLigne:etat==='a_publier'?T.puceAPublier:T.puceRien}));
    rang.appendChild(titre);
    // Un refus se lit d'abord (Antoine, 27/11 : « pas assez visible ») : en gras, en rouge, sur sa ligne.
    if(message)sous.appendChild(el('span',{class:alerte?'alerte':'mot',role:alerte?'alert':'status',texte:message}));
    else if(f.building&&f.work_session)sous.appendChild(el('span',{texte:T.construit+' '+f.work_session}));
    // Le site en ligne, dit à chaque lecture (27/11) : son adresse, et où brancher son nom de domaine.
    if(f.online_note){var on=fr?f.online_note.fr:f.online_note.en;sous.appendChild(el('span',{title:on,texte:on}));}
    if(!f.app_html&&!f.app_html_unchanged&&!f.building)sous.appendChild(el('span',{texte:f.preview_url?T.attente:T.sansApercu}));
    // La vue : ordinateur ou téléphone, un commutateur à deux cases (l'une enfoncée).
    if(ecrite){var seg=el('div',{class:'seg',role:'group'});['ordinateur','telephone'].forEach(function(v){
      var y=bouton({icon:v},T[v],function(){if(forme===v)return;forme=v;peindre();laBarre(derniere);},'ico');y.setAttribute('aria-pressed',forme===v?'true':'false');seg.appendChild(y);});
      outils.appendChild(seg);outils.appendChild(el('span',{class:'sep'}));}
    if(f.app_html)outils.appendChild(bouton({icon:'rafraichir'},T.rafraichir,recharger,'ico'));
    var passees=(f.versions||[]).filter(function(x){return x.version!==f.version;});
    if(passees.length){var rv=bouton({icon:'revenir'},T.revenir,function(){choix=!choix;aConfirmer=null;laBarre(derniere);},'ico');rv.setAttribute('aria-expanded',choix?'true':'false');outils.appendChild(rv);}
    var publier=null,cote=null;
    (f.buttons||[]).forEach(function(x){var t=(x.label&&(fr?x.label.fr:x.label.en))||'';
      if(estPublier(x)&&x.note){var nt=fr?x.note.fr:x.note.en;sous.appendChild(el('span',{class:'mot',title:nt,texte:nt}));}
      if(x.do==='link'&&x.url){var y=bouton(x,t,function(){lien(x.url);},estPublier(x)?'publier':'ico');if(estPublier(x))publier=y;else outils.appendChild(y);}
      // « Afficher à droite » tant que la fiche est dans la conversation ; le panneau ouvert, il disparaît.
      if(x.do==='panel'&&modeCourant!=='fullscreen'&&modeCourant!=='pip')cote=bouton(x,t,function(){mode(modes.indexOf('fullscreen')>=0||!modes.length?'fullscreen':'pip');},'cote');
      // Deux clics, dans la vue : le cadre de l'hôte peut interdire window.confirm (bac à sable sans « allow-modals »).
      if(x.do==='publish')publier=bouton(x,t,function(e){var y=e.currentTarget;
        if(!y.dataset.sur){y.dataset.sur='1';y.classList.add('sur');y.lastChild.textContent=T.publierQ;return;}
        y.disabled=true;outil('vavi_mettre_en_ligne',{project:f.id,geste:JETON})
          .then(function(r){garde={texte:T.publie,jusqua:Date.now()+120000};montrer(r.fiche,T.publie);}).catch(function(z){montrer(f,T.erreur+' '+z.message,true);});},'publier');});
    if(cote){outils.appendChild(el('span',{class:'sep'}));outils.appendChild(cote);}
    if(outils.childNodes.length)rang.appendChild(outils);if(publier)rang.appendChild(publier);
    b.appendChild(rang);
    // Ce que l'hôte a répondu au clic sur « Afficher à droite », lisible sans la console du navigateur (26/11).
    if(panneauRefuse)sous.appendChild(el('span',{texte:T.panneauNon}));
    if(sous.childNodes.length)b.appendChild(sous);
    // REVENIR EN ARRIÈRE (Antoine, 30/11 : le bouton n'était que dans la console) : les dernières versions, deux clics,
    // comme Publier ; le serveur rejoue « Revenir à cet état » de la console (une version nouvelle, rien de perdu).
    if(choix&&passees.length){var l=el('div',{class:'versions'});passees.forEach(function(x){
      var y=bouton({},aConfirmer===x.version?T.confirmer+' '+x.version:T.versionN+' '+x.version+(x.why?' · '+String(x.why).slice(0,90):''),function(){
        if(aConfirmer!==x.version){aConfirmer=x.version;laBarre(derniere);return;}
        y.disabled=true;outil('vavi_revenir',{project:f.id,geste:JETON,version:x.version})
          .then(function(r){choix=false;aConfirmer=null;montrer(r.fiche,T.revenu+' '+x.version+(r.preview==='designe'?'.':'. '+T.aConstruire));})
          .catch(function(z){aConfirmer=null;montrer(f,T.erreur+' '+z.message,true);});});
      if(aConfirmer===x.version)y.classList.add('sur');l.appendChild(y);});b.appendChild(l);}
    ombre.appendChild(b);
    setTimeout(function(){hauteur=b.offsetHeight;caler();},30);
    if(!veille&&window.MutationObserver){veille=new MutationObserver(function(){clearTimeout(veilleMinuteur);veilleMinuteur=setTimeout(decaler,150);});
      veille.observe(document.body,{childList:true,subtree:true});}
  }
  // LA BARRE AU-DESSUS DE L'APERÇU (Antoine, 30/11 : en bas, la zone de réponse de Claude la recouvrait) : fixe en haut,
  // la page poussée dessous ; un en-tête collé en haut par l'app (sticky ou fixed, top 0) est descendu sous la barre,
  // dans la vue seule (le fichier de l'app n'est pas touché, le site en ligne non plus).
  var hauteur=0,veille=null,veilleMinuteur=null;
  function decaler(){if(!hauteur||!document.body)return;var n=document.body.getElementsByTagName('*');
    for(var i=0;i<n.length&&i<4000;i++){var x=n[i];if(x.id==='vavi-barre')continue;var c=getComputedStyle(x);
      if((c.position==='sticky'||c.position==='fixed')&&(x.dataset.vaviTop||parseFloat(c.top)===0)){x.dataset.vaviTop='1';x.style.top=(hauteur/z)+'px';}}}
  // PENDANT QUE CLAUDE CONSTRUIT (Antoine, 26/11 : la vue s'ouvre dès la création, dit l'avancement, puis devient
  // l'aperçu) : avant le premier aperçu, ce que le chantier a déjà fait, version par version ; la fiche est relue toutes
  // les 5 s tant que le chantier est ouvert (45 min au plus), et l'aperçu nouveau remplace l'ancien de lui-même.
  function lAvancement(f){var v=document.getElementById('vue');if(!v)return;v.textContent='';
    v.appendChild(el('strong',{texte:f.name||''}));
    if(f.building)v.appendChild(el('p',{role:'status',texte:T.construit+' '+(f.work_session||'')}));
    v.appendChild(el('p',{class:'doux',texte:f.building?T.prepare:T.sansApercu}));
    var l=el('ol',{reversed:'reversed'});(f.versions||[]).forEach(function(x){l.appendChild(el('li',{texte:T.version+' '+x.version+' · '+(x.why||'')}));});
    if(l.childNodes.length)v.appendChild(l);}
  // Le « C'est en ligne » du clic reste deux minutes (27/11 : la relecture suivante l'effaçait).
  // L'APERÇU MONTRÉ EST LE DERNIER (Antoine, 03/12 : la fiche montrait une version d'avant, sans « Fonction » ni
  // « Téléphone », alors que l'aperçu les avait) : la vue dit au serveur l'empreinte de l'aperçu qu'elle AFFICHE, jamais
  // celle de la dernière fiche lue. Avant, une page d'aperçu qui n'arrivait pas une fois (app_html vide) marquait quand
  // même l'empreinte nouvelle comme connue : le serveur répondait ensuite « inchangé » et l'ancienne version restait.
  var garde=null,montree=null;
  function montrer(f,message,alerte){var avant=derniere;derniere=f;
    if(!message&&garde&&Date.now()<garde.jusqua)message=garde.texte;
    if(f.app_html){ecrire(f.app_html);montree=f.preview_fingerprint||null;}
    else if(f.app_html_unchanged&&avant&&ecrite){f.app_html=avant.app_html;}
    else lAvancement(f);
    laBarre(f,message,alerte);if(!f.app_html)setTimeout(taille,50);
    suivre(f);
  }
  var debutDuSuivi=Date.now(),minuteur=null;
  // Elle suit sans fin (Antoine, 03/12) : vite pendant un chantier, toutes les 15 s les 45 premières minutes, puis chaque
  // minute ; avant, elle s'arrêtait après 45 min et gardait l'aperçu d'alors, même après une modification.
  function suivre(f){if(minuteur)clearTimeout(minuteur);minuteur=null;
    if(!projet)return;
    // UNE SEULE VUE PAR CONVERSATION (Antoine, 26/11 : « je vois 2 fois le rendu dans le même message ») : seuls create_project
    // et get_project_state la portent, et elle suit le projet elle-même, vite pendant un chantier, lentement sinon.
    minuteur=setTimeout(function(){minuteur=null;relire();},f.building?5000:Date.now()-debutDuSuivi>45*60000?60000:15000);}
  function relire(){if(!projet)return;outil('vavi_fiche_du_projet',{project:projet,geste:JETON,known:montree||undefined})
    .then(function(f){montrer(f);},function(){if(derniere)suivre(derniere);});}
  // LE PANNEAU S'OUVRE DE LUI-MÊME (Antoine, 26/11 : « comme Claude Design ») : la ressource de la vue déclare
  // preferredDisplayMode: 'fullscreen' et c'est l'HÔTE qui ouvre le panneau, une fois, quand la vue démarre (Claude.ai, 01/12 :
  // il refuse une demande d'affichage qui ne suit pas un clic ou une touche ; il n'ouvre pas non plus le panneau dans une
  // fenêtre étroite, ni si la personne l'a fermé dans cette conversation). Ce qu'il remplace : la demande
  // ui/request-display-mode envoyée au chargement (26/11), toujours refusée. « Afficher à droite » la fait sur un clic.
  var modeCourant=null;
  function charger(id){projet=id;debutDuSuivi=Date.now();outil('vavi_fiche_du_projet',{project:id,geste:JETON}).then(function(f){montrer(f);})
    .catch(function(x){var v=document.getElementById('vue');if(v)v.textContent=T.erreur+' '+x.message;taille();});}
  function recevoir(e){var m=e.data;if(!m||m.jsonrpc!=='2.0')return;
    if(m.id!=null&&attendus[m.id]){var a=attendus[m.id];delete attendus[m.id];if(m.error)a.non(new Error(m.error.message));else a.ok(m.result);return;}
    if(m.method==='ui/notifications/tool-input'){var a2=(m.params&&m.params.arguments)||{};if(a2.project){entree=a2.project;if(!projet)charger(a2.project);}}
    if(m.method==='ui/notifications/tool-result'){var s=(m.params&&m.params.structuredContent)||{};var id=s.project||s.id||entree;if(id)charger(id);}
    if(m.method==='ui/notifications/host-context-changed'&&m.params){if(m.params.displayMode)modeCourant=m.params.displayMode;lireLHote(m.params);if(derniere)laBarre(derniere);}
    if(m.method==='ui/resource-teardown'&&m.id!=null)window.parent.postMessage({jsonrpc:'2.0',id:m.id,result:{}},'*');
  }
  ecouter();
  envoyer('ui/initialize',{protocolVersion:'2026-01-26',appInfo:{name:'vavi',version:'1'},clientInfo:{name:'vavi',version:'1'},appCapabilities:{availableDisplayModes:['inline','fullscreen','pip']}})
    .then(function(r){modes=(r&&r.hostContext&&r.hostContext.availableDisplayModes)||[];modeCourant=(r&&r.hostContext&&r.hostContext.displayMode)||null;lireLHote(r&&r.hostContext);if(derniere)laBarre(derniere);noter('modes de l’hôte',JSON.stringify(modes),'affichage',modeCourant);envoyer('ui/notifications/initialized',{},true);taille();}).catch(function(x){noter('initialisation refusée',x&&x.message);taille();});
})();
</script></body></html>`;
}
