import { describe, expect, it } from 'vitest';
import { lienPourOuvrirDansClaude } from '@/lib/mcp/l-adresse';

describe('le lien « Ouvrir dans Claude » d’un projet', () => {
  const projet = { id: 'ac803b26-1a1d-40e5-9261-009154af7f99', nom: '  Le  Café & Co ' };

  it('ouvre une conversation neuve de Claude.ai, la demande écrite, le projet nommé par son nom et son identifiant', () => {
    const u = new URL(lienPourOuvrirDansClaude(projet, 'fr'));
    expect(u.origin + u.pathname).toBe('https://claude.ai/new');
    expect(u.searchParams.get('q')).toBe('Avec vavi, ouvre mon projet « Le Café & Co » (ac803b26-1a1d-40e5-9261-009154af7f99) et montre-moi sa fiche.');
  });

  it('parle la langue de la console', () => {
    expect(new URL(lienPourOuvrirDansClaude(projet, 'en')).searchParams.get('q')).toMatch(/^With vavi, open my project "Le Café & Co"/);
  });

  it('un nom fait de caractères spéciaux ne casse pas l’adresse', () => {
    const u = new URL(lienPourOuvrirDansClaude({ id: 'x', nom: 'a?b#c&q=1' }, 'fr'));
    expect([...u.searchParams.keys()]).toEqual(['q']);
    expect(u.hash).toBe('');
  });
});
