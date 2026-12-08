/** Les étapes pour brancher vavi dans Claude.ai : le bouton qui ouvre l'ajout du connecteur déjà rempli, ce qu'on y fait, le
 * premier message, la phrase « utilise toujours vavi », l'adresse à copier en secours. Montrées sur « Commencer » et, tant
 * que Claude n'est pas branché, dans « Mes projets » vide (`lib/administration/le-premier-pas.ts`, 08/12). */
import { TEXTES } from '@/app/_partage/textes';
import { adresseMcp, lienDInstallation } from '@/lib/mcp/l-adresse';
import { Copier } from './copier';

export function LesEtapes({ langue }: { langue: 'fr' | 'en' }) {
  const t = TEXTES[langue].commencer;
  const adresse = adresseMcp();
  return (
    <>
      <p className="attenue">{t.prerequis}</p>
      <p><a className="bouton" href={lienDInstallation(adresse)} target="_blank" rel="noopener noreferrer">{t.ajouter}</a></p>
      <ol className="carte" style={{ paddingLeft: '2rem' }}>
        {t.etapes.map((e, i) => <li key={i} style={{ margin: '0.6rem 0' }}>{e}</li>)}
      </ol>
      <div className="carte">
        <label>{t.premier}</label>
        <div className="ligne"><span style={{ flex: 1 }}>{t.premierTexte}…</span><Copier texte={t.premierTexte} libelle={t.copier} fait={t.copie} /></div>
      </div>
      <div className="carte">
        <label>{t.preference}</label>
        <div className="ligne"><span style={{ flex: 1 }}>{t.preferenceTexte}</span><Copier texte={t.preferenceTexte} libelle={t.copier} fait={t.copie} /></div>
        <p className="attenue">{t.preferenceOu}</p>
      </div>
      <div className="carte">
        <label>{t.adresse}</label>
        <div className="ligne"><code style={{ fontSize: '1rem', wordBreak: 'break-all' }}>{adresse}</code><Copier texte={adresse} libelle={t.copier} fait={t.copie} /></div>
        <p className="attenue">{t.secours}</p>
      </div>
      <p className="attenue">{t.bloque}</p>
    </>
  );
}
