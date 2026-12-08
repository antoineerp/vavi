/**
 * Dans l'aperçu, l'entrée du propriétaire par sa console (`/projets/<id>/entrer`, 27/11) : son compte d'app n'a pas de
 * mot de passe, la porte seule le laissait bloqué (08/12 : un client ouvrait le lien de son aperçu et repartait). Hors
 * aperçu, rien : l'app en ligne ne nomme pas la plateforme à ses visiteurs. PURE.
 */
export function entreeDuProprietaire(o: { readonly apercu: boolean; readonly console: string | undefined; readonly projet: string }): string | null {
  if (!o.apercu || !o.console || !/^[0-9a-f-]{36}$/.test(o.projet)) return null;
  try {
    return new URL(`/projets/${o.projet}/entrer`, o.console).toString();
  } catch {
    return null;
  }
}
