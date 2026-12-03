/**
 * PURE — le SQL montré sur la page d'accueil (retour d'un freelance, 03/12 : « vous parlez de sécurité sans montrer
 * comment »). Ce sont des lignes que `sqlDeLaBase` génère pour la table `notes` de l'app d'essai des notes de frais
 * (`test/donnees/une-app.ts`), à la mise en forme près : `test/accueil.test.ts` vérifie que chacune sort bien du
 * générateur, pour que la page ne montre jamais un SQL que vavi n'écrit pas.
 */

/** Chaque instruction, telle que le générateur l'écrit (une ligne chacune). */
export const INSTRUCTIONS_MONTREES: readonly string[] = [
  'alter table app_notes_de_frais.notes enable row level security;',
  'alter table app_notes_de_frais.notes force row level security;',
  "create policy notes_creation on app_notes_de_frais.notes for insert to authenticated with check (owner_id = auth.uid() and (app_notes_de_frais.a_un_role(array['responsable', 'salarie']::text[]) and (notes.owner_id = auth.uid() or (app_notes_de_frais.gere_l_organisation() and true))));",
  'revoke all on app_notes_de_frais.notes from anon, authenticated;',
  'grant select on app_notes_de_frais.notes to authenticated;',
  'grant insert (id, objet, montant, urgent, categorie), update (objet, montant, urgent, categorie), delete on app_notes_de_frais.notes to authenticated;',
];

/** La même chose, coupée pour se lire : un retour à la ligne avant chaque clause. */
const COUPEES: readonly string[] = [
  INSTRUCTIONS_MONTREES[0]!,
  INSTRUCTIONS_MONTREES[1]!,
  '',
  'create policy notes_creation on app_notes_de_frais.notes',
  '  for insert to authenticated',
  '  with check (owner_id = auth.uid()',
  "    and (app_notes_de_frais.a_un_role(array['responsable', 'salarie']::text[])",
  '    and (notes.owner_id = auth.uid()',
  '      or (app_notes_de_frais.gere_l_organisation() and true))));',
  '',
  INSTRUCTIONS_MONTREES[3]!,
  INSTRUCTIONS_MONTREES[4]!,
  'grant insert (id, objet, montant, urgent, categorie),',
  '  update (objet, montant, urgent, categorie), delete',
  '  on app_notes_de_frais.notes to authenticated;',
];

const MOTS = /\b(alter|table|enable|force|row|level|security|create|policy|on|for|insert|update|delete|select|to|with|check|and|or|revoke|grant|all|from|array|true)\b/g;
const echappe = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Une ligne en HTML : les chaînes et les mots-clés colorés, le reste échappé. */
function enCouleur(ligne: string): string {
  return ligne.split(/('[^']*')/).map((m, i) => (i % 2 === 1
    ? `<span class="s">${echappe(m)}</span>`
    : echappe(m).replace(MOTS, '<span class="m">$1</span>'))).join('');
}

/** Le bloc `<pre>` : une ligne par `<span>`, numérotée par la feuille de style. */
export const SQL_EN_HTML: string = COUPEES.map((l) => `<span>${enCouleur(l) || ' '}</span>`).join('');

/** Le texte du bloc, espaces resserrés : ce que `test/accueil.test.ts` compare au générateur. */
export const SQL_EN_TEXTE: string = COUPEES.join(' ').replace(/\s+/g, ' ').trim();
