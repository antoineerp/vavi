/** INCIDENT 09/12 : ce que vavi reconnaît d'un fichier lu sur le web avant de le ranger dans une ligne (`attach_files`). */
import { describe, expect, it } from 'vitest';
import { leGenreDuFichier, leNomEtLeType, lesLignesDesignees } from '@/lib/capacites/le-fichier-d-une-adresse';

const o = (t: string | number[]) => (typeof t === 'string' ? new TextEncoder().encode(t) : new Uint8Array(t));

describe('le fichier d’une adresse', () => {
  it('le genre se lit dans les octets : un PDF, une image ; une page web n’est jamais prise pour le fichier', () => {
    expect(leGenreDuFichier(o('%PDF-1.7\n…'))).toMatchObject({ type: 'application/pdf', extension: 'pdf' });
    expect(leGenreDuFichier(o([0xff, 0xd8, 0xff, 0xe0]))).toMatchObject({ type: 'image/jpeg', image: true });
    expect(leGenreDuFichier(o([0x89, 0x50, 0x4e, 0x47, 0x0d]))).toMatchObject({ type: 'image/png' });
    expect(leGenreDuFichier(o('RIFF\0\0\0\0WEBPVP8 '))).toMatchObject({ type: 'image/webp' });
    expect(leGenreDuFichier(o('﻿  <!DOCTYPE html><html>'))).toBe('page_web');
    expect(leGenreDuFichier(o(''))).toBeNull();
  });
  it('le nom vient de Claude ou de l’adresse, l’extension du genre lu ; un zip bureautique garde son type', () => {
    const pdf = leGenreDuFichier(o('%PDF-1.4')) as Exclude<ReturnType<typeof leGenreDuFichier>, null | 'page_web'>;
    expect(leNomEtLeType('https://x.fr/docs/Manuel%20S9.pdf?v=2', pdf)).toEqual({ nom: 'Manuel S9.pdf', type: 'application/pdf' });
    expect(leNomEtLeType('https://x.fr/telecharger?id=4', pdf, 'Manuel-FR')).toEqual({ nom: 'Manuel-FR.pdf', type: 'application/pdf' });
    expect(leNomEtLeType('https://x.fr/a/manuel.html', pdf).nom).toBe('manuel.pdf');
    const zip = leGenreDuFichier(o([0x50, 0x4b, 0x03, 0x04])) as Exclude<ReturnType<typeof leGenreDuFichier>, null | 'page_web'>;
    expect(leNomEtLeType('https://x.fr/tarifs.xlsx', zip).type).toMatch(/spreadsheetml/);
  });
  it('une ligne se désigne par ses valeurs exactes (espaces et casse repliés), jamais par une partie', () => {
    const lignes = [{ id: 'a', langue: 'Français', titre: 'Manuel (français)' }, { id: 'b', langue: 'Anglais', titre: 'Manuel (anglais)' }];
    expect(lesLignesDesignees(lignes, { langue: 'français' })).toEqual(['a']);
    expect(lesLignesDesignees(lignes, { titre: 'Manuel' })).toEqual([]);
    expect(lesLignesDesignees(lignes, {})).toEqual([]);
  });
});
