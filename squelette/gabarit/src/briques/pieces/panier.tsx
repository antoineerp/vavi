/**
 * La page du panier, servie par le cadre d'une app qui vend : chaque ligne au prix que la plateforme lit en base, la
 * livraison selon le pays choisi, le total qui sera payé, les coordonnées de qui achète (avec ou sans compte), puis le
 * paiement, ouvert par la plateforme. Au retour d'un paiement accepté, le panier se vide et le dit.
 *
 * Son allure (INCIDENT 07/12, une boutique reprise : « c'est fade », tout au même poids, blanc sur blanc) : les étapes de
 * la commande en tête, chaque article en carte avec sa photo (`photo` donnée par `<AjouterAuPanier>`), la quantité en − / +
 * et une corbeille, le formulaire en carte, le récapitulatif qui flotte (ombre teintée), le total en grand dans l'accent,
 * le bouton de paiement sous le total, puis ce qui rassure : le paiement sécurisé et les `promesses` de l'app, mot pour mot.
 * Ce qu'il remplace : une ligne de texte par article, un champ de quantité, « Retirer » souligné, le bouton sous le formulaire.
 *
 * L'étape « Paiement » se fait DANS cette page (Antoine, 07/12) : la session Stripe du compte du propriétaire y est montée
 * (`paiement-integre.ts`), avec les moyens que le marchand a activés chez Stripe (carte, Klarna…). Ce qu'elle remplace : la
 * redirection vers la page de Stripe, gardée quand la plateforme n'ouvre pas de page intégrée (`url`).
 */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, Check, ChevronRight, Lock, Minus, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { Link } from 'react-router';
import { APP } from '../../lib/app';
import { langueCourante } from '../../lib/langue';
import { libellesPour } from '../../lib/libelles';
import { useSession } from '../../lib/session';
import { chiffrer, enDevise, panier, payer, reprendre, usePanier, type Acheteur, type PaiementOuvert, type PanierChiffre } from '../../lib/panier';
import { monterLePaiement } from '../../lib/paiement-integre';
import type { Resultat } from '../../lib/resultat';
import { Patience } from '../etats';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { Photo } from '../Photo';
import { IMAGES, type NomDImage } from '../../images';

export const offerte = APP.fonctions.panier;

export default function Panier() {
  const L = libellesPour(langueCourante());
  const langue = langueCourante();
  const lignes = usePanier();
  const { compte } = useSession();
  const paye = new URLSearchParams(window.location.search).get('payment') === 'success';
  const [pays, setPays] = useState<string>(APP.vente?.livraison.pays[0] ?? '');
  const [retrait, setRetrait] = useState(false);
  const [chiffre, setChiffre] = useState<Resultat<PanierChiffre> | null>(null);
  const [envoi, setEnvoi] = useState<{ readonly enCours: boolean; readonly refus: string | null }>({ enCours: false, refus: null });
  const [cgv, setCgv] = useState(false);
  const [rappel, setRappel] = useState(false);
  const [code, setCode] = useState('');
  const [retire, setRetire] = useState(false);
  const [integre, setIntegre] = useState<Exclude<PaiementOuvert, { url: string }> | null>(null);
  // Une autre adresse de facturation que celle de livraison (ou, sans livraison, une adresse de facturation) : décochée, la même.
  const [autreFacturation, setAutreFacturation] = useState(false);
  const [paysFacture, setPaysFacture] = useState<string>(APP.vente?.livraison.pays[0] ?? 'FR');

  useEffect(() => { if (paye) panier.vider(); }, [paye]);
  // Le lien du courriel de rappel : les articles du panier reviennent, puis le lien s'efface de l'adresse.
  useEffect(() => {
    const u = new URL(window.location.href);
    const code = u.searchParams.get('reprendre');
    if (!code) return;
    u.searchParams.delete('reprendre');
    window.history.replaceState(null, '', u.toString());
    void reprendre(code).then((r) => {
      if (r.forme !== 'donnee') return;
      for (const l of r.donnee.lignes) if (!panier.contient(l.table, l.id, l.option)) panier.ajouter(l.table, l.id, l.quantite, l.option);
    });
  }, []);
  useEffect(() => {
    if (lignes.length === 0) { setChiffre(null); return; }
    let actuel = true;
    void chiffrer(lignes, { pays: pays || null, retrait }, code).then((r) => {
      if (!actuel) return;
      // Un article qui n'existe plus en base sort du panier, et c'est dit : le reste se paie.
      const retirees = r.forme === 'donnee' ? r.donnee.retirees ?? [] : [];
      if (retirees.length > 0) { setRetire(true); for (const l of retirees) panier.retirer(l.table, l.id, l.option); return; }
      setChiffre(r);
    });
    return () => { actuel = false; };
  }, [lignes, pays, retrait, code]);

  if (paye) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-12">
        <h1 className="font-titre text-3xl">{L.votreCommande}</h1>
        <p role="status">{L.paiementConfirme}</p>
        <Link to="/" className="font-medium underline underline-offset-4">{L.continuerMesAchats}</Link>
      </div>
    );
  }
  if (lignes.length === 0) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-12">
        <h1 className="font-titre text-3xl">{L.panier}</h1>
        {retire ? <p role="status">{L.articleRetire}</p> : null}
        <p className="text-sur-fond-attenue">{L.panierVide}</p>
        <Link to="/" className="font-medium underline underline-offset-4">{L.continuerMesAchats}</Link>
      </div>
    );
  }

  const envoyer = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (chiffre?.forme !== 'donnee') return;
    const f = new FormData(e.currentTarget);
    const lu = (k: string): string => String(f.get(k) ?? '').trim();
    const expedie = chiffre.donnee.livraison.adresse && !retrait;
    const acheteur: Acheteur = {
      prenom: lu('prenom'), nom: lu('nom'), courriel: lu('courriel'), ...(lu('telephone') ? { telephone: lu('telephone') } : {}), ...(lu('societe') ? { societe: lu('societe') } : {}), ...(lu('siren') ? { siren: lu('siren') } : {}), ...(lu('tva') ? { tva: lu('tva') } : {}), ...(retrait ? { retrait: true } : {}), ...(rappel ? { rappel: true } : {}),
      ...(expedie ? { adresse: { line1: lu('line1'), ...(lu('line2') ? { line2: lu('line2') } : {}), postal_code: lu('postal_code'), city: lu('city'), country: pays } } : {}),
      ...(autreFacturation ? { facturation: { line1: lu('f_line1'), ...(lu('f_line2') ? { line2: lu('f_line2') } : {}), postal_code: lu('f_postal_code'), city: lu('f_city'), country: paysFacture } } : {}),
    };
    setEnvoi({ enCours: true, refus: null });
    const r = await payer(lignes, acheteur, `${window.location.origin}${window.location.pathname}`, code);
    if (r.forme === 'refus') { setEnvoi({ enCours: false, refus: `${r.raison} ${r.geste}` }); return; }
    if ('url' in r.donnee) { window.location.assign(r.donnee.url); return; }
    setEnvoi({ enCours: false, refus: null });
    setIntegre(r.donnee);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const etape = integre ? 2 : 0;
  const expedieIci = (p: PanierChiffre): boolean => Boolean(p.livraison.adresse) && !retrait;

  const photoDe = (table: string, id: string, option?: string): NomDImage | null => {
    const nom = lignes.find((x) => x.table === table && x.id === id && x.option === option)?.photo;
    return nom && Object.hasOwn(IMAGES, nom) ? (nom as NomDImage) : null;
  };
  const champ = (libelle: string, champ: ReactNode) => (
    <label className="block space-y-1.5"><span className="text-sm font-medium text-sur-fond-attenue">{libelle}</span>{champ}</label>
  );
  const pret = chiffre?.forme === 'donnee' && cgv && !(!retrait && chiffre.donnee.livraison.impossible);

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 md:py-16">
      <ol aria-label={L.etapesDeLaCommande} className="mb-8 flex flex-wrap items-center gap-1.5 text-xs font-medium sm:gap-2 sm:text-sm">
        {[L.panier, L.etapeCoordonnees, L.etapePaiement].map((e, i) => (
          <li key={e} className="flex items-center gap-2" aria-current={i === etape ? 'step' : undefined}>
            {i > 0 ? <ChevronRight aria-hidden className="size-4 text-sur-fond-attenue" strokeWidth={1.5} /> : null}
            <span className={`inline-flex items-center gap-1.5 rounded-bouton px-2.5 py-1 sm:gap-2 sm:px-3 sm:py-1.5 ${i === etape ? 'bg-primary text-primary-foreground' : i < etape ? 'border border-primary text-primary' : 'border border-bordure text-sur-fond-attenue'}`}>
              <span className="tabular-nums">{i + 1}</span>{e}
            </span>
          </li>
        ))}
      </ol>
      <div className="grid items-start gap-10 lg:grid-cols-[1fr_24rem]">
        {integre ? (
          <section className="space-y-6">
            <h1 className="titre-section">{L.etapePaiement}</h1>
            <button type="button" onClick={() => setIntegre(null)} className="inline-flex items-center gap-2 text-sm font-medium underline underline-offset-4">
              <ArrowLeft aria-hidden className="size-4" strokeWidth={1.75} />{L.modifierMesCoordonnees}
            </button>
            <PaiementIntegre p={integre} enEchec={() => { setIntegre(null); setEnvoi({ enCours: false, refus: L.paiementIndisponible }); }} />
          </section>
        ) : null}
        <section className="space-y-10" hidden={integre !== null}>
          <h1 className="titre-section">{L.panier}</h1>
          {retire ? <p role="status" className="text-sm text-sur-fond-attenue">{L.articleRetire}</p> : null}
          {chiffre === null ? <Patience quoi={L.panier} /> : chiffre.forme === 'refus' ? <p role="alert">{chiffre.raison} {chiffre.geste}</p> : (
            <ul className="space-y-4">
              {chiffre.donnee.lignes.map((l) => {
                const photo = photoDe(l.table, l.id, l.option);
                return (
                  <li key={`${l.table}/${l.id}/${l.option ?? ''}`} className="flex gap-4 rounded-lg border border-bordure bg-surface p-4 sm:gap-6">
                    {photo ? <span className="relative size-20 shrink-0 overflow-hidden rounded-md bg-muted sm:size-28"><Photo nom={photo} tailles="112px" className="absolute inset-0 size-full object-cover" /></span> : null}
                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
                      <div className="flex items-start justify-between gap-4">
                        <span className="font-semibold leading-snug">{l.libelle}</span>
                        <button type="button" onClick={() => panier.retirer(l.table, l.id, l.option)} aria-label={`${L.retirer} : ${l.libelle}`}
                          className="-m-2 shrink-0 rounded-md p-2 text-sur-fond-attenue transition-colors hover:bg-muted hover:text-destructive">
                          <Trash2 aria-hidden className="size-5" strokeWidth={1.5} />
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span role="group" aria-label={L.quantite} className="inline-flex items-center rounded-bouton border border-bordure">
                          <button type="button" aria-label={L.unDeMoins} disabled={l.quantite <= 1} onClick={() => panier.changer(l.table, l.id, l.quantite - 1, l.option)}
                            className="inline-flex size-10 items-center justify-center rounded-bouton transition-colors hover:bg-muted disabled:opacity-40"><Minus aria-hidden className="size-4" strokeWidth={1.75} /></button>
                          <span className="min-w-8 text-center font-semibold tabular-nums" aria-live="polite">{l.quantite}</span>
                          <button type="button" aria-label={L.unDePlus} disabled={l.quantite >= 99} onClick={() => panier.changer(l.table, l.id, l.quantite + 1, l.option)}
                            className="inline-flex size-10 items-center justify-center rounded-bouton transition-colors hover:bg-muted disabled:opacity-40"><Plus aria-hidden className="size-4" strokeWidth={1.75} /></button>
                        </span>
                        <span className="text-lg font-semibold tabular-nums">{enDevise(l.centimes * l.quantite, chiffre.donnee.devise, langue)}</span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <form id="vavi-commande" onSubmit={(e) => void envoyer(e)} className="space-y-5 rounded-lg border border-bordure bg-surface p-5 sm:p-8">
            <h2 className="titre-bloc">{L.vosCoordonnees}</h2>
            <div className="grid gap-5 sm:grid-cols-2">
              {champ(L.prenom, <Input name="prenom" required maxLength={60} autoComplete="given-name" />)}
              {champ(L.nom, <Input name="nom" required maxLength={60} autoComplete="family-name" />)}
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              {champ(L.courriel, <Input name="courriel" type="email" required defaultValue={compte?.email ?? ''} autoComplete="email" />)}
              {champ(`${L.telephone} (${L.facultatif})`, <Input name="telephone" type="tel" maxLength={30} autoComplete="tel" />)}
            </div>
            <details className="text-sm">
              <summary className="cursor-pointer font-medium">{L.pourUneEntreprise} ({L.facultatif})</summary>
              <div className="mt-4 space-y-4">
                {champ(L.raisonSociale, <Input name="societe" maxLength={200} autoComplete="organization" />)}
                <div className="grid gap-4 sm:grid-cols-2">
                  {champ(L.siren, <Input name="siren" inputMode="numeric" maxLength={20} />)}
                  {champ(L.tvaIntracom, <Input name="tva" maxLength={20} />)}
                </div>
              </div>
            </details>
            {chiffre?.forme === 'donnee' && chiffre.donnee.livraison.adresse ? (
              <div className="border-t border-bordure pt-5"><fieldset className="space-y-5">
                {chiffre.donnee.livraison.retrait ? (
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={retrait} onChange={(e) => setRetrait(e.target.checked)} className="size-4 accent-primary" />
                    <span>{L.retraitSurPlace} — {chiffre.donnee.livraison.retrait}</span>
                  </label>
                ) : null}
                {retrait ? null : (
                  <>
                    <legend className="titre-bloc">{L.adresseDeLivraison}</legend>
                    {champ(L.adresse, <Input name="line1" required maxLength={200} autoComplete="address-line1" />)}
                    {champ(`${L.adresseLigne2} (${L.facultatif})`, <Input name="line2" maxLength={200} autoComplete="address-line2" />)}
                    <div className="grid gap-5 sm:grid-cols-[1fr_2fr]">
                      {champ(L.codePostal, <Input name="postal_code" required maxLength={20} autoComplete="postal-code" />)}
                      {champ(L.ville, <Input name="city" required maxLength={120} autoComplete="address-level2" />)}
                    </div>
                    {champ(L.pays, (
                      <select value={pays} onChange={(e) => setPays(e.target.value)} className="h-11 w-full rounded-md border border-input bg-surface px-3">
                        {chiffre.donnee.livraison.pays.map((p) => <option key={p} value={p}>{nomDuPays(p, langue)}</option>)}
                      </select>
                    ))}
                  </>
                )}
              </fieldset></div>
            ) : null}
            {chiffre?.forme === 'donnee' ? (
              <fieldset className="space-y-5 border-t border-bordure pt-5">
                {expedieIci(chiffre.donnee) ? <legend className="sr-only">{L.adresseDeFacturation}</legend> : null}
                <label className="flex items-center gap-2 text-sm">
                  {expedieIci(chiffre.donnee) ? (
                    <><input type="checkbox" checked={!autreFacturation} onChange={(e) => setAutreFacturation(!e.target.checked)} className="size-4 accent-primary" />
                      <span><strong className="font-medium">{L.adresseDeFacturation}</strong> : {L.facturationIdentique}</span></>
                  ) : (
                    <><input type="checkbox" checked={autreFacturation} onChange={(e) => setAutreFacturation(e.target.checked)} className="size-4 accent-primary" />
                      <span>{L.ajouterFacturation} ({L.facultatif})</span></>
                  )}
                </label>
                {autreFacturation ? (
                  <>
                    <p className="titre-bloc">{L.adresseDeFacturation}</p>
                    {champ(L.adresse, <Input name="f_line1" required maxLength={200} autoComplete="billing address-line1" />)}
                    {champ(`${L.adresseLigne2} (${L.facultatif})`, <Input name="f_line2" maxLength={200} autoComplete="billing address-line2" />)}
                    <div className="grid gap-5 sm:grid-cols-[1fr_2fr]">
                      {champ(L.codePostal, <Input name="f_postal_code" required maxLength={20} autoComplete="billing postal-code" />)}
                      {champ(L.ville, <Input name="f_city" required maxLength={120} autoComplete="billing address-level2" />)}
                    </div>
                    {champ(L.pays, (
                      <select value={paysFacture} onChange={(e) => setPaysFacture(e.target.value)} autoComplete="billing country" className="h-11 w-full rounded-md border border-input bg-surface px-3">
                        {lesPays(langue).map(([code, nom]) => <option key={code} value={code}>{nom}</option>)}
                      </select>
                    ))}
                  </>
                ) : null}
              </fieldset>
            ) : null}
            <label className="flex items-start gap-3 border-t border-bordure pt-5 text-sm">
              <input type="checkbox" required checked={cgv} onChange={(e) => setCgv(e.target.checked)} className="mt-0.5 size-4 accent-primary" />
              <span>{L.accepterLesCgv} <Link to="/conditions-de-vente" className="underline underline-offset-4">{L.lesCgv}</Link></span>
            </label>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" checked={rappel} onChange={(e) => setRappel(e.target.checked)} className="mt-0.5 size-4 accent-primary" />
              <span>{L.rappelDuPanier}</span>
            </label>
          </form>
        </section>
        {chiffre?.forme === 'donnee' ? (
          <aside aria-label={L.recapitulatif} className="space-y-5 rounded-lg border border-bordure bg-surface p-6 ombre-teintee lg:sticky lg:top-24">
            <h2 className="titre-bloc">{L.recapitulatif}</h2>
            <dl className="space-y-3">
              {chiffre.donnee.recapitulatif.map((r) => (
                <div key={r.libelle} className={`flex items-baseline justify-between gap-4 ${r.total ? 'border-t border-bordure pt-4' : 'text-sm'}`}>
                  <dt className={r.total ? 'font-semibold' : 'text-sur-fond-attenue'}>{r.libelle}</dt>
                  <dd className={`tabular-nums ${r.total ? 'font-titre text-3xl text-accent-texte' : 'font-medium'}`}>{r.texte ?? (typeof r.centimes === 'number' ? enDevise(r.centimes, chiffre.donnee.devise, langue) : '—')}</dd>
                </div>
              ))}
            </dl>
            {APP.vente?.remise && !integre ? (
              <form className="flex gap-2"
                onSubmit={(e) => { e.preventDefault(); setCode(String(new FormData(e.currentTarget).get('code') ?? '').trim()); }}>
                <Input name="code" aria-label={L.codePromo} placeholder={L.codePromo} defaultValue={code} maxLength={60} className="h-10" />
                <Button type="submit" variant="outline" className="h-10">{L.appliquer}</Button>
              </form>
            ) : null}
            {envoi.refus ? <p role="alert" className="text-sm">{envoi.refus}</p> : null}
            {integre ? null : (
              <Button type="submit" form="vavi-commande" size="lg" className="h-12 w-full text-base" disabled={envoi.enCours || !pret}>
                <Lock aria-hidden className="size-4" strokeWidth={1.75} />{L.allerAuPaiement}
              </Button>
            )}
            <ul className="space-y-2 border-t border-bordure pt-4 text-sm text-sur-fond-attenue">
              <li className="flex gap-2"><ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-accent-texte" strokeWidth={1.5} />{L.paiementSecurise}</li>
              {(APP.promesses ?? []).map((p) => <li key={p.texte} className="flex gap-2"><Check aria-hidden className="mt-0.5 size-4 shrink-0 text-accent-texte" strokeWidth={1.75} />{p.texte}</li>)}
            </ul>
          </aside>
        ) : null}
      </div>
    </div>
  );
}

/** La page de paiement de Stripe, montée dans le panier ; retirée en le quittant. `enEchec` : Stripe.js ne s'est pas chargé. */
function PaiementIntegre({ p, enEchec }: { readonly p: Exclude<PaiementOuvert, { url: string }>; readonly enEchec: () => void }) {
  const ici = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let actif = true;
    let retirer: (() => void) | null = null;
    if (ici.current) void monterLePaiement(ici.current, p).then((r) => { if (actif) retirer = r; else r(); }, () => { if (actif) enEchec(); });
    return () => { actif = false; retirer?.(); };
  }, [p]);
  return <div ref={ici} className="min-h-[32rem] overflow-hidden rounded-lg border border-bordure bg-surface" />;
}

/** Les pays d'une adresse de facturation (ISO 3166-1), nommés dans la langue de l'app et rangés par nom. */
const CODES_DES_PAYS = ('AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CD CF CG CH CI '
  + 'CK CL CM CN CO CR CU CV CW CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT '
  + 'GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC '
  + 'MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PR PS PT PW '
  + 'PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY '
  + 'UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW').split(' ');
function lesPays(langue: string): ReadonlyArray<readonly [string, string]> {
  return CODES_DES_PAYS.map((c) => [c, nomDuPays(c, langue)] as const).sort((a, b) => a[1].localeCompare(b[1], langue));
}

/** Le nom d'un pays dans la langue de l'app ; son code quand le navigateur ne le connaît pas. */
function nomDuPays(code: string, langue: string): string {
  try { return new Intl.DisplayNames([langue], { type: 'region' }).of(code) ?? code; } catch { return code; }
}
