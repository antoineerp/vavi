/** Les adresses publiques du serveur MCP de vavi, tirées de `NEXT_PUBLIC_APP_URL` (jamais devinées de la requête). */
export const adresseDeLaPlateforme = (env: Readonly<Record<string, string | undefined>> = process.env): string =>
  (env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');

export const CHEMIN_MCP = '/api/mcp';
export const PAGE_D_AUTORISATION = '/oauth/autoriser';
export const adresseMcp = (base = adresseDeLaPlateforme()): string => `${base}${CHEMIN_MCP}`;
export const metadonneesDeLaRessource = (base = adresseDeLaPlateforme()): string => `${base}/.well-known/oauth-protected-resource${CHEMIN_MCP}`;

/** Le lien qui ouvre dans Claude.ai la fenêtre « Ajouter un connecteur personnalisé », nom et adresse déjà remplis : la
 * personne relit et confirme (claude.com/docs/connectors/building/directory-vs-custom). Remplace l'adresse à copier-coller
 * dans les réglages, qui reste l'issue de secours. */
export const lienDInstallation = (adresse = adresseMcp(), nom = 'vavi'): string =>
  `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=${encodeURIComponent(nom)}&connectorUrl=${encodeURIComponent(adresse)}`;

/** Le lien « Ouvrir dans Claude » d'un projet (Antoine, 02/12 : « dans un projet visible dans vavi on doit pouvoir cliquer
 * sur un bouton et ouvrir le projet dans [Claude] ») : une conversation neuve de Claude.ai, la demande déjà écrite
 * (`?q=`), qui nomme le projet par son nom et son identifiant ; Claude appelle alors vavi et montre la fiche. La personne
 * relit et envoie. Remplace le bouton « Nouveau » seul, qui laissait la personne retrouver le projet à la main. */
export const lienPourOuvrirDansClaude = (projet: { readonly id: string; readonly nom?: string }, langue: 'fr' | 'en'): string => {
  const nom = (projet.nom ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
  const demande = langue === 'fr'
    ? `Avec vavi, ouvre mon projet ${nom ? `« ${nom} » ` : ''}(${projet.id}) et montre-moi sa fiche.`
    : `With vavi, open my project ${nom ? `"${nom}" ` : ''}(${projet.id}) and show me its card.`;
  return `https://claude.ai/new?q=${encodeURIComponent(demande)}`;
};

/** Quand la fiche ne s'affiche pas là où Claude travaille (Antoine, 02/12 : dans un projet Claude.ai à fils, vavi a
 * construit le site mais la fiche n'est pas montrée, « il aurait été plus simple que Claude demande s'il veut le rendu
 * vavi et passe en mode conversation ») : le lien qui ouvre une conversation ordinaire, où la fiche se montre, rendu à
 * Claude avec chaque build vert pour qu'il l'offre en une ligne. Claude ne change pas de mode lui-même ; il donne le lien. */
export const laFicheAilleurs = (projet: { readonly id: string; readonly nom?: string }) => ({
  fr: lienPourOuvrirDansClaude(projet, 'fr'),
  en: lienPourOuvrirDansClaude(projet, 'en'),
  when: 'If the vavi project card (live preview and buttons) does not show in this chat, as in a thread of a Claude project, ask the person once whether they want the preview here, and give the link in their language: it opens a normal Claude conversation where the card shows.',
});
