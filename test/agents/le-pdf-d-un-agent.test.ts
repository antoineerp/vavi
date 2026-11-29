/**
 * Un agent FAIT un PDF et le range, puis l'envoie (Antoine, 29/11, étape 2 : un devis, un bon de commande, une facture
 * faits sans personne devant l'écran). Rougit sur le code d'avant : le protocole ne connaissait pas `joindre`, l'agent
 * « does not write files », et un courriel ne portait aucune pièce jointe.
 * Les règles restent : la ligne sous les règles d'accès du compte, rien rangé ni envoyé pendant un essai, au journal.
 */
import { describe, expect, it } from 'vitest';
import { executer, nouveauxCompteurs, type Briques } from '@/lib/agents/le-protocole';
import { lesBriquesReelles } from '@/lib/agents/les-briques';
import { laRequete, type Configuration } from '@/lib/capacites/le-courriel';
import type { DependancesDesPieces } from '@/lib/capacites/les-pieces-jointes';

const PROJET = '0f0e0d0c-0000-4000-8000-000000000001';
const PDF = Buffer.from('%PDF-1.4 essai').toString('base64');

/** Un seau en mémoire, et la base qui accepte la pièce sur la ligne `d1` seule (comme la RLS d'un compte). */
function unSeau() {
  const seau = new Map<string, { octets: Uint8Array; type: string | null; nom: string }>();
  const lignes = new Map<string, { chemin: string; nom: string; type: string | null }>();
  const d: DependancesDesPieces = {
    schema: async () => ({ lu: true, valeur: 's' }),
    async base(_c, _s, f, a) {
      const cle = `${a.p_table}/${a.p_id}/${a.p_colonne}`;
      if (a.p_id !== 'd1') return { lu: false, pourquoi: 'pièce : cette ligne ne vous est pas ouverte' };
      if (f === 'piece_joindre') { const ancien = lignes.get(cle) ?? null; lignes.set(cle, a.p_piece as never); return { lu: true, valeur: { ancien } }; }
      return { lu: true, valeur: lignes.get(cle) ?? null };
    },
    deposer: async (chemin, octets, type) => { seau.set(chemin, { octets, type, nom: chemin }); return null; },
    lire: async (chemin) => ({ lu: true, valeur: seau.get(chemin)?.octets ?? null }),
    supprimer: async (chemins) => { for (const c of chemins) seau.delete(c); return null; },
  };
  return { seau, d };
}

function lesBriques(pieces: DependancesDesPieces, envois: string[]): Briques {
  return lesBriquesReelles({
    base: {} as never, schema: 's', compte: 'c', cleIA: null, modele: 'm', plafondIA: async () => ({ lu: true, valeur: true }),
    connecteurs: () => ({}) as never, proprietaire: 'c', comptesQuiOntRelie: async () => ({ lu: true, valeur: [] }), projet: PROJET, pieces,
    secret: async (nom) => ({ lu: true, valeur: ({ RESEND_API_KEY: 're_x', COURRIEL_EXPEDITEUR: 'devis@exemple.fr' } as Record<string, string>)[nom] ?? null }),
    plafondDEnvoi: async () => ({ lu: true, valeur: true }),
    envoi: async (_u, i) => { envois.push(i.body); return { ok: true, status: 200, text: async () => '{"id":"e1"}', headers: { get: () => null } }; },
    opposition: { opposees: async () => ({ lu: true, valeur: new Set<string>() }), ajouter: async () => ({ lu: true, valeur: null }), retirer: async () => ({ lu: true, valeur: null }), lister: async () => ({ lu: true, valeur: [] }) }, cleDesLiens: Buffer.alloc(32, 7),
  });
}

describe('fichier.joindre', () => {
  it('range le PDF dans la ligne ; il remplace celui d’avant ; au journal', async () => {
    const { seau, d } = unSeau();
    const c = nouveauxCompteurs();
    const b = lesBriques(d, []);
    expect(await executer('joindre', { table: 'devis', id: 'd1', colonne: 'pdf', fichier: { nom: 'devis-014.pdf', contenu: PDF } }, b, c))
      .toEqual({ lu: true, valeur: { nom: 'devis-014.pdf', type: 'application/pdf', taille: 14 } });
    await executer('joindre', { table: 'devis', id: 'd1', colonne: 'pdf', fichier: { nom: 'devis-014.pdf', contenu: PDF } }, b, c);
    expect(seau.size).toBe(1);
    expect(c.journal[0]).toBe('fichier devis-014.pdf (1 KB) → devis d1 pdf : saved');
  });
  it('une ligne que ce compte ne peut pas modifier : refusé, et rien ne reste dans le seau', async () => {
    const { seau, d } = unSeau();
    expect(await executer('joindre', { table: 'devis', id: 'd2', colonne: 'pdf', fichier: { nom: 'x.pdf', contenu: PDF } }, lesBriques(d, []), nouveauxCompteurs()))
      .toMatchObject({ lu: false, pourquoi: expect.stringMatching(/pas ouverte/) });
    expect(seau.size).toBe(0);
  });
  it('un fichier sans nom, vide ou trop lourd est refusé avant d’atteindre la brique', async () => {
    const { d } = unSeau();
    const b = lesBriques(d, []);
    for (const fichier of [{ contenu: PDF }, { nom: 'a.pdf', contenu: '' }, { nom: 'a/b.pdf', contenu: PDF }, { nom: 'a.pdf', contenu: 'pas du base64 !' },
      { nom: 'a.pdf', contenu: 'A'.repeat(21 * 1024 * 1024) }]) {
      expect((await executer('joindre', { table: 'devis', id: 'd1', colonne: 'pdf', fichier }, b, nouveauxCompteurs())).lu).toBe(false);
    }
  });
  it('pendant un essai, rien n’est rangé', async () => {
    const { seau, d } = unSeau();
    const c = nouveauxCompteurs(true);
    expect(await executer('joindre', { table: 'devis', id: 'd1', colonne: 'pdf', fichier: { nom: 'a.pdf', contenu: PDF } }, lesBriques(d, []), c)).toMatchObject({ lu: true, valeur: { simule: true } });
    expect(seau.size).toBe(0);
    expect(c.journal[0]).toMatch(/not saved \(try\)/);
  });
});

describe('un courriel avec ses pièces', () => {
  it('joint le fichier d’une ligne et un fichier fait par l’agent', async () => {
    const { d } = unSeau();
    const envois: string[] = [];
    const b = lesBriques(d, envois);
    await executer('joindre', { table: 'devis', id: 'd1', colonne: 'pdf', fichier: { nom: 'devis-014.pdf', contenu: PDF } }, b, nouveauxCompteurs());
    const c = nouveauxCompteurs();
    expect(await executer('courriel', { a: 'client@exemple.fr', sujet: 'Votre devis', texte: 'Ci-joint.', pieces: [{ table: 'devis', id: 'd1', colonne: 'pdf' }, { nom: 'cgv.pdf', contenu: PDF }] }, b, c))
      .toEqual({ lu: true, valeur: { envoye: true, id: 'e1' } });
    expect(JSON.parse(envois[0]!).attachments).toEqual([{ filename: 'devis-014.pdf', content: PDF }, { filename: 'cgv.pdf', content: PDF }]);
    expect(c.journal[0]).toBe('courriel → client@exemple.fr (2 files) : sent');
  });
  it('une pièce illisible n’envoie rien ; plus de 5 pièces refusées', async () => {
    const { d } = unSeau();
    const envois: string[] = [];
    expect((await executer('courriel', { a: 'c@e.fr', sujet: 's', texte: 't', pieces: [{ table: 'devis', id: 'd2', colonne: 'pdf' }] }, lesBriques(d, envois), nouveauxCompteurs())).lu).toBe(false);
    expect((await executer('courriel', { a: 'c@e.fr', sujet: 's', texte: 't', pieces: Array(6).fill({ nom: 'a.pdf', contenu: PDF }) }, lesBriques(d, envois), nouveauxCompteurs())).lu).toBe(false);
    expect(envois).toEqual([]);
  });
  it('chaque fournisseur reçoit ses pièces à la forme de son API ; sans pièce, le corps d’avant', () => {
    const e = { a: ['c@e.fr'], sujet: 's', texte: 't', pieces: [{ nom: 'a.pdf', type: 'application/pdf', contenu: PDF }] };
    const de = (fournisseur: Configuration['fournisseur']): Configuration => ({ fournisseur, cles: ['k', 's'], de: 'd@e.fr' });
    expect(JSON.parse(laRequete(de('brevo'), e).body).attachment).toEqual([{ name: 'a.pdf', content: PDF }]);
    expect(JSON.parse(laRequete(de('mailjet'), e).body).Messages[0].Attachments).toEqual([{ ContentType: 'application/pdf', Filename: 'a.pdf', Base64Content: PDF }]);
    expect(JSON.parse(laRequete(de('sendgrid'), e).body).attachments).toEqual([{ content: PDF, filename: 'a.pdf', type: 'application/pdf', disposition: 'attachment' }]);
    expect(JSON.parse(laRequete(de('resend'), { ...e, pieces: [] }).body)).toEqual({ from: 'd@e.fr', to: ['c@e.fr'], subject: 's', text: 't' });
  });
});
// De bout en bout, un vrai PDF fait par jsPDF du gabarit dans un agent construit : test/squelette/une-app-posee-se-construit.test.ts.
