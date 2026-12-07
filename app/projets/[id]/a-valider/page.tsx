/**
 * /projets/<id>/a-valider — « À valider » (Antoine, 29/11 : un directeur marketing et commercial dont les agents
 * prospectent, rien ne part seul). Les messages que les agents ont préparés : le propriétaire les relit, les corrige, les
 * envoie ou les écarte ; ceux déjà traités ; la liste des adresses qui ne veulent plus rien recevoir de l'app (suivi du
 * lien « ne plus recevoir », ou ajoutées ici).
 *
 * Ce qu'il remplace : le lien `mailto:` et le bouton « Je l'ai envoyé » qu'une app de prospection devait écrire elle-même.
 */
import { leProjet, ERREURS } from '../le-projet';
import { sansLaPlateforme } from '@/lib/projets/l-espace-du-client';
import { lesMessages } from '@/lib/demarchage/la-file-a-valider';
import { lOppositionSurSupabase } from '@/lib/demarchage/l-envoi-garde';
import { ajouterUneOpposition, ecarterLeMessage, envoyerLeMessage, retirerUneOpposition } from './gestes';

export const dynamic = 'force-dynamic';

const MOTS = {
  fr: {
    titre: 'À valider',
    explication: 'Vos agents préparent les premiers contacts et les relances ; rien ne part sans vous. Relisez, corrigez si besoin, puis envoyez ou écartez. vavi ajoute à chaque message un lien « ne plus recevoir » et n’écrit jamais à une adresse qui l’a suivi.',
    aucun: 'Aucun message n’attend. Un agent en prépare avec ctx.courriel.preparer : demandez à Claude « chaque lundi, prépare un courriel pour les nouveaux prospects ».',
    aucunIci: 'Aucun message n’attend. Quand un agent du site prépare un envoi (une lettre d’information, une relance…), il apparaît ici, et rien ne part sans vous.',
    par: (agent: string, d: string) => `préparé par « ${agent} » · ${d}`, a: 'À', sujet: 'Sujet', texte: 'Message',
    apres: (t: string, v: string) => `Quand il part : la ligne de « ${t} » passe à ${v}.`,
    envoyer: 'Envoyer', ecarter: 'Écarter', courriel: 'Courriel', sms: 'SMS',
    traites: 'Déjà traités', etat: { envoye: 'envoyé', ecarte: 'écarté', refuse: 'non envoyé', a_valider: 'à valider' } as Record<string, string>,
    opposition: 'Ne plus écrire à', oppositionAide: 'Ces adresses ne reçoivent plus aucun message de démarchage de l’app (courriel, SMS, appel). Une facture ou une confirmation part quand même. Ajoutez ici une personne qui vous a répondu « stop ».',
    personne: 'Personne pour l’instant.', ajouter: 'Ajouter', retirer: 'Retirer', adresse: 'Courriel ou téléphone',
    source: { lien: 'a suivi le lien', console: 'ajoutée ici', agent: 'notée par un agent' } as Record<string, string>,
    fait: {
      envoye: 'Le message est parti.', envoye_sans_ligne: 'Le message est parti, mais', ecarte: 'Le message est écarté.', deja: 'Ce message était déjà traité.',
      oppose: 'Ce message n’est pas parti : cette adresse a demandé à ne plus rien recevoir.', oppose_ajoute: 'L’adresse est ajoutée : elle ne recevra plus rien.', oppose_retire: 'L’adresse est retirée de la liste.',
    } as Record<string, string>,
    envoiRate: 'Le message n’est pas parti :',
  },
  en: {
    titre: 'To approve',
    explication: 'Your agents prepare first contacts and follow-ups; nothing leaves without you. Read, edit if needed, then send or set aside. vavi adds an “unsubscribe” link to each message and never writes to an address that used it.',
    aucun: 'No message is waiting. An agent prepares some with ctx.courriel.preparer: ask Claude “every Monday, prepare an email for the new prospects”.',
    aucunIci: 'No message is waiting. When one of the site’s agents prepares a send (a newsletter, a follow-up…), it shows here, and nothing leaves without you.',
    par: (agent: string, d: string) => `prepared by “${agent}” · ${d}`, a: 'To', sujet: 'Subject', texte: 'Message',
    apres: (t: string, v: string) => `When it leaves: the row of “${t}” becomes ${v}.`,
    envoyer: 'Send', ecarter: 'Set aside', courriel: 'Email', sms: 'SMS',
    traites: 'Already handled', etat: { envoye: 'sent', ecarte: 'set aside', refuse: 'not sent', a_valider: 'to approve' } as Record<string, string>,
    opposition: 'Do not write to', oppositionAide: 'These addresses no longer receive any marketing message from the app (email, SMS, call). An invoice or a confirmation still goes. Add here someone who answered “stop”.',
    personne: 'Nobody yet.', ajouter: 'Add', retirer: 'Remove', adresse: 'Email or phone',
    source: { lien: 'used the link', console: 'added here', agent: 'noted by an agent' } as Record<string, string>,
    fait: {
      envoye: 'The message left.', envoye_sans_ligne: 'The message left, but', ecarte: 'The message is set aside.', deja: 'This message was already handled.',
      oppose: 'This message did not leave: this address asked to receive nothing more.', oppose_ajoute: 'The address is added: it will receive nothing more.', oppose_retire: 'The address is removed from the list.',
    } as Record<string, string>,
    envoiRate: 'The message did not leave:',
  },
} as const;

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const q = await searchParams;
  // Sert aussi l'espace du client (07/12), à qui en a le droit : ni vavi ni Claude dans ses mots.
  const { c, t, date } = await leProjet(id, 'a-valider', { droit: 'a_valider' });
  const m = c.espace ? { ...sansLaPlateforme(MOTS[c.langue], c.qui, c.langue), aucun: MOTS[c.langue].aucunIci } : MOTS[c.langue];
  const [attente, traites, opposees] = await Promise.all([
    lesMessages(c.base, id, 'a_valider', 100), lesMessages(c.base, id, 'traites', 30), lOppositionSurSupabase(c.base).lister(id, 200),
  ]);
  const message = q.fait ? `${m.fait[q.fait] ?? ''}${q.detail ? ` ${q.detail}` : ''}`
    : q.erreur === 'envoi' ? `${m.envoiRate} ${q.detail ?? ''}`
      : q.erreur ? `${t.erreur} ${ERREURS[q.erreur]?.[c.langue] ?? q.erreur}${q.detail ? ` ${q.detail}` : ''}` : null;
  return (
    <main className="console">
      <h1>{m.titre}</h1>
      <p className="attenue">{m.explication}</p>
      {message && <div className="carte" role={q.erreur ? 'alert' : 'status'}>{message}</div>}

      {!attente.lu ? <p role="alert">{t.erreur} {attente.pourquoi}</p> : attente.valeur.length === 0 ? <section className="carte"><p className="attenue">{m.aucun}</p></section> : attente.valeur.map((x) => (
        <section className="carte" key={x.id}>
          <p className="attenue" style={{ marginTop: 0 }}>{x.canal === 'courriel' ? m.courriel : m.sms} · {m.par(x.agent, date(x.cree_le))}</p>
          <form action={envoyerLeMessage.bind(null, id, x.id)} style={{ display: 'grid', gap: '0.6rem' }}>
            <div><strong>{m.a}</strong> <span className="mono">{x.a}</span></div>
            {x.canal === 'courriel' && <label>{m.sujet}<input name="sujet" defaultValue={x.sujet ?? ''} maxLength={200} required style={{ width: '100%' }} /></label>}
            <label>{m.texte}<textarea name="texte" defaultValue={x.texte} rows={Math.min(18, Math.max(5, x.texte.split('\n').length + 1))} maxLength={50000} required style={{ width: '100%' }} /></label>
            {x.apres && <p className="attenue" style={{ margin: 0 }}>{m.apres(x.apres.table, Object.entries(x.apres.valeurs).map(([k, v]) => `${k} = ${String(v)}`).join(', '))}</p>}
            {x.detail && <p role="alert" style={{ margin: 0 }}>{m.envoiRate} {x.detail}</p>}
            <span style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button type="submit">{m.envoyer}</button>
              <button type="submit" formAction={ecarterLeMessage.bind(null, id, x.id)} className="discret">{m.ecarter}</button>
            </span>
          </form>
        </section>
      ))}

      {traites.lu && traites.valeur.length > 0 && (
        <section className="carte">
          <h2>{m.traites}</h2>
          <ul className="liste">
            {traites.valeur.map((x) => (
              <li key={x.id} style={{ display: 'block' }}>
                <strong>{m.etat[x.etat] ?? x.etat}</strong> <span className="attenue">· {x.traite_le ? date(x.traite_le) : ''} · {x.a}{x.sujet ? ` · ${x.sujet}` : ''}</span>
                {x.detail && <div className="attenue" style={{ fontSize: '0.9em' }}>{x.detail}</div>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="carte">
        <h2>{m.opposition}</h2>
        <p className="attenue">{m.oppositionAide}</p>
        <form action={ajouterUneOpposition.bind(null, id)} autoComplete="off" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <label style={{ flex: '1 1 16rem' }}>{m.adresse}<input name="adresse" maxLength={254} required style={{ width: '100%' }} /></label>
          <button type="submit">{m.ajouter}</button>
        </form>
        {!opposees.lu ? <p role="alert">{t.erreur} {opposees.pourquoi}</p> : opposees.valeur.length === 0 ? <p className="attenue">{m.personne}</p> : (
          <ul className="liste">
            {opposees.valeur.map((x) => (
              <li key={x.adresse}>
                <span style={{ flex: '1 1 16rem' }}><span className="mono">{x.adresse}</span> <span className="attenue">· {m.source[x.source] ?? x.source} · {date(x.depuis)}</span></span>
                <form action={retirerUneOpposition.bind(null, id, x.adresse)}><button type="submit" className="discret">{m.retirer}</button></form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
