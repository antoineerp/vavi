/**
 * /projets/<id>/comptes — « Services extérieurs » : les comptes que l'app demande chez d'autres services (l'IA, l'envoi de
 * courriels, les SMS et le téléphone, Stripe, les logiciels branchés), lus de ce qu'elle déclare et de ce que son code
 * appelle (`lesComptesDeLApp`). Pour chacun : à quoi il sert, où l'ouvrir, où trouver la clé, le formulaire où la coller,
 * et l'essai de la clé dès qu'elle est collée (`essayerLesCles`). Antoine, 04/12 : « Seulement l'écran guidé » — vavi ne
 * crée aucun compte à la place de la personne.
 */
import Link from 'next/link';
import { leProjet, ERREURS } from '../le-projet';
import { leManifesteStocke } from '@/lib/projets/l-arbre-d-un-projet';
import { comptesSurSupabase } from '@/lib/stripe-connect/sur-supabase';
import { lesSecretsDuProjet } from '@/app/_partage/les-capacites-reelles';
import { lesComptesDeLApp, type EtatDUnCompte, type UnCompte } from '@/lib/comptes-a-creer/les-besoins';
import { COURRIEL, leService, type Service } from '@/lib/comptes-a-creer/les-services';
import { essayerLesCles, type Verdict } from '@/lib/comptes-a-creer/la-verification';
import { collerLesCles } from './gestes';

export const dynamic = 'force-dynamic';

const MOTS = {
  fr: { titre: 'Services extérieurs', panne: 'La base n’a pas répondu ; réessayez.', illisible: 'L’app.json de ce projet ne se lit pas :',
    intro: 'Les comptes que votre app utilise chez d’autres services. vavi ne peut pas les ouvrir à votre place : chaque service veut que vous acceptiez ses conditions, parfois avec une pièce d’identité. Il vous mène à la bonne page, dans l’ordre, et essaie chaque clé dès que vous la collez.',
    rien: 'Votre app n’utilise aucun service extérieur : aucun compte à créer.',
    etats: { pret: 'prêt', incomplet: 'à finir', a_creer: 'à créer', par_vavi: 'à finir chez Stripe' } as Record<EtatDUnCompte, string>,
    sert: 'Sert à', prix: 'Prix', creer: 'Créer le compte', cles: 'Page des clés', coller: 'Collez ici ce que le service vous donne',
    enregistrer: 'Enregistrer et essayer', essayer: 'Essayer les clés', remplacer: 'Remplacer une clé', garder: 'laisser vide pour garder la valeur posée',
    autre: 'Un autre fournisseur de courriel ?', choisir: (n: string) => `Utiliser ${n}`,
    stripe: 'vavi ouvre lui-même votre compte Stripe, déjà rempli ; Stripe vous demande seulement votre identité et votre IBAN.', ouvrirPaiements: 'Ouvrir « Paiements »',
    connecteur: 'Ce logiciel se branche dans « Connecteurs », avec son adresse et sa clé.', oauth: 'Ce compte se relie dans « Connecteurs » : collez d’abord votre client (le pas à pas y est).', ouvrirConnecteurs: 'Ouvrir « Connecteurs »',
    erreur: 'Rien n’est enregistré :', verdicts: { valide: 'Clé essayée', a_finir: 'Clé acceptée, un pas reste', refusee: 'Clé refusée', injoignable: 'Service muet' } },
  en: { titre: 'Outside services', panne: 'The database did not answer; try again.', illisible: 'This project’s app.json cannot be read:',
    intro: 'The accounts your app uses with other services. vavi cannot open them for you: each service wants you to accept its terms, sometimes with an ID. It takes you to the right page, step by step, and tries each key as soon as you paste it.',
    rien: 'Your app uses no outside service: no account to create.',
    etats: { pret: 'ready', incomplet: 'to finish', a_creer: 'to create', par_vavi: 'to finish at Stripe' } as Record<EtatDUnCompte, string>,
    sert: 'Used by', prix: 'Price', creer: 'Create the account', cles: 'Keys page', coller: 'Paste here what the service gives you',
    enregistrer: 'Save and try', essayer: 'Try the keys', remplacer: 'Replace a key', garder: 'leave empty to keep the stored value',
    autre: 'Another e-mail provider?', choisir: (n: string) => `Use ${n}`,
    stripe: 'vavi opens your Stripe account itself, already filled in; Stripe only asks for your identity and your bank details.', ouvrirPaiements: 'Open “Payments”',
    connecteur: 'This software is plugged in under “Connectors”, with its address and its key.', oauth: 'This account is connected under “Connectors”: paste your client first (the steps are there).', ouvrirConnecteurs: 'Open “Connectors”',
    erreur: 'Nothing is saved:', verdicts: { valide: 'Key tried', a_finir: 'Key accepted, one step left', refusee: 'Key refused', injoignable: 'Service silent' } },
} as const;

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const q = await searchParams;
  const { c } = await leProjet(id, 'comptes');
  const m = MOTS[c.langue];
  const haut = <><h1>{m.titre}</h1><p className="attenue">{m.intro}</p></>;
  const [f, s] = await Promise.all([c.projets.fichiers(c.compte, id), c.projets.nomsDesSecrets(c.compte, id)]);
  if (!f.lu || !s.lu) return <main className="console">{haut}<p role="alert">{m.panne}</p></main>;
  const lu = leManifesteStocke(f.valeur.get('app.json'));
  if (!lu.lu) return <main className="console">{haut}<p role="alert">{m.illisible} {lu.erreurs.join(' ; ')}</p></main>;
  const secrets = new Set(s.valeur);
  const premier = lesComptesDeLApp({ manifeste: lu.manifeste, fichiers: f.valeur, secrets, stripeRelie: null, langue: c.langue });
  const stripeRelie = premier.some((x) => x.id === 'stripe') ? await comptesSurSupabase(c.base).lire(id).then((r) => (r.lu ? r.valeur !== null : null), () => null) : null;
  const comptes = lesComptesDeLApp({ manifeste: lu.manifeste, fichiers: f.valeur, secrets, stripeRelie, langue: c.langue });

  // Le service montré pour le courriel : celui que la personne choisit (`?fournisseur=`) tant que rien n'est prêt.
  const choisi = q.fournisseur && q.fournisseur in COURRIEL ? leService(q.fournisseur) : null;
  const serviceDe = (x: UnCompte): Service | undefined => (x.id === 'courriel' && choisi && x.etat !== 'pret' ? choisi : x.service);

  // L'essai, après un collage ou sur « Essayer les clés » : les secrets ouverts côté serveur, jamais rendus.
  let verdict: { service: string; v: Verdict } | null = null;
  const aEssayer = q.essai ? leService(q.essai) : null;
  if (aEssayer) {
    const lire = lesSecretsDuProjet(id);
    const noms = [...new Set([...aEssayer.champs.map((x) => x.secret)])];
    const valeurs = new Map(await Promise.all(noms.map(async (n) => { const r = await lire(n); return [n, r.lu ? r.valeur : null] as const; })));
    verdict = { service: aEssayer.id, v: await essayerLesCles(aEssayer.id, (n) => valeurs.get(n) ?? null, (u, i) => fetch(u, { ...i, signal: AbortSignal.timeout(8000) }), c.langue) };
  }

  return (
    <main className="console">
      {haut}
      {q.erreur && <div className="carte" role="alert">{m.erreur} {q.erreur === 'mal_forme' ? q.detail : ERREURS[q.erreur]?.[c.langue] ?? q.erreur}</div>}
      {comptes.length === 0 && <p className="carte">{m.rien}</p>}
      {comptes.map((x) => {
        const sv = serviceDe(x);
        const ancre = sv?.id ?? x.id.replace(':', '-');
        const formulaire = sv && (
          <form action={collerLesCles.bind(null, id, sv.id)} autoComplete="off">
            {sv.champs.map((ch) => (
              <div key={ch.secret}>
                <label htmlFor={`${sv.id}-${ch.secret}`}>{ch.libelle[c.langue]}{secrets.has(ch.secret) ? ` ✓ (${m.garder})` : ''}</label>
                <input id={`${sv.id}-${ch.secret}`} name={ch.secret} type={ch.cache ? 'password' : 'text'} placeholder={ch.attendu?.[c.langue] ?? ''}
                  autoComplete={ch.cache ? 'new-password' : 'off'} data-1p-ignore data-lpignore="true" />
              </div>
            ))}
            <button type="submit">{m.enregistrer}</button>
          </form>
        );
        return (
          <section key={x.id} id={ancre} className="carte">
            <h2>{sv?.nom ?? x.nom} <span className={`etat ${x.etat === 'pret' ? 'vert' : 'rouge'}`}>{m.etats[x.etat]}</span></h2>
            <p className="attenue">{m.sert} : {x.pour.join(', ')}</p>
            {verdict && sv && verdict.service === sv.id && (
              <div className="carte" role="status"><strong>{m.verdicts[verdict.v.etat]}</strong> · {verdict.v.dit}</div>
            )}
            {x.ecran === 'paiements' && <p>{m.stripe} <Link href={`/projets/${id}/paiements`}>{m.ouvrirPaiements}</Link></p>}
            {x.ecran === 'connecteurs' && <p>{x.id.startsWith('oauth:') ? m.oauth : m.connecteur} <Link href={`/projets/${id}/connecteurs`}>{m.ouvrirConnecteurs}</Link></p>}
            {sv && x.etat !== 'pret' && (
              <>
                <p className="attenue">{m.prix} : {sv.prix[c.langue]}</p>
                <ol>
                  {sv.pas[c.langue].map((p, i) => <li key={i}>{p}</li>)}
                </ol>
                <p className="ligne">
                  <a className="bouton" href={sv.inscription} target="_blank" rel="noreferrer">{m.creer}</a>
                  <a href={sv.cle} target="_blank" rel="noreferrer">{m.cles}</a>
                </p>
                <p><strong>{m.coller}</strong></p>
                {formulaire}
                {x.id === 'courriel' && (
                  <details>
                    <summary>{m.autre}</summary>
                    <ul className="liste">{Object.values(COURRIEL).filter((o) => o.id !== sv.id).map((o) => (
                      <li key={o.id}><Link href={`/projets/${id}/comptes?fournisseur=${o.id}#${o.id}`}>{m.choisir(o.nom)}</Link> <span className="attenue">· {o.prix[c.langue]}</span></li>
                    ))}</ul>
                  </details>
                )}
              </>
            )}
            {sv && x.etat === 'pret' && (
              <>
                <p><Link href={`/projets/${id}/comptes?essai=${sv.id}#${sv.id}`}>{m.essayer}</Link></p>
                <details><summary>{m.remplacer}</summary>{formulaire}</details>
              </>
            )}
          </section>
        );
      })}
    </main>
  );
}
