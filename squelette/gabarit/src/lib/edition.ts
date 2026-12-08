/**
 * L'édition dans l'aperçu : l'app désigne, la plateforme écrit. Quand la plateforme l'encadre et le demande, l'app
 * souligne ce qui se survole et dit ce qui a été cliqué : une photo par son nom (`data-image`), ou le texte vu et, quand
 * le build l'a posé, où il vit dans le code (`data-texte`). Elle n'écoute que l'origine de la plateforme, et seulement dans un cadre ; ailleurs, rien ne se passe.
 * Pour la mise en page (`quoi: 'sections'`, 08/12), elle désigne la section réglable entière (`data-section`, `lib/sections`) et
 * dit ses réglages.
 */
type Cible = { readonly el: HTMLElement; readonly image?: string; readonly texte?: string; readonly source?: string };

/** La section réglable qui contient le clic : son nom et ses réglages (défauts et valeurs), tels que la brique les a posés. */
function sectionDe(depart: EventTarget | null): { readonly el: HTMLElement; readonly nom: string; readonly reglages: unknown } | null {
  const el = depart instanceof Element ? depart.closest('[data-section]') : null;
  if (!(el instanceof HTMLElement) || !el.dataset.section) return null;
  try { return { el, nom: el.dataset.section, reglages: JSON.parse(el.dataset.reglages ?? '{}') as unknown }; } catch { return null; }
}

function origineDeLaPlateforme(): string | null {
  try {
    // La console de vavi, à son origine (l'app est servie à son propre hôte) ; sinon la plateforme qui sert l'app. L'espace
    // du client, à l'hôte du site (`/manage`, 30/11, `__VAVI_EDITEURS__`, séparés d'espaces), quand c'est lui qui encadre.
    const laConsole = window.__VAVI_CONSOLE__;
    const parent = window.location.ancestorOrigins?.[0];
    const editeurs = (window.__VAVI_EDITEURS__ ?? '').split(/\s+/).filter(Boolean).map((x) => new URL(x).origin);
    if (parent !== undefined && editeurs.includes(parent)) return parent;
    if (laConsole) return new URL(laConsole).origin;
    const url = window.__VAVI_API_URL__;
    return url ? new URL(url).origin : window.location.origin;
  } catch {
    return null;
  }
}

/** Une photo de l'app (`data-image`), sinon l'élément le plus proche du clic qui porte un texte à lui. */
function cibleDe(depart: EventTarget | null): Cible | null {
  const image = depart instanceof Element ? depart.closest('[data-image]') : null;
  if (image instanceof HTMLElement && image.dataset.image) return { el: image, image: image.dataset.image };
  let n: HTMLElement | null = depart instanceof HTMLElement ? depart : depart instanceof Element ? depart.parentElement : null;
  while (n && n !== document.body) {
    const aDuTexte = Array.from(n.childNodes).some((c) => c.nodeType === Node.TEXT_NODE && (c.textContent ?? '').trim().length > 0);
    if (aDuTexte) return { el: n, texte: (n.innerText || n.textContent || '').trim().slice(0, 5000), ...(n.dataset.texte ? { source: n.dataset.texte } : {}) };
    n = n.parentElement;
  }
  return null;
}

/** Le `data-texte` le plus proche avant l'élément, et le plus proche après, dans l'ordre de la page. */
function lesVoisinsSitues(el: HTMLElement): { avant?: string; apres?: string } {
  let avant: string | undefined, apres: string | undefined;
  for (const x of Array.from(document.querySelectorAll<HTMLElement>('[data-texte]'))) {
    if (x === el || x.contains(el) || el.contains(x)) continue;
    const ou = el.compareDocumentPosition(x);
    if (ou & Node.DOCUMENT_POSITION_PRECEDING) avant = x.dataset.texte;
    else if (ou & Node.DOCUMENT_POSITION_FOLLOWING && apres === undefined) apres = x.dataset.texte;
  }
  return { ...(avant ? { avant } : {}), ...(apres ? { apres } : {}) };
}

export function ecouterLEdition(): void {
  if (typeof window === 'undefined' || window.parent === window) return;
  const origine = origineDeLaPlateforme();
  if (origine === null) return;
  // Écrite dans un autre cadre que la console (la fiche de vavi dans Claude, 26/11) : rien à dire à la console, qui n'est
  // pas là ; chaque message partait vers une origine absente et le navigateur le notait en erreur.
  const parent = window.location.ancestorOrigins?.[0];
  if (parent !== undefined && parent !== origine) return;
  let actif = false;
  let sections = false;
  let survole: HTMLElement | null = null;
  const style = document.createElement('style');
  style.textContent = '[data-edition-survol]{outline:2px dashed currentColor !important;outline-offset:3px !important;cursor:pointer !important}';
  const dire = (message: Record<string, unknown>) => window.parent.postMessage(message, origine);
  const survoler = (e: MouseEvent) => {
    const c = sections ? sectionDe(e.target) : cibleDe(e.target);
    if (survole && survole !== c?.el) survole.removeAttribute('data-edition-survol');
    survole = c?.el ?? null;
    survole?.setAttribute('data-edition-survol', '');
  };
  const cliquer = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (sections) {
      const s = sectionDe(e.target);
      const titre = s?.el.querySelector('h1, h2, h3')?.textContent?.trim().slice(0, 200);
      dire({ type: 'EDITION_SECTION', chemin: window.location.pathname, ...(s ? { nom: s.nom, reglages: s.reglages, ...(titre ? { titre } : {}) } : {}) });
      return;
    }
    const c = cibleDe(e.target);
    // Où est la cible, pour « Montrer à Claude » dans la console : la page, son titre, la section qui la contient.
    const section = c?.el.closest('section, header, footer, aside, article')?.querySelector('h1, h2, h3')?.textContent?.trim().slice(0, 200);
    const ou = { chemin: window.location.pathname, titreDeLaPage: document.title.slice(0, 200), ...(section ? { section } : {}) };
    // Un texte sans `data-texte` (un prix, un titre passé à un composant, 02/12) : ses voisins situés, juste avant et juste
    // après dans la page, disent à la plateforme entre quels textes du code il est écrit.
    const voisins = c && !c.image && !c.source ? lesVoisinsSitues(c.el) : {};
    if (c) dire({ type: 'EDITION_CIBLE', ...ou, ...(c.image ? { image: c.image } : { texte: c.texte ?? '', ...(c.source ? { source: c.source } : {}), ...voisins }) });
  };
  window.addEventListener('message', (e) => {
    if (e.origin !== origine || e.source !== window.parent) return;
    const d = e.data as { type?: unknown; actif?: unknown; quoi?: unknown } | null;
    if (!d || d.type !== 'EDITION_VISUELLE') return;
    sections = d.quoi === 'sections';
    style.textContent = sections
      ? '[data-section]{outline:1px dashed color-mix(in oklab,currentColor 35%,transparent);outline-offset:-1px}[data-edition-survol]{outline:2px dashed currentColor !important;outline-offset:-2px !important;cursor:pointer !important}'
      : '[data-edition-survol]{outline:2px dashed currentColor !important;outline-offset:3px !important;cursor:pointer !important}';
    if (d.actif === true && !actif) {
      actif = true;
      document.head.appendChild(style);
      document.addEventListener('mouseover', survoler, true);
      document.addEventListener('click', cliquer, true);
    } else if (d.actif !== true && actif) {
      actif = false;
      style.remove();
      survole?.removeAttribute('data-edition-survol');
      survole = null;
      document.removeEventListener('mouseover', survoler, true);
      document.removeEventListener('click', cliquer, true);
    }
    dire({ type: 'EDITION_PRETE', actif });
  });
  dire({ type: 'EDITION_DISPONIBLE' });
}
