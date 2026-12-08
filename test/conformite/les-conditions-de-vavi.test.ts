/** Les conditions générales et l'accord de sous-traitance (RGPD art. 28) de vavi : les deux langues au même nombre de
 * sections, sans passage resté à compléter, et les chiffres tirés du code qui les applique (engagement, grâce, corbeille). */
import { describe, expect, it } from 'vitest';
import { CONDITIONS } from '@/app/cgv/le-texte';
import { SOUS_TRAITANCE } from '@/app/sous-traitance/le-texte';
import { JOURS_DE_GRACE } from '@/lib/abonnements/les-offres';
import { JOURS_DE_CORBEILLE } from '@/lib/projets/la-corbeille';

const texte = (p: (typeof CONDITIONS)['fr']) => p.sections.flatMap((s) => [s.titre, ...(s.paragraphes ?? []), ...(s.liste ?? [])]).join('\n');

describe('les conditions de vavi', () => {
  it('CGV et DPA : mêmes sections en français et en anglais, rien à compléter, aucune section vide', () => {
    for (const doc of [CONDITIONS, SOUS_TRAITANCE]) {
      expect(doc.en.sections.length).toBe(doc.fr.sections.length);
      for (const p of Object.values(doc)) {
        expect(texte(p)).not.toMatch(/\[|à confirmer|to be confirmed|TODO/i);
        expect(texte(p)).toContain('info@vavi.dev');
        for (const s of p.sections) expect((s.paragraphes?.length ?? 0) + (s.liste?.length ?? 0), s.titre).toBeGreaterThan(0);
      }
    }
  });
  it('les CGV disent l’absence d’engagement, la grâce, la corbeille et l’export tels que le code les applique', () => {
    for (const p of Object.values(CONDITIONS)) {
      const t = texte(p);
      expect(t).toMatch(/sans engagement de durée|no minimum term/);
      expect(t).not.toMatch(/engage pour|commits you|période d’engagement|commitment period/);
      for (const n of [`${JOURS_DE_GRACE}`, `${JOURS_DE_CORBEILLE}`, '/sous-traitance']) expect(t).toContain(n);
    }
  });
  it('le DPA nomme chaque sous-traitant et le délai d’alerte d’une violation', () => {
    for (const p of Object.values(SOUS_TRAITANCE)) {
      const t = texte(p);
      for (const n of ['OVH SAS', 'Fly.io', 'Supabase', 'Tigris', 'Resend', 'Stripe', '48', `${JOURS_DE_CORBEILLE}`]) expect(t).toContain(n);
    }
  });
});
