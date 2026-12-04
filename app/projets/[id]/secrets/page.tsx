/** /projets/<id>/secrets — les clés secrètes de l'app : posées ici, chiffrées, leurs noms seuls montrés. */
import { poserUnSecret, retirerUnSecret } from '../gestes';
import { connecteurDuSecret } from '@/lib/connecteurs/les-connecteurs';
import { PREFIXE_DU_CLIENT } from '@/lib/connecteurs/l-autorisation';
import { PREFIXE_DU_CALENDRIER } from '@/lib/calendriers/les-calendriers';
import { leProjet, ERREURS } from '../le-projet';
import { SECRET_DES_APPELS_ENTRANTS } from '@/lib/agents/l-appel-entrant';
import Link from 'next/link';
import { SECRET_DE_L_IA } from '@/lib/capacites/l-ia';
import { EXPEDITEUR, ORDRE, SECRETS_DU_COURRIEL } from '@/lib/capacites/le-courriel';
import { SECRETS_DU_SMS } from '@/lib/capacites/le-sms';

/** Les noms que vavi lit lui-même (Antoine, 02/12 : « la page secret ne sert à rien ? ») : tirés des capacités, jamais
 * recopiés. Un autre nom n'est lu par rien : un service que l'app appelle à sa façon se branche dans Connecteurs. */
const LES_NOMS_LUS = [
  { fr: 'L’IA de l’app (ses agents, ses réponses)', en: 'The app’s AI (its agents, its answers)', noms: [SECRET_DE_L_IA] },
  { fr: 'Les e-mails de l’app (un seul fournisseur suffit, plus l’adresse d’envoi)', en: 'The app’s emails (one provider is enough, plus the sender address)', noms: [...ORDRE.flatMap((f) => SECRETS_DU_COURRIEL[f]), EXPEDITEUR] },
  { fr: 'Les SMS et le téléphone', en: 'Text messages and phone', noms: [...SECRETS_DU_SMS] },
] as const;
const LUS = new Set<string>(LES_NOMS_LUS.flatMap((g) => g.noms));

export const dynamic = 'force-dynamic';

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const q = await searchParams;
  const { c, t } = await leProjet(id, 'secrets');
  const fr = c.langue === 'fr';
  // Les connecteurs (et les clients OAuth du propriétaire) ont leur écran : leurs secrets n'apparaissent pas ici.
  const tous = await c.projets.nomsDesSecrets(c.compte, id);
  const secrets = tous.lu ? { lu: true as const, valeur: tous.valeur.filter((n) => connecteurDuSecret(n) === null && !n.startsWith(PREFIXE_DU_CLIENT) && !n.startsWith(PREFIXE_DU_CALENDRIER) && n !== SECRET_DES_APPELS_ENTRANTS) } : tous;
  const message = q.fait === 'secret' && q.nom ? t.secretPose(q.nom) : q.fait === 'secret_remplace' && q.nom ? t.secretRemplace(q.nom) : q.fait === 'secret_retire' && q.nom ? t.secretRetire(q.nom) : q.erreur ? `${t.erreur} ${ERREURS[q.erreur]?.[c.langue] ?? q.erreur}` : null;
  return (
    <main className="console">
      <h1>{t.secrets}</h1>
      <p className="attenue">{t.secretsExplication}</p>
      {message && <div className="carte" role="status">{message}</div>}
      <div className="carte">
        <p style={{ marginTop: 0 }}><strong>{fr ? 'Les noms que vavi lit' : 'The names vavi reads'}</strong></p>
        <ul className="liste">{LES_NOMS_LUS.map((g) => <li key={g.fr}>{fr ? g.fr : g.en} : {g.noms.map((n, i) => <span key={n}>{i ? ', ' : ''}<code>{n}</code>{secrets.lu && secrets.valeur.includes(n) ? ' ✓' : ''}</span>)}</li>)}</ul>
        <p className="attenue" style={{ marginBottom: 0 }}>{fr ? 'Un autre logiciel que l’app appelle (Firecrawl, n8n, votre ERP…) se branche dans ' : 'Another software the app calls (Firecrawl, n8n, your ERP…) is plugged in '}<Link href={`/projets/${id}/connecteurs`}>{fr ? 'Connecteurs' : 'Connectors'}</Link>{fr ? ' : sa clé y est gardée avec son adresse.' : ': its key is kept there with its address.'}</p>
      </div>
      <div className="carte">
        {secrets.lu && secrets.valeur.length > 0 ? <ul className="liste">{secrets.valeur.map((n) => (
          <li key={n}>
            <code>{n}</code>{!LUS.has(n) && <span className="attenue"> · {fr ? 'vavi ne lit pas ce nom : pour un autre service, passez par ' : 'vavi does not read this name: for another service, use '}<Link href={`/projets/${id}/connecteurs`}>{fr ? 'Connecteurs' : 'Connectors'}</Link></span>}
            {/* Remplacer : la valeur d'avant n'est jamais montrée, la nouvelle l'écrase. Supprimer : confirmé d'un second clic. */}
            <details>
              <summary>{t.remplacer}</summary>
              <form action={poserUnSecret.bind(null, id)} autoComplete="off">
                <input type="hidden" name="nom" value={n} />
                <input type="hidden" name="remplacer" value="oui" />
                <label htmlFor={`valeur-${n}`}>{t.nouvelleValeur}</label>
                <input autoComplete="new-password" data-1p-ignore data-lpignore="true" id={`valeur-${n}`} name="valeur" type="password" required />
                <button type="submit">{t.remplacer}</button>
              </form>
            </details>
            <details>
              <summary>{t.supprimer}</summary>
              <form action={retirerUnSecret.bind(null, id, n)}><button type="submit">{t.supprimerConfirmer(n)}</button></form>
            </details>
          </li>
        ))}</ul> : <p className="attenue">{t.aucunSecret}</p>}
        <form action={poserUnSecret.bind(null, id)} autoComplete="off">
          <label htmlFor="nom">{t.nom}</label>
          <input autoComplete="off" data-1p-ignore data-lpignore="true" id="nom" name="nom" required pattern="[A-Z][A-Z0-9_]{1,63}" />
          <label htmlFor="valeur">{t.valeur}</label>
          <input autoComplete="new-password" data-1p-ignore data-lpignore="true" id="valeur" name="valeur" type="password" required />
          <button type="submit">{t.poser}</button>
        </form>
      </div>
    </main>
  );
}
