/**
 * LE CODE DE CONNEXION REÇU PAR COURRIEL (Antoine, 01/12 : depuis un autre ordinateur, le courriel arrivait en spam et
 * « illisible »). Ce qu'il remplace : le lien du 27/11 (`{{ .RedirectTo }}#vavi_lien={{ .TokenHash }}`), qui portait
 * toute l'adresse de la demande de Claude (plus de 600 caractères, deux fois) : en spam, les messageries coupent les liens
 * et montrent ce texte brut. Le courriel ne porte plus que le code (`{{ .Token }}`, 6 à 10 chiffres), tapé sur la page
 * même où la personne l'a demandé : rien à cliquer, lisible partout, la demande de Claude reste dans la page.
 * Les liens déjà envoyés avant le changement du modèle restent lus (`leJetonDuLien`) jusqu'à leur expiration.
 */
export const MODELE_DU_CODE = '{{ .Token }}';

/** PURE — l'empreinte du jeton portée par le fragment d'adresse (ancien lien), ou `null`. */
export function leJetonDuLien(fragment: string): string | null {
  const m = /(?:^#|&)vavi_lien=([A-Za-z0-9_-]{10,200})(?:&|$)/.exec(fragment);
  return m ? m[1]! : null;
}

/**
 * LE CODE ATTENDU, GARDÉ PAR LE NAVIGATEUR (13/12 : un inscrit venu de Facebook, sur Android, demande son code, et 8 secondes
 * plus tard revient à l'accueil — retour arrière pour aller lire sa messagerie ; le champ du code n'existait plus, il n'est
 * jamais entré). Ce qu'il remplace : l'attente du code tenue dans la seule mémoire de la page, perdue au retour arrière,
 * au rechargement, ou quand le téléphone ferme le navigateur d'une app pendant qu'on lit le courriel. L'adresse et l'heure
 * de la demande sont gardées une heure (la durée du code) : revenu sur n'importe quelle page de connexion, on retrouve le
 * champ du code, l'adresse rappelée. Rien de secret : le code, lui, n'est jamais gardé.
 */
export const CLE_DU_CODE_ATTENDU = 'vavi.code-attendu';
export const DUREE_DU_CODE_MS = 3_600_000;

/** PURE — ce que le navigateur garde après l'envoi du code. */
export function lAttenteDuCode(courriel: string, maintenant: number): string {
  return JSON.stringify({ courriel, le: maintenant });
}

/** PURE — l'adresse dont le code est attendu, si la demande a moins d'une heure ; sinon `null`. */
export function leCodeAttendu(garde: string | null, maintenant: number): string | null {
  if (!garde) return null;
  try {
    const v = JSON.parse(garde) as { courriel?: unknown; le?: unknown };
    if (typeof v.courriel !== 'string' || !/^[^\s@]+@[^\s@]+$/.test(v.courriel) || typeof v.le !== 'number') return null;
    const age = maintenant - v.le;
    return age >= 0 && age < DUREE_DU_CODE_MS ? v.courriel : null;
  } catch { return null; }
}

/** PURE — le code tapé (ou collé, avec espaces ou tirets), ou `null` s'il n'en est pas un. */
export function leCodeSaisi(texte: string): string | null {
  const c = texte.replace(/[\s.-]/g, '');
  return /^\d{6,10}$/.test(c) ? c : null;
}

/**
 * PURE — ce que Supabase ou Google ont renvoyé d'échoué dans l'adresse de retour (`?error=…` ou `#error=…`), ou `null`.
 * La bibliothèque de Supabase le taisait : la page revenait à « Continuer avec Google » sans rien dire, et la personne
 * repartait chez Google, en boucle.
 */
export function lErreurDuRetour(recherche: string, fragment: string): string | null {
  for (const brut of [recherche.replace(/^\?/, ''), fragment.replace(/^#/, '')]) {
    const p = new URLSearchParams(brut);
    const e = p.get('error_description') ?? p.get('error');
    if (e) return e.slice(0, 300);
  }
  return null;
}

/** PURE — l'adresse sans les paramètres de retour de la connexion (`code`, `error…`), pour ne pas les relire au rechargement. */
export function lAdresseSansLeRetour(adresse: string): string {
  const u = new URL(adresse);
  for (const k of ['code', 'error', 'error_code', 'error_description']) u.searchParams.delete(k);
  const f = new URLSearchParams(u.hash.replace(/^#/, ''));
  if (f.has('error') || f.has('error_description') || f.has('vavi_lien')) u.hash = '';
  return u.pathname + u.search + u.hash;
}

/**
 * PURE — ce que la personne lit quand l'envoi du code échoue (04/12 : Supabase répondait « Error sending magic link
 * email », en anglais, sans dire quoi faire, et la personne restait dehors). Le code d'erreur de Supabase décide :
 * trop de demandes, adresse refusée, ou envoi en panne chez vavi, où Google reste la porte ouverte.
 */
export function lEchecDeLEnvoi(erreur: { code?: string; status?: number; message: string }, langue: 'fr' | 'en'): string {
  const fr = langue === 'fr';
  if (erreur.code === 'over_email_send_rate_limit' || erreur.code === 'over_request_rate_limit' || erreur.status === 429)
    return fr ? 'Trop de codes demandés d’un coup. Attendez une minute, puis réessayez, ou continuez avec Google.'
      : 'Too many codes asked at once. Wait a minute and try again, or continue with Google.';
  if (erreur.code === 'email_address_invalid' || erreur.code === 'validation_failed')
    return fr ? 'Cette adresse e-mail est refusée. Vérifiez-la, ou continuez avec Google.'
      : 'This e-mail address is refused. Check it, or continue with Google.';
  if (erreur.status !== undefined && erreur.status >= 500)
    return fr ? 'Le courriel n’a pas pu partir : l’envoi est en panne chez vavi, pas chez vous. Continuez avec Google, ou réessayez plus tard.'
      : 'The e-mail could not be sent: sending is down at vavi, not on your side. Continue with Google, or try again later.';
  return erreur.message;
}

/** Le logo de vavi en PNG (les messageries ne montrent pas le SVG), servi par la console (`public/courriel`). */
export const LOGO_DU_COURRIEL = 'https://www.vavi.dev/courriel/logo-vavi.png';

/** L'objet du courriel, à coller dans Supabase : court, sans majuscules criées (signal de filtre). */
export const L_OBJET_DU_COURRIEL = 'Votre code vavi : {{ .Token }}';

/** Le courriel à coller dans Supabase (Authentication > Emails > Templates : « Magic Link » et « Confirm signup »). */
export const LE_COURRIEL_DU_CODE = `<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#0b1220;background:#ffffff">
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px"><tr>
    <td style="vertical-align:middle;padding-right:8px"><img src="${LOGO_DU_COURRIEL}" width="36" height="36" alt="" style="display:block;border:0"></td>
    <td style="vertical-align:middle;font-size:22px;font-weight:700;color:#1c2944">vavi</td>
  </tr></table>
  <p style="margin:0 0 16px">Bonjour,<br>Voici votre code pour entrer dans vavi. Tapez-le sur la page vavi où vous l’avez demandé. Il ne sert qu’une fois et expire dans une heure.</p>
  <p style="margin:0 0 24px;font-size:32px;font-weight:700;letter-spacing:6px;color:#0b1220">${MODELE_DU_CODE}</p>
  <p style="margin:0 0 24px;color:#5b6475;font-size:14px">Hello, here is your code to sign in to vavi. Type it on the vavi page where you asked for it. It works once and expires in one hour.</p>
  <p style="margin:0;color:#5b6475;font-size:13px">Vous n’avez rien demandé ? Ignorez ce message, rien ne change. · Didn’t ask for this? Just ignore it.</p>
</div>
`;
