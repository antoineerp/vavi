/**
 * /projets/<id>/connecteurs — les logiciels que l'app appelle, branchés ici par le propriétaire (`lib/connecteurs`) : un
 * modèle complété (n8n, Algolia, Cloudinary, Cal.com, un autre projet Supabase) ou « autre logiciel » à clé. Leur clé est
 * scellée et ne se montre plus ; l'app les appelle par leur nom. Repris de constructor-v13 (`ConnecteursManager.tsx`).
 * Les comptes à relier (Gmail, Google Agenda, Google Sheets, 28/11) : par le client OAuth du PROPRIÉTAIRE, collé ici
 * (décision d'Antoine du 28/11 : son nom sur la page d'accord, sa vérification) ; un bouton mène à la page d'accord ;
 * l'accès se renouvelle seul ; un accord retiré se dit « à reconnecter », avec le bouton pour le faire.
 */
import Link from 'next/link';
import { MODELES_DE_CONNECTEURS, FORMES_D_ACCES, leConnecteurPrepare } from '@/lib/connecteurs/l-acces';
import { duTexteDuClient, FOURNISSEURS, type NomDeFournisseur, FOURNISSEURS_CONNUS, laRedirection, MODELES_OAUTH, RETOUR_DE_LA_LIAISON, secretDuClient } from '@/lib/connecteurs/l-autorisation';
import { LA_VALIDATION_GOOGLE, uneEtape } from '@/lib/consignes/la-console';
import { laCarteDesDomainesReelle } from '@/app/_partage/les-domaines-reels';
import { adresseDeLaPlateforme } from '@/lib/mcp/l-adresse';
import { connecteurDuSecret, duSecret, secretDuConnecteur, type Connecteur } from '@/lib/connecteurs/les-connecteurs';
import { lesSecretsDuProjet } from '@/app/_partage/les-capacites-reelles';
import { brancherUnConnecteur, poserLeClient, relierUnCompte, remplacerLaCleDUnConnecteur, retirerLeClient, retirerUnConnecteur } from '../gestes';
import { sansLaPlateforme } from '@/lib/projets/l-espace-du-client';
import { leProjet, ERREURS } from '../le-projet';

export const dynamic = 'force-dynamic';

const MOTS = {
  fr: {
    titre: 'Connecteurs', explication: 'Branchez ici un logiciel que votre app doit appeler. Sa clé est chiffrée et ne se montre plus ; l’app l’appelle par son nom, jamais par une adresse qu’elle choisirait.',
    branches: 'Branchés', aucun: 'Aucun logiciel branché pour l’instant.', cle: 'clé posée', sansCle: 'sans clé', retirer: 'Retirer',
    ajouter: 'Brancher un logiciel', laCle: 'Clé (secrète)', ouTrouver: 'Où la trouver :', brancher: 'Brancher', remplacer: 'Remplacer',
    autre: 'N’importe quel logiciel avec une clé (API ou serveur MCP)', modeles: 'Ou partez d’un modèle prêt :', autreAide: 'Un service qui donne une clé d’API : son adresse de base en https://, et la façon dont il attend la clé. Un serveur MCP se branche ici aussi : son adresse MCP (souvent terminée par /mcp) et sa clé ; les agents de l’app appellent alors ses outils.',
    nom: 'Nom dans l’app (minuscules, ex. gestion)', libelle: 'Nom affiché', baseUrl: 'Adresse de base de l’API', forme: 'Façon d’envoyer la clé', entete: 'Nom de l’en-tête (si « en-tête »)',
    formes: { bearer: 'Authorization: Bearer', entete: 'En-tête nommé', basique: 'Authorization: Basic (identifiant:secret)', 'entete-et-bearer': 'En-tête nommé + Bearer' } as Record<string, string>,
    demander: (nom: string) => `Ensuite, demandez à Claude, par exemple : « Envoie chaque demande de devis à ${nom} ». Il appellera le connecteur « ${nom} ».`,
    fait: (nom: string) => `« ${nom} » est branché.`, retire: (nom: string) => `« ${nom} » est retiré.`, illisible: 'déclaration illisible : rebranchez-le',
    comptes: 'Relier un compte', comptesAide: 'Ces logiciels ne donnent pas de clé : vous reliez votre compte sur leur page, une fois. L’accès à Google se renouvelle tout seul ; Facebook, Instagram et LinkedIn le donnent pour 60 jours, puis vous cliquez « Reconnecter ». Vous pouvez le retirer ici ou dans votre compte chez eux.',
    relier: (nom: string) => `Relier ${nom}`, reconnecter: 'Reconnecter', relie: (compte: string | null) => (compte ? `relié à ${compte}` : 'compte relié'),
    aReconnecter: 'à reconnecter : l’accès a été retiré ou a expiré', bientot: (f: string) => `Pour relier ce compte, collez d’abord votre client ${f}.`,
    client: (f: string) => `Votre client ${f} (facultatif : seulement pour relier un compte ${f})`, clientPose: 'Client posé : la page d’accord porte le nom de votre application.', clientRetirer: 'Retirer le client',
    clientAide: {
      google: 'Google demande que chaque application ait son propre client OAuth : c’est le nom de votre application qui s’affiche sur la page d’accord, et c’est vous qui faites vérifier l’accès par Google (obligatoire pour Gmail au-delà de 100 personnes ; en mode test, l’accès expire après 7 jours).',
      meta: 'Meta demande votre propre app Meta : son nom s’affiche sur la page d’accord. En mode développement, vous seul (et les personnes qui ont un rôle dans l’app) pouvez la relier : cela suffit pour publier sur votre page. Pour d’autres pages, Meta demande l’examen de l’app.',
      linkedin: 'LinkedIn demande votre propre app LinkedIn, rattachée à la page de votre entreprise. Elle publie en votre nom ; publier au nom de la page de l’entreprise demande l’accord de LinkedIn.',
    },
    clientEtapes: {
      google: 'Dans la console Google Cloud : créez un projet, activez l’API voulue (Gmail, Calendar, Sheets), réglez l’écran de consentement, puis Identifiants → Créer → ID client OAuth → Application Web, avec cette URI de redirection autorisée :',
      meta: 'Sur developers.facebook.com : créez une app de type Entreprise, ajoutez le produit « Facebook Login for Business », et dans ses réglages ajoutez cette URI de redirection OAuth valide ; l’identifiant et la clé secrète de l’app (Paramètres → Général) sont le Client ID et le Client secret. URI :',
      linkedin: 'Sur linkedin.com/developers : créez une app, ajoutez les produits « Sign In with LinkedIn using OpenID Connect » et « Share on LinkedIn », puis dans Auth ajoutez cette URL de redirection autorisée :',
    },
    clientId: 'Client ID', clientSecret: 'Client secret', poser: 'Garder le client', faitClient: 'Le client est gardé, chiffré.', faitClientRetire: 'Le client est retiré.',
    faitRelie: (nom: string) => `Le compte est relié : l’app et ses agents appellent « ${nom} ».`,
    parSesUtilisateurs: (n: number) => `${n} utilisateur${n > 1 ? 's' : ''} de l’app ${n > 1 ? 'ont' : 'a'} relié ${n > 1 ? 'leur' : 'son'} compte`,
    redirection: 'URI de redirection déclarée dans ce client', surVavi: (u: string) => `sur vavi : ${u}`, surDomaine: (u: string) => `sur votre domaine : ${u}`,
    redirectionUtilisee: (u: string) => `URI de redirection utilisée : ${u}`,
    valider: (f: string) => `Ouvrir l’app à tous : la faire valider par ${f}`,
    validerAide: (f: string) => `En mode test, seules les adresses ajoutées comme testeurs peuvent relier leur compte, et l’accès s’arrête au bout de 7 jours. Pour l’ouvrir à tous, c’est vous qui la faites valider par ${f}, dans votre compte : ${f} ne permet à personne d’autre de le faire. Demandez à Claude de préparer les textes qu’on vous demande (page sur les données ${f}, justification de chaque accès, déroulé de la vidéo).`,
    sansDomaine: 'Branchez d’abord votre domaine (écran Domaine) : la validation en dépend.',
  },
  en: {
    titre: 'Connectors', explication: 'Plug in here a software your app must call. Its key is encrypted and never shown again; the app calls it by its name, never by an address it would choose.',
    branches: 'Plugged in', aucun: 'No software plugged in yet.', cle: 'key set', sansCle: 'no key', retirer: 'Remove',
    ajouter: 'Plug in a software', laCle: 'Key (secret)', ouTrouver: 'Where to find it:', brancher: 'Plug in', remplacer: 'Replace',
    autre: 'Any software with a key (API or MCP server)', modeles: 'Or start from a ready-made model:', autreAide: 'A service that gives an API key: its base address in https://, and how it expects the key. An MCP server is plugged in here too: its MCP address (often ending in /mcp) and its key; the app’s agents then call its tools.',
    nom: 'Name in the app (lowercase, e.g. crm)', libelle: 'Display name', baseUrl: 'API base address', forme: 'How the key is sent', entete: 'Header name (for “header”)',
    formes: { bearer: 'Authorization: Bearer', entete: 'Named header', basique: 'Authorization: Basic (id:secret)', 'entete-et-bearer': 'Named header + Bearer' } as Record<string, string>,
    demander: (nom: string) => `Then ask Claude, for instance: “Send every quote request to ${nom}”. It will call the “${nom}” connector.`,
    fait: (nom: string) => `“${nom}” is plugged in.`, retire: (nom: string) => `“${nom}” is removed.`, illisible: 'unreadable declaration: plug it in again',
    comptes: 'Connect an account', comptesAide: 'These services give no key: you connect your account on their page, once. Google access renews by itself; Facebook, Instagram and LinkedIn give it for 60 days, then you click “Reconnect”. You can remove it here or in your account with them.',
    relier: (nom: string) => `Connect ${nom}`, reconnecter: 'Reconnect', relie: (compte: string | null) => (compte ? `connected to ${compte}` : 'account connected'),
    aReconnecter: 'to reconnect: access was removed or expired', bientot: (f: string) => `To link this account, first paste your ${f} client.`,
    client: (f: string) => `Your ${f} client (optional: only to link a ${f} account)`, clientPose: 'Client saved: the consent page shows the name of your application.', clientRetirer: 'Remove the client',
    clientAide: {
      google: 'Google requires each application to have its own OAuth client: the consent page shows your application\'s name, and you get the access verified by Google (required for Gmail beyond 100 people; in test mode, access expires after 7 days).',
      meta: 'Meta requires your own Meta app: its name shows on the consent page. In development mode, only you (and people with a role on the app) can connect: enough to post on your own page. For other pages, Meta requires an app review.',
      linkedin: 'LinkedIn requires your own LinkedIn app, attached to your company page. It posts in your name; posting as the company page needs LinkedIn’s approval.',
    },
    clientEtapes: {
      google: 'In the Google Cloud console: create a project, enable the API you need (Gmail, Calendar, Sheets), set up the consent screen, then Credentials → Create → OAuth client ID → Web application, with this authorised redirect URI:',
      meta: 'On developers.facebook.com: create a Business app, add the product “Facebook Login for Business”, and in its settings add this valid OAuth redirect URI; the App ID and App Secret (Settings → Basic) are the Client ID and Client secret. URI:',
      linkedin: 'On linkedin.com/developers: create an app, add the products “Sign In with LinkedIn using OpenID Connect” and “Share on LinkedIn”, then in Auth add this authorised redirect URL:',
    },
    clientId: 'Client ID', clientSecret: 'Client secret', poser: 'Save the client', faitClient: 'The client is saved, encrypted.', faitClientRetire: 'The client is removed.',
    faitRelie: (nom: string) => `The account is connected: the app and its agents call “${nom}”.`,
    parSesUtilisateurs: (n: number) => `${n} user${n > 1 ? 's' : ''} of the app connected their own account`,
    redirection: 'Redirect URI declared in this client', surVavi: (u: string) => `on vavi: ${u}`, surDomaine: (u: string) => `on your domain: ${u}`,
    redirectionUtilisee: (u: string) => `Redirect URI in use: ${u}`,
    valider: (f: string) => `Open the app to everyone: get it verified by ${f}`,
    validerAide: (f: string) => `In test mode, only the addresses added as test users can connect their account, and access stops after 7 days. To open it to everyone, you get it verified by ${f}, in your own account: ${f} lets nobody else do it. Ask Claude to prepare the texts you are asked for (page on ${f} data, justification of each scope, demo video script).`,
    sansDomaine: 'Connect your domain first (Domain screen): verification depends on it.',
  },
} as const;

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const q = await searchParams;
  // Sert aussi l'espace du client (07/12), à qui a le droit `cles` : la liste des branchés et « Remplacer la clé » seuls.
  const { c, t } = await leProjet(id, 'connecteurs', { droit: 'cles' });
  const m = c.espace ? sansLaPlateforme(MOTS[c.langue], c.qui, c.langue) : MOTS[c.langue];
  const fr = c.langue === 'fr';
  const noms = await c.projets.nomsDesSecrets(c.compte, id);
  const ouvrir = lesSecretsDuProjet(id);
  const branches = noms.lu ? await Promise.all(noms.valeur.map(connecteurDuSecret).filter((n): n is string => n !== null).map(async (nom) => {
    const s = await ouvrir(secretDuConnecteur(nom));
    const lu = s.lu && s.valeur ? duSecret(s.valeur) : null;
    const connecteur = lu?.ok ? lu.valeur : null as Connecteur | null;
    // Un compte relié (ou une déclaration illisible d'un nom de modèle) se reconnecte par le même bouton.
    const modeleOAuth = MODELES_OAUTH.find((x) => x.nomDansLApp === nom && (!connecteur || connecteur.oauth))?.id ?? null;
    return { nom, connecteur, modeleOAuth };
  })) : [];
  const message = q.fait === 'cle_remplacee' && q.nom ? (fr ? `La clé de « ${q.nom} » est remplacée.` : `The key of “${q.nom}” is replaced.`) : q.fait === 'client' ? m.faitClient : q.fait === 'client_retire' ? m.faitClientRetire : q.fait === 'relie' && q.nom ? `${m.faitRelie(q.nom)} ${m.demander(q.nom)}` : q.fait === 'connecteur' && q.nom ? `${m.fait(q.nom)} ${m.demander(q.nom)}` : q.fait === 'retire' && q.nom ? m.retire(q.nom)
    : q.erreur ? `${t.erreur} ${ERREURS[q.erreur]?.[c.langue] ?? q.erreur}${q.detail ? ` ${q.detail}` : ''}` : null;
  // Le connecteur à clé que Claude a préparé (`lienDUnConnecteurACle`) : tout rempli, sauf la clé, que la personne colle ici.
  const pre = leConnecteurPrepare(q);
  const dejaBranche = new Set(branches.map((b) => b.nom));
  const clients = new Set(FOURNISSEURS_CONNUS.filter((f) => noms.lu && noms.valeur.includes(secretDuClient(f))));
  // Le domaine à soi de l'app (actif) : l'URI de redirection peut y être déclarée, condition de la validation par Google.
  const domaine = (await laCarteDesDomainesReelle()).parProjet.get(id) ?? null;
  const plateforme = adresseDeLaPlateforme();
  const lesClients = new Map(await Promise.all([...clients].map(async (f) => {
    const s = await ouvrir(secretDuClient(f));
    return [f, s.lu ? duTexteDuClient(s.valeur) : null] as const;
  })));
  // Combien d'utilisateurs de l'app ont relié leur propre compte (28/11), par connecteur ; jamais lesquels ni leurs jetons.
  const relies = await c.base.from('vavi_comptes_relies').select('nom').eq('projet', id).returns<{ nom: string }[]>();
  const parNom = new Map<string, number>();
  for (const x of relies.error ? [] : relies.data) parNom.set(x.nom, (parNom.get(x.nom) ?? 0) + 1);
  // Le « Relier » d'un compte sans client posé : le client à coller s'ouvre sous CETTE ligne.
  const demandeSousSaLigne = MODELES_OAUTH.find((x) => x.id === q.pour && x.fournisseur === q.client && !clients.has(x.fournisseur))?.id ?? null;
  const leClient = (f: NomDeFournisseur) => (
          <details key={f} id={`client-${f}`} open={!clients.has(f)} style={{ borderTop: '1px solid var(--bord)', padding: '0.6rem 0' }}>
            <summary style={{ cursor: 'pointer' }}><strong>{m.client(FOURNISSEURS[f].libelle)}</strong>{clients.has(f) && <span className="attenue"> · {m.clientPose}</span>}</summary>
            {!clients.has(f) && <p role="status">{m.bientot(FOURNISSEURS[f].libelle)}</p>}
            <p className="attenue">{m.clientAide[f]}</p>
            <p className="attenue">{m.clientEtapes[f]} <code>{`${plateforme}${RETOUR_DE_LA_LIAISON}`}</code>{domaine && <> · <code>{`https://${domaine}${RETOUR_DE_LA_LIAISON}`}</code></>} (<a href={FOURNISSEURS[f].console} target="_blank" rel="noreferrer">console</a>)</p>
            {lesClients.get(f) && <p className="attenue">{m.redirectionUtilisee(laRedirection(lesClients.get(f)!, plateforme))}</p>}
            <form action={poserLeClient.bind(null, id, f)} autoComplete="off">
              {domaine && (
                <label style={{ display: 'block', marginBottom: '0.5rem' }}>{m.redirection}
                  <select name="domaine" defaultValue={lesClients.get(f)?.domaine === domaine ? domaine : ''} style={{ width: '100%' }}>
                    <option value="">{m.surVavi(`${plateforme}${RETOUR_DE_LA_LIAISON}`)}</option>
                    <option value={domaine}>{m.surDomaine(`https://${domaine}${RETOUR_DE_LA_LIAISON}`)}</option>
                  </select>
                </label>
              )}
              <label style={{ display: 'block', marginBottom: '0.5rem' }}>{m.clientId}<input autoComplete="off" data-1p-ignore data-lpignore="true" name="id" required style={{ width: '100%' }} /></label>
              <label style={{ display: 'block', marginBottom: '0.5rem' }}>{m.clientSecret}<input autoComplete="new-password" data-1p-ignore data-lpignore="true" name="secret" type="password" required style={{ width: '100%' }} /></label>
              <button type="submit">{m.poser}</button>
            </form>
            {clients.has(f) && <form action={retirerLeClient.bind(null, id, f)} style={{ marginTop: '0.5rem' }}><button type="submit">{m.clientRetirer}</button></form>}
          </details>
  );
  return (
    <main className="console">
      <h1>{m.titre}</h1>
      <p className="attenue">{m.explication}</p>
      {message && <div className="carte" role={q.erreur ? 'alert' : 'status'}>{message}</div>}

      <section className="carte">
        <h2>{m.branches}</h2>
        {!noms.lu ? <p role="alert">{t.erreur} {noms.pourquoi}</p> : branches.length === 0 ? <p className="attenue">{m.aucun}</p> : (
          <ul className="liste">
            {branches.map((b) => (
              <li key={b.nom}>
                <span><strong>{b.connecteur?.libelle ?? b.nom}</strong> <code>{b.nom}</code>{' '}
                  <span className="attenue">{!b.connecteur ? m.illisible : b.connecteur.oauth
                    ? `${new URL(b.connecteur.baseUrl).hostname} · ${b.connecteur.oauth.perdue ? m.aReconnecter : m.relie(b.connecteur.oauth.compte)}`
                    : `${new URL(b.connecteur.baseUrl).hostname} · ${b.connecteur.cle ? m.cle : m.sansCle}`}</span></span>
                <span style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                  {/* Remplacer la clé (07/12) : l'adresse gardée, l'ancienne clé jamais relue. Un compte relié se reconnecte. */}
                  {b.connecteur && !b.connecteur.oauth && (
                    <details>
                      <summary>{fr ? 'Remplacer la clé' : 'Replace the key'}</summary>
                      <form action={remplacerLaCleDUnConnecteur.bind(null, id, b.nom)} autoComplete="off" style={{ marginTop: '0.4rem' }}>
                        <label style={{ display: 'block', marginBottom: '0.5rem' }}>{t.nouvelleValeur}<input autoComplete="new-password" data-1p-ignore data-lpignore="true" name="cle" type="password" required style={{ width: '100%' }} /></label>
                        <button type="submit">{m.remplacer}</button>
                      </form>
                    </details>
                  )}
                  {!c.espace && b.modeleOAuth && <form action={relierUnCompte.bind(null, id, b.modeleOAuth)}><button type="submit">{m.reconnecter}</button></form>}
                  {!c.espace && <form action={retirerUnConnecteur.bind(null, id, b.nom)}><button type="submit">{m.retirer}</button></form>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {!c.espace && <>
      <section className="carte">
        <h2>{m.ajouter}</h2>
        <details id="autre" open style={{ padding: '0.6rem 0' }}>
          <summary style={{ cursor: 'pointer' }}><strong>{m.autre}</strong> <span className="attenue">— {m.autreAide}</span></summary>
          <form action={brancherUnConnecteur.bind(null, id, 'autre')} autoComplete="off" style={{ marginTop: '0.5rem' }}>
            <label style={{ display: 'block', marginBottom: '0.5rem' }}>{m.nom}<input autoComplete="off" data-1p-ignore data-lpignore="true" name="nom" required defaultValue={pre.nom} pattern="[a-z][a-z0-9_]{1,40}" style={{ width: '100%' }} /></label>
            <label style={{ display: 'block', marginBottom: '0.5rem' }}>{m.libelle}<input autoComplete="off" data-1p-ignore data-lpignore="true" name="libelle" defaultValue={pre.libelle} maxLength={120} style={{ width: '100%' }} /></label>
            <label style={{ display: 'block', marginBottom: '0.5rem' }}>{m.baseUrl}<input autoComplete="off" data-1p-ignore data-lpignore="true" name="baseUrl" defaultValue={pre.adresse} type="url" required placeholder="https://api.exemple.fr/v1" style={{ width: '100%' }} /></label>
            <label style={{ display: 'block', marginBottom: '0.5rem' }}>{m.forme}
              <select name="forme" defaultValue={pre.forme} style={{ width: '100%' }}>{FORMES_D_ACCES.map((f) => <option key={f} value={f}>{m.formes[f]}</option>)}</select>
            </label>
            <label style={{ display: 'block', marginBottom: '0.5rem' }}>{m.entete}<input autoComplete="off" data-1p-ignore data-lpignore="true" name="entete" defaultValue={pre.entete} placeholder="X-Api-Key" style={{ width: '100%' }} /></label>
            <label style={{ display: 'block', marginBottom: '0.5rem' }}>{m.laCle}<input autoComplete="new-password" data-1p-ignore data-lpignore="true" name="cle" type="password" style={{ width: '100%' }} /></label>
            <button type="submit">{m.brancher}</button>
          </form>
        </details>
        <p className="attenue" style={{ borderTop: '1px solid var(--bord)', paddingTop: '0.6rem', marginBottom: 0 }}>{m.modeles}</p>
        {MODELES_DE_CONNECTEURS.map((x) => (
          <details key={x.id} style={{ borderTop: '1px solid var(--bord)', padding: '0.6rem 0' }}>
            <summary style={{ cursor: 'pointer' }}><strong>{x.nom}</strong>{dejaBranche.has(x.nomDansLApp) && <span className="attenue"> · {m.cle}</span>} <span className="attenue">— {x.aide}</span></summary>
            <form action={brancherUnConnecteur.bind(null, id, x.id)} autoComplete="off" style={{ marginTop: '0.5rem' }}>
              <p className="attenue" style={{ marginTop: 0 }}>{m.ouTrouver} {x.ouTrouverLaCle}</p>
              {x.champs.map((ch) => (
                <label key={ch.id} style={{ display: 'block', marginBottom: '0.5rem' }}>{ch.libelle}<input autoComplete="off" data-1p-ignore data-lpignore="true" name={ch.id} required placeholder={ch.exemple} style={{ width: '100%' }} /></label>
              ))}
              <label style={{ display: 'block', marginBottom: '0.5rem' }}>{m.laCle}<input autoComplete="new-password" data-1p-ignore data-lpignore="true" name="cle" type="password" required style={{ width: '100%' }} /></label>
              <button type="submit">{dejaBranche.has(x.nomDansLApp) ? m.remplacer : m.brancher}</button>
            </form>
          </details>
        ))}
      </section>

      <section className="carte">
        <h2>{m.comptes}</h2>
        <p className="attenue">{m.comptesAide}</p>
        <ul className="liste">
          {MODELES_OAUTH.map((x) => {
            const ouvert = clients.has(x.fournisseur);
            return (
              <li key={x.id}>
                <span><strong>{x.nom}</strong> <span className="attenue">— {x.aide[c.langue]}{parNom.get(x.nomDansLApp) ? ` · ${m.parSesUtilisateurs(parNom.get(x.nomDansLApp)!)}` : ''}</span></span>
                {ouvert ? <form action={relierUnCompte.bind(null, id, x.id)}><button type="submit">{dejaBranche.has(x.nomDansLApp) ? m.reconnecter : m.relier(x.nom)}</button></form>
                  // 09/12 (Antoine : « j'ai cliqué sur Relier la page, il ne se passe rien ») : `scroll={false}` empêchait d'aller
                  // à l'ancre, et le client à coller s'ouvrait en bas de la carte, hors de la vue. Il s'ouvre sous la ligne
                  // cliquée, et la page y va.
                  : <Link className="bouton discret petit" href={`/projets/${id}/connecteurs?client=${x.fournisseur}&pour=${x.id}#client-${x.fournisseur}`}>{m.relier(x.nom)}</Link>}
                {demandeSousSaLigne === x.id && <div style={{ flexBasis: '100%' }}>{leClient(x.fournisseur)}</div>}
              </li>
            );
          })}
        </ul>
        {/* Le client d'un fournisseur ne se montre qu'à qui en a besoin (Antoine, 02/12 : « supprimer cette zone ID lorsqu'on
            n'en a pas besoin ») : déjà posé, ou demandé par le bouton « Relier » d'un de ses comptes — alors SOUS la ligne
            cliquée (09/12). */}
        {FOURNISSEURS_CONNUS.filter((f) => clients.has(f) || (q.client === f && !demandeSousSaLigne)).map(leClient)}
        <details style={{ borderTop: '1px solid var(--bord)', padding: '0.6rem 0' }}>
          <summary style={{ cursor: 'pointer' }}><strong>{m.valider(FOURNISSEURS.google.libelle)}</strong></summary>
          <p className="attenue">{m.validerAide(FOURNISSEURS.google.libelle)}</p>
          {!domaine && <p role="status">{m.sansDomaine}</p>}
          <ol style={{ paddingLeft: '1.2rem' }}>
            {LA_VALIDATION_GOOGLE.map((e, i) => (
              <li key={i} style={{ marginBottom: '0.4rem' }}>{uneEtape(e[c.langue], domaine, RETOUR_DE_LA_LIAISON, c.langue === 'fr' ? 'votre-domaine' : 'your-domain')}
                {e.lien && <> (<a href={e.lien} target="_blank" rel="noreferrer">{new URL(e.lien).hostname}</a>)</>}</li>
            ))}
          </ol>
        </details>
      </section>
      </>}

    </main>
  );
}
