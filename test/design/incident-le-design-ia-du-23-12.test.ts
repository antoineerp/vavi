/**
 * INCIDENT DU 23/12 (Antoine : « dans une génération de site il y a encore trop le design IA » ; relevé sur trois sites
 * d'essai, /mnt/project-files/design-ia-23-12/) : un surtitre sur chaque titre, imposé par le guide (« the same
 * overline-and-title pair ») ; le même plan de récit d'un métier à l'autre ; le guide qui conseillait encore des polices
 * retirées, le texte en dégradé et le maillage ; une page Contact d'une seule forme, son titre hors du conteneur ; des
 * effets qui laissaient un écran vide ; le dessin à la main exigé partout ; le contrôle du logo qui disait « le nom est en
 * texte » sur trois sites qui avaient un logo (la capture sert l'app sous une base). Décision d'Antoine 23/12 : « oui pour
 * les 2 recommandations ». Rouge sur le code d'avant (36f21f1), vert après.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ECRIRE_LA_DIRECTION, LE_LANGAGE, CE_QUI_TRAHIT } from '@/lib/design/le-langage';
import { REGLES } from '@/lib/design/regles/toutes';
import { FORMES_QUI_TRAHISSENT, leDessinDeLaPage } from '@/lib/design/ce-qui-trahit-la-page';
import { RELEVER_LA_PAGE } from '@/lib/seo/le-releve-de-la-page';
import { POLICES_RETIREES } from '@/lib/backend/fige/polices';
import { unManifeste } from '../aides/un-manifeste';

const guide = [...ECRIRE_LA_DIRECTION, ...LE_LANGAGE].join('\n');
const regle = (id: string) => REGLES.find((r) => r.id === id)!;
const echapper = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

describe('le design IA du 23/12, retiré pour tous les futurs sites', () => {
  it('le surtitre est l’exception, jamais la paire de chaque titre ; il est dit quand il revient partout', () => {
    expect(guide).not.toMatch(/overline-and-title pair/);
    expect(guide).toMatch(/once or twice a page at most/);
    expect(CE_QUI_TRAHIT.join('\n')).toMatch(/overline/i);
    expect(FORMES_QUI_TRAHISSENT.map((f) => f.id)).toContain('surtitres-partout');
  });

  it('le récit suit le métier : ni nombre de chapitres imposé, ni la même suite d’un site à l’autre', () => {
    expect(guide).not.toMatch(/six chapters/);
    expect(guide).toMatch(/never the same template sequence/);
    expect(regle('le-recit').texte).not.toMatch(/six chapitres/);
  });

  it('une police retirée n’est plus nommée que dans la phrase qui dit qu’elle ne l’est plus', () => {
    for (const p of POLICES_RETIREES) {
      const n = guide.match(new RegExp(`\\b${echapper(p)}\\b(?! Mono)`, 'g'))?.length ?? 0;
      expect({ p, n }).toEqual({ p, n: 1 });
    }
  });

  it('ni texte en dégradé ni taches floues conseillés ; l’attribut de section qui ne compile pas n’est plus donné', () => {
    expect(LE_LANGAGE.join('\n')).not.toMatch(/texte-degrade|maillage/);
    expect(LE_LANGAGE.join("\n")).not.toMatch(/(?<!data-)section="/);
    const d = readFileSync('lib/backend/app/manifeste.ts', 'utf8');
    expect(d).not.toMatch(/maillage \(two soft colour blurs/);
    expect(d).not.toMatch(/may go from the accent to the second hue/);
  });

  it('la page Contact a plusieurs formes, et une section seule dans la page reste dans le conteneur', () => {
    const sections = readFileSync('squelette/gabarit/src/briques/sections.tsx', 'utf8');
    expect(sections).toMatch(/forme\?: 'cote' \| 'coordonnees' \| 'lettre' \| 'photo'/);
    expect(sections).toMatch(/\[main>&\]:max-w-6xl/);
    expect(JSON.stringify(regle('les-sections-pretes'))).toMatch(/forme/);
  });

  it('un effet fixé au défilement ne laisse plus un écran vide', () => {
    const effets = readFileSync('squelette/gabarit/src/briques/effets.tsx', 'utf8');
    expect(effets).not.toMatch(/min-h-\[(60|70)vh\]/);
  });

  it('le dessin est facultatif : absent, rien n’est dit ; le logo = un symbole dessiné et le nom en vraie police', () => {
    expect(leDessinDeLaPage(unManifeste({ nature: 'site' }), { ...Object.fromEntries(FORMES_QUI_TRAHISSENT.map((f) => [f.id, { n: 0, exemple: '' }])), logo: { n: 0, exemple: '' }, dessin: { n: 0, exemple: '' } } as never)).toBeUndefined();
    expect(regle('le-logo').texte).toMatch(/police|font/);
    expect(regle('le-logo').texte).not.toMatch(/lettres? (dessinée|tracée)s? (une à une|en tracés)/);
  });

  it('le relevé reconnaît le lien de la marque quand l’app est servie sous une base', () => {
    expect(RELEVER_LA_PAGE).toMatch(/document\.baseURI/);
  });
});
