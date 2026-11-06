import type { BaremeCourant } from './types';

/** 1600 → "1 600" (espace insécable fine, format marocain/français) */
export function dirhams(montant: string | number): string {
  const n = Number(montant);
  // 1 600 (montant rond) ; 985,50 (toujours 2 décimales dès qu'il y a des centimes)
  const decimales = Number.isInteger(n) ? 0 : 2;
  return n.toLocaleString('fr-FR', { minimumFractionDigits: decimales, maximumFractionDigits: 2 });
}

/** Documents comptables : toujours 2 décimales pour que les colonnes s'alignent (500,00 · 85,50) */
export function dirhamsComptable(montant: string | number): string {
  return Number(montant).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function libelleBareme(b: BaremeCourant | null): string {
  if (!b) return '—';
  return `${dirhams(b.montant)} DH/${b.mode === 'par_taux' ? 'taux' : 'jour'}`;
}

/** RIB affiché par blocs : 007 810 0001234567890123 45 */
export function formaterRib(rib: string | null): string {
  if (!rib) return '—';
  return `${rib.slice(0, 3)} ${rib.slice(3, 6)} ${rib.slice(6, 22)} ${rib.slice(22)}`;
}

/** "2026-10-13T08:00" → "13/10/2026 08:00" ; "2026-10-13" → "13/10/2026" */
export function dateFr(valeur: string | null | undefined): string {
  if (!valeur) return '—';
  const [date, heure] = valeur.split('T');
  const [a, m, j] = date.split('-');
  return heure ? `${j}/${m}/${a} ${heure.slice(0, 5)}` : `${j}/${m}/${a}`;
}

/** Date et heure d'un événement (ISO avec fuseau) en heure locale du poste */
export function horodatageFr(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}

/** Date du jour au format AAAA-MM-JJ (heure locale) */
export function aujourdhui(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** « Rabat → Fès et retour », ou « Rabat → Fès → Meknès » si le retour se fait ailleurs */
export function itineraire(d: { lieuDepart: string; destination: string; lieuRetour: string }): string {
  return d.lieuRetour && d.lieuRetour !== d.lieuDepart
    ? `${d.lieuDepart} → ${d.destination} → ${d.lieuRetour}`
    : `${d.lieuDepart} → ${d.destination} et retour`;
}
