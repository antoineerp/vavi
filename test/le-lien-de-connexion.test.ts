/** La connexion par courriel : un code à taper (01/12), les anciens liens encore lus, et les échecs du retour dits. */
import { describe, expect, it } from 'vitest';
import { CLE_DU_CODE_ATTENDU, DUREE_DU_CODE_MS, lAttenteDuCode, leCodeAttendu, LE_COURRIEL_DU_CODE, L_OBJET_DU_COURRIEL, lAdresseSansLeRetour, leCodeSaisi, leJetonDuLien, lEchecDeLEnvoi, lErreurDuRetour, MODELE_DU_CODE } from '@/app/_partage/le-lien-de-connexion';

describe('le lien de connexion (envoyé avant le 01/12)', () => {
  it('lit l’empreinte posée par le modèle, seule ou parmi d’autres paramètres', () => {
    expect(leJetonDuLien('#vavi_lien=pkce_0a1b2c3d4e5f6a7b8c9d')).toBe('pkce_0a1b2c3d4e5f6a7b8c9d');
    expect(leJetonDuLien('#x=1&vavi_lien=0a1b2c3d4e5f6a7b8c9d&y=2')).toBe('0a1b2c3d4e5f6a7b8c9d');
  });
  it('ne prend rien d’autre', () => {
    expect(leJetonDuLien('')).toBeNull();
    expect(leJetonDuLien('#access_token=abc')).toBeNull();
    expect(leJetonDuLien('#vavi_lien=<script>')).toBeNull();
    expect(leJetonDuLien('#pas_vavi_lien=0a1b2c3d4e5f6a7b8c9d')).toBeNull();
  });
});

describe('le code de connexion', () => {
  it('le courriel porte le code, aucun lien : lisible même quand la messagerie coupe les liens', () => {
    expect(LE_COURRIEL_DU_CODE).toContain(MODELE_DU_CODE);
    expect(LE_COURRIEL_DU_CODE).not.toContain('<a ');
    expect(LE_COURRIEL_DU_CODE).not.toMatch(/RedirectTo|ConfirmationURL|TokenHash/);
    expect(L_OBJET_DU_COURRIEL).toContain(MODELE_DU_CODE);
    expect(L_OBJET_DU_COURRIEL).not.toMatch(/[A-Z]{4,}/);
  });
  it('prend le code tapé ou collé avec ses espaces, rien d’autre', () => {
    expect(leCodeSaisi(' 123 456 ')).toBe('123456');
    expect(leCodeSaisi('1234-5678')).toBe('12345678');
    expect(leCodeSaisi('12345')).toBeNull();
    expect(leCodeSaisi('abcdef')).toBeNull();
  });
});

describe('le retour de Google', () => {
  it('dit l’échec renvoyé dans l’adresse, au lieu de revenir muet au bouton', () => {
    expect(lErreurDuRetour('?client_id=x&error=server_error&error_description=Unable+to+exchange+external+code', '')).toBe('Unable to exchange external code');
    expect(lErreurDuRetour('', '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid')).toBe('Email link is invalid');
    expect(lErreurDuRetour('?client_id=x&code=abc', '')).toBeNull();
  });
  it('retire le retour de l’adresse et garde la demande de Claude', () => {
    expect(lAdresseSansLeRetour('https://www.vavi.dev/oauth/autoriser?client_id=x&state=s&code=abc')).toBe('/oauth/autoriser?client_id=x&state=s');
    expect(lAdresseSansLeRetour('https://www.vavi.dev/connexion?suite=%2Fprojets#error=a&error_description=b')).toBe('/connexion?suite=%2Fprojets');
  });
});

describe('l’échec de l’envoi du code', () => {
  it('dit en clair une panne d’envoi et ouvre Google, au lieu du message brut de Supabase', () => {
    const panne = { code: 'unexpected_failure', status: 500, message: 'Error sending magic link email' };
    expect(lEchecDeLEnvoi(panne, 'fr')).toMatch(/en panne chez vavi.*Google/);
    expect(lEchecDeLEnvoi(panne, 'en')).toMatch(/down at vavi.*Google/);
    expect(lEchecDeLEnvoi(panne, 'fr')).not.toContain('magic link');
  });
  it('distingue trop de demandes et adresse refusée', () => {
    expect(lEchecDeLEnvoi({ code: 'over_email_send_rate_limit', status: 429, message: 'x' }, 'fr')).toMatch(/Attendez une minute/);
    expect(lEchecDeLEnvoi({ code: 'email_address_invalid', status: 400, message: 'x' }, 'fr')).toMatch(/adresse e-mail est refusée/);
    expect(lEchecDeLEnvoi({ status: 400, message: 'autre chose' }, 'fr')).toBe('autre chose');
  });
});

describe('le code attendu, retrouvé après un retour arrière (13/12)', () => {
  const t = Date.parse('2026-12-13T12:49:25Z');
  it('rend l’adresse pendant l’heure du code, plus après', () => {
    const g = lAttenteDuCode('flex@exemple.fr', t);
    expect(leCodeAttendu(g, t + 8_000)).toBe('flex@exemple.fr');
    expect(leCodeAttendu(g, t + DUREE_DU_CODE_MS - 1)).toBe('flex@exemple.fr');
    expect(leCodeAttendu(g, t + DUREE_DU_CODE_MS)).toBeNull();
    expect(leCodeAttendu(g, t - 1)).toBeNull();
  });
  it('ne prend rien de mal formé, et ne garde jamais le code', () => {
    expect(leCodeAttendu(null, t)).toBeNull();
    expect(leCodeAttendu('{', t)).toBeNull();
    expect(leCodeAttendu(JSON.stringify({ courriel: 'pas une adresse', le: t }), t)).toBeNull();
    expect(lAttenteDuCode('a@b.fr', t)).not.toMatch(/code|token/i);
    expect(CLE_DU_CODE_ATTENDU).toMatch(/^vavi\./);
  });
  it('la page de connexion le garde à l’envoi et le relit au montage (le code d’avant le perdait)', async () => {
    const src = (await import('node:fs')).readFileSync('app/_partage/connexion.tsx', 'utf8');
    expect(src).toMatch(/leCodeAttendu\(localStorage\.getItem\(CLE_DU_CODE_ATTENDU\)/);
    expect(src).toMatch(/garder\(courriel\)/);
  });
});
