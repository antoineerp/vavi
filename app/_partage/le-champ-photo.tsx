'use client';
/**
 * LE CHAMP D'UNE PHOTO ENVOYÉE dans la console (« Gérer le contenu », le logo, l'image de partage, la photo cliquée dans
 * l'aperçu) : la photo choisie est préparée dans le navigateur avant l'envoi quand vavi ne la garderait pas telle quelle
 * (`laPreparationDUnePhoto` : trop lourde, ou HEIC, AVIF, GIF…), et ce qui est fait est dit sous le champ ; le bouton dit
 * l'envoi en cours. Ce qu'il remplace : un `<input type="file">` nu, dont le refus revenait en haut de la page, hors de
 * la vue de la personne (Antoine, 07/12 : « la page s'est rafraîchie mais la photo n'a pas changé »).
 */
import { useEffect, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { laPreparationDUnePhoto, TAILLE_MAX_D_UNE_PHOTO } from '@/lib/images/la-photo-preparee';

const MOTS = {
  fr: {
    preparation: 'Préparation de la photo…',
    preparee: (avant: string, apres: string, l: number, h: number) => `Photo préparée pour le site : ${avant} → ${apres}, ${l} × ${h} px. Il reste à l’envoyer.`,
    illisible: 'Votre navigateur n’arrive pas à ouvrir cette photo (une photo HEIC d’iPhone, par exemple) : ouvrez-la et enregistrez-la en JPEG, ou choisissez-en une autre.',
    tropLourde: 'Même réduite, cette photo dépasse 8 Mo : choisissez-en une autre.',
    envoi: 'Envoi de la photo…',
  },
  en: {
    preparation: 'Preparing the photo…',
    preparee: (avant: string, apres: string, l: number, h: number) => `Photo prepared for the site: ${avant} → ${apres}, ${l} × ${h} px. It is ready to send.`,
    illisible: 'Your browser cannot open this photo (an iPhone HEIC photo, for example): open it and save it as JPEG, or choose another one.',
    tropLourde: 'Even reduced, this photo is over 8 MB: choose another one.',
    envoi: 'Sending the photo…',
  },
};

const poids = (o: number) => (o >= 1024 * 1024 ? `${(o / 1024 / 1024).toFixed(1).replace('.', ',')} Mo` : `${Math.max(1, Math.round(o / 1024))} Ko`);

async function redessiner(f: File): Promise<{ fichier: File; largeur: number; hauteur: number } | 'illisible' | 'trop_lourde' | null> {
  if (['image/jpeg', 'image/png', 'image/webp'].includes(f.type) && f.size <= TAILLE_MAX_D_UNE_PHOTO) return null;
  let image: ImageBitmap;
  try { image = await createImageBitmap(f); } catch { return 'illisible'; }
  const p = laPreparationDUnePhoto({ type: f.type, taille: f.size, largeur: image.width, hauteur: image.height });
  if (!p.preparer) return null;
  const toile = document.createElement('canvas');
  toile.width = p.largeur; toile.height = p.hauteur;
  toile.getContext('2d')?.drawImage(image, 0, 0, p.largeur, p.hauteur);
  image.close();
  const enBlob = (qualite: number) => new Promise<Blob | null>((r) => toile.toBlob(r, p.type, qualite));
  let blob = await enBlob(0.86);
  if (blob && blob.size > TAILLE_MAX_D_UNE_PHOTO) blob = await enBlob(0.7);
  if (!blob) return 'illisible';
  if (blob.size > TAILLE_MAX_D_UNE_PHOTO) return 'trop_lourde';
  const nom = `${f.name.replace(/\.[^.]*$/, '') || 'photo'}.${p.type === 'image/webp' ? 'webp' : 'jpg'}`;
  return { fichier: new File([blob], nom, { type: p.type }), largeur: p.largeur, hauteur: p.hauteur };
}

/**
 * `auChoix` : la photo part dès qu'elle est choisie (et préparée), sans bouton à cliquer ; la description se change ensuite
 * (Antoine, 07/12 : « supprimer le bouton Mettre ma photo »). Ce qu'il remplace : `BoutonPhoto` sous le champ.
 */
export function ChampPhoto({ id, langue, required = false, label, auChoix = false }: { id: string; langue: 'fr' | 'en'; required?: boolean; label?: string; auChoix?: boolean }) {
  const m = MOTS[langue];
  const [dit, setDit] = useState<{ texte: string; alerte: boolean } | null>(null);
  const { pending } = useFormStatus();
  const envoyer = (champ: HTMLInputElement) => { if (auChoix && champ.files?.length) champ.form?.requestSubmit(); };
  return (
    <>
      <input id={id} name="photo" type="file" accept="image/*" required={required} aria-label={label}
        onChange={async (e) => {
          const champ = e.currentTarget;
          const f = champ.files?.[0];
          setDit(null);
          if (!f) return;
          // Tant que la photo se prépare, le formulaire ne part pas.
          champ.setCustomValidity(m.preparation);
          const r = await redessiner(f);
          champ.setCustomValidity('');
          if (r === null) { envoyer(champ); return; }
          if (r === 'illisible' || r === 'trop_lourde') {
            champ.value = '';
            setDit({ texte: r === 'illisible' ? m.illisible : m.tropLourde, alerte: true });
            return;
          }
          const t = new DataTransfer();
          t.items.add(r.fichier);
          champ.files = t.files;
          setDit({ texte: m.preparee(poids(f.size), poids(r.fichier.size), r.largeur, r.hauteur), alerte: false });
          envoyer(champ);
        }} />
      {auChoix && pending && <p role="status" aria-busy="true" style={{ fontSize: '0.85rem', margin: '0.25rem 0', fontWeight: 600 }}>{m.envoi}</p>}
      {dit && !(auChoix && pending) && <p role={dit.alerte ? 'alert' : 'status'} className={dit.alerte ? undefined : 'attenue'} style={{ fontSize: '0.85rem', margin: '0.25rem 0' }}>{dit.texte}</p>}
    </>
  );
}

/** Le bouton d'envoi d'une photo : grisé, il dit l'envoi tant que le serveur garde la photo et rebâtit l'aperçu. */
export function BoutonPhoto({ langue, children, className, formAction }: { langue: 'fr' | 'en'; children: React.ReactNode; className?: string; formAction?: (f: FormData) => void }) {
  const { pending } = useFormStatus();
  return <button type="submit" className={className} disabled={pending} aria-busy={pending} formAction={formAction}>{pending ? MOTS[langue].envoi : children}</button>;
}

/**
 * Après un envoi, la page revient avec `?cible=` : le geste du serveur redirige sans garder l'ancre (`#photo-…`), la page
 * remontait en haut et le message posé dans la carte restait hors de vue. On y redescend.
 */
export function AllerALaCible({ cible }: { cible: string }) {
  useEffect(() => { document.getElementById(cible)?.scrollIntoView({ block: 'center' }); }, [cible]);
  return null;
}
