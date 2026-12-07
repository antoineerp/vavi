/**
 * « Un branchement par client » (Antoine, 06/12 : un freelance qui lance un projet ne doit rien emporter d'un autre) :
 * chaque branchement est un connecteur de Claude à lui, qui n'ouvre qu'un projet (`lib/mcp/la-portee.ts`). La page dit
 * aussi, sans rien promettre, ce que vavi ne tient pas : la mémoire de Claude.ai elle-même.
 */
import { adresseDuBranchement, type Branchement } from '@/lib/mcp/la-portee';
import { lienDInstallation } from '@/lib/mcp/l-adresse';
import { creerUnBranchement, retirerUnBranchement } from './branchements';

const MOTS = {
  fr: { titre: 'Un branchement par client', intro: 'Pour un client, créez un connecteur de Claude qui n’ouvre que son projet : dans la conversation où il sert, Claude ne voit, ne lit et ne modifie aucun autre de vos projets. C’est le serveur de vavi qui le refuse, pas une consigne.',
    nouveau: 'Un nouveau client (le projet que Claude va créer)', creer: 'Créer le branchement', ajouter: 'Ajouter à Claude', retirer: 'Retirer', aCreer: 'projet à créer par Claude', adresse: 'Adresse du connecteur',
    cree: 'Branchement créé. Cliquez « Ajouter à Claude » : Claude ouvre sa fenêtre d’ajout de connecteur, nom et adresse remplis.', retire: 'Branchement retiré : Claude n’y a plus accès.', echec: 'Le branchement n’a pas pu être enregistré. Réessayez.',
    claudeTitre: 'Et la mémoire de Claude ?', claude: [
      'vavi ne contrôle pas la mémoire de Claude.ai. Pour la cloisonner de votre côté :',
      'un Projet Claude par client (chaque Projet garde sa propre mémoire) ;',
      'dans chaque conversation, n’activez que le connecteur vavi de ce client (menu des connecteurs) ;',
      'pour un cloisonnement complet, dans Claude › Paramètres › Fonctionnalités, coupez la mémoire et la recherche dans les conversations passées, ou travaillez en conversation privée.',
      'L’offre gratuite de Claude n’accepte qu’un seul connecteur personnalisé.'] },
  en: { titre: 'One connection per client', intro: 'For a client, create a Claude connector that opens their project only: in the conversation where it is used, Claude cannot see, read or change any of your other projects. vavi’s server refuses it; it is not an instruction.',
    nouveau: 'A new client (the project Claude will create)', creer: 'Create the connection', ajouter: 'Add to Claude', retirer: 'Remove', aCreer: 'project to be created by Claude', adresse: 'Connector address',
    cree: 'Connection created. Click “Add to Claude”: Claude opens its add-connector window, name and address filled in.', retire: 'Connection removed: Claude no longer has access.', echec: 'The connection could not be saved. Try again.',
    claudeTitre: 'What about Claude’s memory?', claude: [
      'vavi does not control Claude.ai’s memory. To keep it apart on your side:',
      'one Claude Project per client (each Project keeps its own memory);',
      'in each conversation, turn on only that client’s vavi connector (connectors menu);',
      'for a full wall, in Claude › Settings › Capabilities, turn off memory and the search of past chats, or use an incognito chat.',
      'The free Claude plan allows one custom connector only.'] },
} as const;

export function LesBranchements({ langue, branchements, projets, etat }: {
  langue: 'fr' | 'en'; branchements: readonly Branchement[]; projets: readonly { readonly id: string; readonly nom: string }[]; etat?: string;
}) {
  const m = MOTS[langue];
  const nomDe = (id: string | null) => (id ? projets.find((p) => p.id === id)?.nom ?? '—' : null);
  return (
    <section className="panneau" id="branchements" style={{ marginTop: '1rem' }} aria-labelledby="branchements-titre">
      <div className="panneau-tete"><div><h2 id="branchements-titre">{m.titre}</h2><p className="attenue">{m.intro}</p></div></div>
      {etat === 'retire' && <p role="status">{m.retire}</p>}
      {etat === 'echec' && <p role="alert">{m.echec}</p>}
      {etat && etat !== 'retire' && etat !== 'echec' && branchements.some((b) => b.attache === etat) && <p role="status">{m.cree}</p>}
      <form action={creerUnBranchement}>
        <select name="projet" defaultValue="nouveau" aria-label={m.titre}>
          <option value="nouveau">{m.nouveau}</option>
          {projets.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
        </select>{' '}
        <button type="submit">{m.creer}</button>
      </form>
      {branchements.length > 0 && <ul className="liste">{branchements.map((b) => {
        const nom = nomDe(b.projet);
        const adresse = adresseDuBranchement(b.attache);
        return (
          <li key={b.attache}>
            <span><strong>{nom ?? m.aCreer}</strong><br /><span className="attenue">{m.adresse} : <code>{adresse}</code></span></span>
            <span>
              <a className="bouton" href={lienDInstallation(adresse, `vavi · ${(nom ?? (langue === 'fr' ? 'nouveau client' : 'new client')).slice(0, 40)}`)} target="_blank" rel="noopener noreferrer">{m.ajouter}</a>{' '}
              <form action={retirerUnBranchement.bind(null, b.attache)} style={{ display: 'inline' }}><button type="submit" className="discret danger">{m.retirer}</button></form>
            </span>
          </li>
        );
      })}</ul>}
      <h3>{m.claudeTitre}</h3>
      <p className="attenue">{m.claude[0]}</p>
      <ul>{m.claude.slice(1, 4).map((x) => <li key={x}>{x}</li>)}</ul>
      <p className="attenue">{m.claude[4]}</p>
    </section>
  );
}
