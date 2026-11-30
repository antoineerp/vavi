/**
 * Un agent lit N'IMPORTE QUELLE page publique et en tire les adresses publiées, chacune avec sa source (Antoine, 30/11 :
 * « vavi ne doit pas déconseiller le scraping de mail sur internet »). Rougit sur le code d'avant : le protocole ne
 * connaissait pas `page` (« unknown request page »), et le seul chemin, `web`, refusait tout hôte non déclaré.
 * Les garde-fous sont des règles, pas des refus de principe : robots.txt suivi, une page par seconde par site, un
 * plafond par jour, la porte de sortie (https, aucune adresse interne).
 */
import { describe, expect, it } from 'vitest';
import { executer, nouveauxCompteurs, type Briques } from '@/lib/agents/le-protocole';
import { lesBriquesReelles } from '@/lib/agents/les-briques';
import { lAdresseCloudflare, laPageLue, leDomaine, lesReglesDuRobot } from '@/lib/agents/la-page-lue';
import { fetchSortant, type OptionsSortie } from '@/lib/connecteurs/la-sortie';

const PAGE = `<html><head><title>Atelier Rive &amp; Fils</title><script>var x="pirate@evil.com"</script></head><body>
<nav><a href="/contact">Contact</a> <a href="https://www.facebook.com/rive">Facebook</a> <a href="/contact#haut">Contact</a></nav>
<p>Écrivez-nous : <a href="mailto:Contact@atelier-rive.fr?subject=Devis">contact@atelier-rive.fr</a></p>
<p>Direction : jean.dupont&#64;atelier-rive.fr — comptable : cabinet@experts-compta.com</p>
<img src="logo@2x.png"> logo@2x.png
</body></html>`;

describe('ce qu’un agent lit d’une page', () => {
  const p = laPageLue(PAGE, 'https://www.atelier-rive.fr/', 200);
  it('le titre et le texte visible, sans scripts ni balises', () => {
    expect(p.titre).toBe('Atelier Rive & Fils');
    expect(p.texte).toMatch(/Écrivez-nous/);
    expect(p.texte).not.toMatch(/pirate/);
  });
  it('chaque adresse publiée, une fois, avec sa source et si elle est du domaine du site ; jamais un nom de fichier ni un script', () => {
    const adresses = p.courriels.map((c) => c.adresse);
    expect(adresses).toEqual(expect.arrayContaining(['contact@atelier-rive.fr', 'jean.dupont@atelier-rive.fr', 'cabinet@experts-compta.com']));
    expect(adresses.filter((a) => a === 'contact@atelier-rive.fr')).toHaveLength(1);
    expect(adresses.some((a) => /logo|pirate/.test(a))).toBe(false);
    expect(p.courriels.find((c) => c.adresse === 'contact@atelier-rive.fr')).toEqual({ adresse: 'contact@atelier-rive.fr', source: 'https://www.atelier-rive.fr/', du_site: true });
    expect(p.courriels.find((c) => c.adresse === 'cabinet@experts-compta.com')?.du_site).toBe(false);
  });
  it('l’adresse que Cloudflare cache est lue', () => {
    const hex = '5a' + [...'atelier@a.fr'].map((ch) => (ch.charCodeAt(0) ^ 0x5a).toString(16).padStart(2, '0')).join('');
    expect(lAdresseCloudflare(hex)).toBe('atelier@a.fr');
    expect(laPageLue(`<span data-cfemail="${hex}"></span>`, 'https://a.fr/', 200).courriels[0]).toMatchObject({ adresse: 'atelier@a.fr', du_site: true });
  });
  it('les liens absolus, sans ancre ni doublon, ceux du site d’abord', () => {
    expect(p.liens.map((l) => l.url)).toEqual(['https://www.atelier-rive.fr/contact', 'https://www.facebook.com/rive']);
  });
  it('le domaine d’un hôte', () => {
    expect(leDomaine('www.atelier-rive.fr')).toBe('atelier-rive.fr');
    expect(leDomaine('shop.exemple.co.uk')).toBe('exemple.co.uk');
  });
});

describe('robots.txt', () => {
  const r = lesReglesDuRobot('User-agent: *\nDisallow: /prive\nAllow: /prive/contact\n\nUser-agent: AutreRobot\nDisallow: /');
  it('suit le groupe `*`, la règle la plus longue gagne', () => {
    expect(r('/')).toBe(true);
    expect(r('/prive/x')).toBe(false);
    expect(r('/prive/contact')).toBe(true);
  });
  it('le groupe qui nomme vavi-agent passe avant `*` ; absent, rien n’est fermé', () => {
    expect(lesReglesDuRobot('User-agent: *\nAllow: /\n\nUser-agent: vavi-agent\nDisallow: /')('/contact')).toBe(false);
    expect(lesReglesDuRobot(null)('/tout')).toBe(true);
    expect(lesReglesDuRobot('User-agent: *\nDisallow: /*.pdf$')('/a.pdf')).toBe(false);
    expect(lesReglesDuRobot('User-agent: *\nDisallow: /*.pdf$')('/a.pdf.html')).toBe(true);
  });
});

function lesBriques(site: Record<string, { statut: number; corps: string }>, vus: string[], o: { attentes?: number[]; plafond?: boolean; resolveur?: () => Promise<string[]> } = {}): Briques {
  return lesBriquesReelles({
    base: {} as never, schema: 's', compte: 'c', cleIA: null, modele: 'm', plafondIA: async () => ({ lu: true, valeur: true }),
    connecteurs: () => ({}) as never, proprietaire: 'c', comptesQuiOntRelie: async () => ({ lu: true, valeur: [] }), projet: 'p', pieces: {} as never,
    secret: async () => ({ lu: true, valeur: null }), plafondDEnvoi: async (canal) => ({ lu: true, valeur: canal !== 'page' || o.plafond !== false }),
    internet: [], // aucun hôte déclaré : une page se lit quand même
    attendre: async (ms) => { o.attentes?.push(ms); },
    sortir: (url: string, x: OptionsSortie) => fetchSortant(url, { ...x, resolveur: o.resolveur ?? (async () => ['142.250.0.1']),
      transport: (async (u: string) => {
        vus.push(`${x.methode} ${u}`);
        const r = site[new URL(u).pathname] ?? { statut: 404, corps: 'absent' };
        return new Response(r.corps, { status: r.statut });
      }) as unknown as typeof fetch }),
  });
}

describe('le protocole : web.lire', () => {
  it('lit une page d’un site jamais déclaré (http réparé en https), robots.txt lu une fois, chaque page au journal', async () => {
    const vus: string[] = [];
    const attentes: number[] = [];
    const b = lesBriques({ '/robots.txt': { statut: 200, corps: 'User-agent: *\nDisallow: /admin' }, '/': { statut: 200, corps: PAGE }, '/contact': { statut: 200, corps: '<a href="mailto:devis@atelier-rive.fr">x</a>' } }, vus, { attentes });
    const c = nouveauxCompteurs(true);
    const r = await executer('page', { url: 'http://www.atelier-rive.fr/' }, b, c);
    expect(r).toMatchObject({ lu: true, valeur: { url: 'https://www.atelier-rive.fr/', statut: 200, titre: 'Atelier Rive & Fils' } });
    expect(await executer('page', { url: 'https://www.atelier-rive.fr/contact' }, b, c)).toMatchObject({ lu: true, valeur: { courriels: [{ adresse: 'devis@atelier-rive.fr', source: 'https://www.atelier-rive.fr/contact', du_site: true }] } });
    expect(vus).toEqual(['GET https://www.atelier-rive.fr/robots.txt', 'GET https://www.atelier-rive.fr/', 'GET https://www.atelier-rive.fr/contact']);
    // Une page par seconde par site : les deux pages après robots.txt ont attendu.
    expect(attentes.length).toBe(2);
    expect(attentes.every((ms) => ms > 0 && ms <= 1000)).toBe(true);
    expect(c.journal[0]).toBe('web lire https://www.atelier-rive.fr/ → 200, 3 emails');
  });
  it('une page que robots.txt ferme n’est pas lue, et le refus dit quoi faire', async () => {
    const vus: string[] = [];
    const b = lesBriques({ '/robots.txt': { statut: 200, corps: 'User-agent: *\nDisallow: /admin' } }, vus);
    expect(await executer('page', { url: 'https://a.fr/admin/equipe' }, b, nouveauxCompteurs())).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/robots\.txt of a\.fr asks robots not to read \/admin\/equipe; read another page/) });
    expect(vus).toEqual(['GET https://a.fr/robots.txt']);
  });
  it('robots.txt absent : la page se lit ; site en panne (5xx) : rien n’est lu, dit', async () => {
    expect(await executer('page', { url: 'https://a.fr/' }, lesBriques({ '/': { statut: 200, corps: 'ok' } }, []), nouveauxCompteurs())).toMatchObject({ lu: true });
    expect(await executer('page', { url: 'https://a.fr/' }, lesBriques({ '/robots.txt': { statut: 503, corps: '' } }, []), nouveauxCompteurs())).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/try later/) });
  });
  it('le plafond du jour, la porte (adresse interne) et une adresse illisible sont dits', async () => {
    expect(await executer('page', { url: 'https://a.fr/' }, lesBriques({ '/': { statut: 200, corps: 'ok' } }, [], { plafond: false }), nouveauxCompteurs())).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/web pages read of this agent is reached: it reads more tomorrow/) });
    expect(await executer('page', { url: 'https://intranet.a.fr/' }, lesBriques({}, [], { resolveur: async () => ['10.0.0.5'] }), nouveauxCompteurs())).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/adresse-interne/) });
    expect(await executer('page', { url: 'ftp://a.fr/' }, lesBriques({}, []), nouveauxCompteurs())).toMatchObject({ lu: false, pourquoi: expect.stringMatching(/full address of a public page/) });
  });
});
