/**
 * L'INVITÉ AVEC SON CLAUDE (Antoine, 20/12) — dans « Projets partagés avec vous », pour un projet où le propriétaire a
 * coché « Modifier l'app avec son propre Claude » : brancher vavi dans SON compte Claude (Claude.ai, ou Claude Code par
 * une commande), sur ce projet seul (`lib/mcp/la-portee.ts`).
 */
import { adresseDuBranchement, type Branchement } from '@/lib/mcp/la-portee';
import { lienDInstallation } from '@/lib/mcp/l-adresse';
import { brancherMonClaude, retirerUnBranchement } from './branchements';

const MOTS = {
  fr: { brancher: 'Brancher mon Claude sur ce projet', ajouter: 'Ajouter à Claude.ai', code: 'Dans Claude Code :', retirer: 'Retirer',
    dit: 'Votre Claude pourra modifier ce projet et le mettre en ligne, et rien d’autre. Votre conversation est sur votre abonnement Claude (l’offre gratuite n’accepte qu’un connecteur personnalisé).' },
  en: { brancher: 'Connect my Claude to this project', ajouter: 'Add to Claude.ai', code: 'In Claude Code:', retirer: 'Remove',
    dit: 'Your Claude can change this project and put it online, nothing else. Your conversation runs on your Claude plan (the free plan allows one custom connector only).' },
} as const;

/** PURE — la commande qui ajoute ce branchement à Claude Code (`claude mcp add`, transport HTTP). */
export const laCommandeDeClaudeCode = (nom: string, adresse: string): string =>
  `claude mcp add --transport http vavi-${nom.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'projet'} ${adresse}`;

export function MonClaudeSurUnProjetPartage({ langue, projet, nom, branchements }: {
  langue: 'fr' | 'en'; projet: string; nom: string; branchements: readonly Branchement[];
}) {
  const m = MOTS[langue];
  const miens = branchements.filter((b) => b.invite && b.projet === projet);
  return (
    <div style={{ marginTop: '0.5rem' }}>
      <p className="attenue">{m.dit}</p>
      {miens.map((b) => {
        const adresse = adresseDuBranchement(b.attache);
        return (
          <div key={b.attache} className="ligne" style={{ flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
            <a className="bouton" href={lienDInstallation(adresse, `vavi · ${nom.slice(0, 40)}`)} target="_blank" rel="noopener noreferrer">{m.ajouter}</a>
            <span className="attenue">{m.code} <code>{laCommandeDeClaudeCode(nom, adresse)}</code></span>
            <form action={retirerUnBranchement.bind(null, b.attache)} style={{ display: 'inline' }}><button type="submit" className="discret danger petit">{m.retirer}</button></form>
          </div>
        );
      })}
      {miens.length === 0 && <form action={brancherMonClaude.bind(null, projet)}><button type="submit">{m.brancher}</button></form>}
    </div>
  );
}
