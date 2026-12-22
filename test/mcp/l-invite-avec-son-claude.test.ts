/**
 * L'INVITÉ AVEC SON CLAUDE (Antoine, 20/12 : « permettre à un utilisateur qui reçoit une invitation de modifier lui-même
 * l'application dans Claude, avec son propre compte Claude »).
 *
 * Un invité qui a le droit `claude` branche SON Claude sur le projet du propriétaire : les outils jouent au nom du
 * propriétaire, sur ce projet seul ; le droit est relu à chaque appel (décoché ou invité retiré : l'accès tombe) ; il ne
 * crée aucun projet, ne pose une clé qu'avec le droit `cles` ; chaque chantier qu'il ouvre porte son adresse, que
 * l'historique rend, et un chantier ouvert par un autre se dit avec son auteur. Rougit sur le code d'avant : un
 * branchement d'un autre compte que le propriétaire ne lisait rien (`projet inconnu`), et rien ne notait l'auteur.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lesPaquetsDuGabarit, type Refus } from '@/lib/consignes';
import { appelerUnOutil } from '@/lib/mcp/les-outils';
import type { Contexte } from '@/lib/mcp/les-gestes';
import { EXEMPLE_D_APP_JSON } from '@/lib/backend/app/l-exemple-d-app-json';
import { dansLaPortee, laMigrationDeLInviteAvecSonClaude, leCompteQuiAgit, refusDeLInvite, type Branchement, type Portee } from '@/lib/mcp/la-portee';
import { DROITS_D_UN_INVITE, type DroitDUnInvite } from '@/lib/projets/les-invites';
import type { Projets } from '@/lib/projets/les-projets';
import { desProjetsEnMemoire } from '../aides/des-projets-en-memoire';
import { unMagasinEnMemoire } from '../aides/un-magasin-en-memoire';

const GABARIT = readFileSync(join(__dirname, '../../squelette/gabarit/package.json'), 'utf8');
const PROPRIETAIRE = 'aaaaaaaa-0000-4000-8000-00000000000a';
const INVITE = 'cccccccc-0000-4000-8000-00000000000c';
const COURRIEL = 'client@teravelo.fr';

beforeAll(() => { process.env.VAVI_CLE_DES_JETONS = randomBytes(32).toString('base64'); });

const unBranchement = (projet: string, invite: string | null = COURRIEL): Branchement =>
  ({ attache: randomUUID(), compte: INVITE, projet, creeLe: new Date().toISOString(), invite });

/** Les invitations, telles que `lesDroitsDeLInvite` les rend : projet → adresse → droits. */
const desInvitations = (projet: string, droits: readonly DroitDUnInvite[] | null) => async (p: string, courriel: string) =>
  ({ lu: true as const, valeur: p === projet && courriel === COURRIEL && droits ? { proprietaire: PROPRIETAIRE, droits } : null });

const contexte = (projets: Projets, compte: string, portee?: Portee): Contexte => ({
  compte, projets: dansLaPortee(projets, portee), magasin: unMagasinEnMemoire(), permis: lesPaquetsDuGabarit(GABARIT),
  adresse: 'https://vavi.test', refusPrecedents: new Map<string, Refus>(), scellerUnSecret: () => 'scelle',
  base: { rpc: async () => ({ data: null, error: null }) },
  construire: async () => { throw new Error('pas de build ici'); }, preRendre: async () => null,
  ...(portee ? { portee } : {}),
} as unknown as Contexte);

const rendu = async (c: Contexte, outil: string, args: Record<string, unknown>) => {
  const r = await appelerUnOutil(c, outil, args);
  if (!r.connu || 'invalide' in r) throw new Error(`${outil} : ${'invalide' in r ? r.invalide : 'inconnu'}`);
  return r.rendu as Record<string, unknown>;
};

const unProjet = async () => {
  const memoire = desProjetsEnMemoire();
  const p = await memoire.creer(PROPRIETAIRE, 'Teravelo', JSON.stringify(EXEMPLE_D_APP_JSON));
  if (!p.lu) throw new Error('projet non créé');
  return { memoire, id: p.valeur.id };
};

/** La portée que la requête pose pour ce branchement, et le compte au nom duquel elle joue. */
async function laRequete(b: Branchement, droits: readonly DroitDUnInvite[] | null, projet: string) {
  const qui = await leCompteQuiAgit(b, desInvitations(projet, droits));
  if (!qui.passe) return { refus: qui.pourquoi } as const;
  return { compte: qui.compte, portee: { attache: b.attache, projet: b.projet, ...(qui.invite ? { invite: qui.invite } : {}) } as Portee } as const;
}

describe('l’invité avec son Claude', () => {
  it('le droit « claude » existe et entre dans la contrainte de la colonne', () => {
    expect(DROITS_D_UN_INVITE).toContain('claude');
    expect(laMigrationDeLInviteAvecSonClaude()).toMatch(/'cles', 'claude'\]::TEXT\[\]/);
    expect(laMigrationDeLInviteAvecSonClaude()).toMatch(/vavi_branchements ADD COLUMN IF NOT EXISTS invite/);
    expect(laMigrationDeLInviteAvecSonClaude()).toMatch(/vavi_chantiers ADD COLUMN IF NOT EXISTS auteur/);
  });

  it('son Claude joue au nom du propriétaire, sur ce projet : il lit, ouvre un chantier, écrit', async () => {
    const { memoire, id } = await unProjet();
    const r = await laRequete(unBranchement(id), ['contenu', 'claude'], id);
    if ('refus' in r) throw new Error(r.refus);
    expect(r.compte).toBe(PROPRIETAIRE);
    const c = contexte(memoire, r.compte, r.portee);
    expect((await rendu(c, 'list_projects', {})).projects).toEqual([expect.objectContaining({ id })]);
    expect((await rendu(c, 'read_files', { project: id, paths: ['app.json'] })).ok).toBe(true);
    const o = await rendu(c, 'ouvrir_chantier', { project: id, intention: 'Changer le titre' });
    expect(o.ok).toBe(true);
    expect(String(o.invited)).toMatch(/invited to this project by its owner/);
    const w = await rendu(c, 'set_seo', { project: id, work_session: o.work_session, pages: [{ address: '/', title: 'Teravelo, vélos électriques à Lyon' }] });
    expect(w.refuse, JSON.stringify(w)).toBeUndefined();
    // L'historique dit qui : le propriétaire voit l'adresse de l'invité sur sa version.
    const h = await rendu(contexte(memoire, PROPRIETAIRE), 'history', { project: id });
    expect((h.versions as { by?: string }[])[0]?.by).toBe(`${COURRIEL} (invited)`);
    expect((h.versions as { by?: string }[]).at(-1)?.by).toBeUndefined();
  });

  it('sans le droit « claude », ou l’invitation retirée, l’accès tombe au prochain appel', async () => {
    const { id } = await unProjet();
    expect(await laRequete(unBranchement(id), ['contenu', 'publier'], id)).toEqual({ refus: 'le propriétaire du projet a retiré cet accès' });
    expect(await laRequete(unBranchement(id), null, id)).toEqual({ refus: 'le propriétaire du projet a retiré cet accès' });
    // Le branchement du propriétaire lui-même (sans `invite`) : son compte, comme avant.
    const r = await leCompteQuiAgit({ ...unBranchement(id, null), compte: PROPRIETAIRE }, desInvitations(id, null));
    expect(r).toEqual({ passe: true, compte: PROPRIETAIRE });
  });

  it('une invitation illisible ne laisse pas passer : la panne est dite', async () => {
    const r = await leCompteQuiAgit(unBranchement(randomUUID()), async () => ({ lu: false as const, pourquoi: 'base en panne' }));
    expect(r).toMatchObject({ passe: false, panne: 'base en panne' });
  });

  it('il ne crée aucun projet, et ne pose une clé qu’avec le droit « cles »', async () => {
    const { memoire, id } = await unProjet();
    const sansCles = await laRequete(unBranchement(id), ['claude'], id);
    if ('refus' in sansCles) throw new Error(sansCles.refus);
    const c = contexte(memoire, sansCles.compte, sansCles.portee);
    expect(await rendu(c, 'create_project', { app_json: EXEMPLE_D_APP_JSON })).toMatchObject({ refuse: true, code: 'reserve_au_proprietaire' });
    expect(await rendu(c, 'set_secret', { project: id, name: 'ANTHROPIC_API_KEY', value: 'sk-x' })).toMatchObject({ refuse: true, code: 'reserve_au_proprietaire' });
    expect(memoire.etats.get(id)!.secrets.size).toBe(0);
    expect(refusDeLInvite({ attache: randomUUID(), projet: id, invite: { compte: INVITE, courriel: COURRIEL, droits: ['claude', 'cles'] } }, 'set_secret')).toBeNull();
    // La mise en ligne lui est ouverte (Antoine, 20/12 : « toujours »).
    expect(refusDeLInvite(sansCles.portee, 'publish')).toBeNull();
    expect(refusDeLInvite(undefined, 'create_project')).toBeNull();
  });

  it('un chantier ouvert par quelqu’un d’autre se dit avec son auteur, et ne se reprend pas sans la personne', async () => {
    const { memoire, id } = await unProjet();
    await rendu(contexte(memoire, PROPRIETAIRE), 'ouvrir_chantier', { project: id, intention: 'Refaire l’accueil' });
    const r = await laRequete(unBranchement(id), ['claude'], id);
    if ('refus' in r) throw new Error(r.refus);
    const o = await rendu(contexte(memoire, r.compte, r.portee), 'ouvrir_chantier', { project: id, intention: 'Changer le titre' });
    expect(o).toMatchObject({ refuse: true, code: 'chantier_ouvert' });
    expect(String(o.fait)).toMatch(/Someone else.*by the owner of the project/);
    expect(String(o.geste)).toMatch(/only if the person says/);
  });
});
