import { useQuery } from '@tanstack/react-query';
import { api } from '../../api';
import { useAuth } from '../../auth';
import type { StatutOrdre } from '../../types';

/** Ordres qui attendent une action de l'utilisateur ; null = action hors de ses droits */
export interface EnAttente {
  brouillons: number | null;
  aViser: number | null;
  aRegler: number | null;
}

/** Les files d'attente, dans l'ordre du circuit ; `statut` = filtre de la liste qui les montre */
export const FILES_ATTENTE: { cle: keyof EnAttente; statut: StatutOrdre; libelle: string; aide: string }[] = [
  { cle: 'brouillons', statut: 'brouillon', libelle: 'À enregistrer', aide: 'Brouillons à terminer et enregistrer' },
  { cle: 'aViser', statut: 'enregistre', libelle: 'À viser', aide: 'Ordres enregistrés en attente de visa' },
  { cle: 'aRegler', statut: 'vise', libelle: 'À régler', aide: 'Ordres visés en attente de règlement' },
];

/**
 * Compteurs partagés par le menu et la liste des ordres.
 * Rafraîchis après chaque action sur un ordre (même clé « ordres ») et toutes les minutes.
 * Appel « d'arrière-plan » : une page laissée ouverte sans personne devant ne prolonge pas la session.
 */
export function useEnAttente() {
  const { peut } = useAuth();
  return useQuery({
    queryKey: ['ordres', 'en-attente'],
    queryFn: () => api.getArrierePlan<EnAttente>('/ordres-mission/en-attente'),
    enabled: peut('ordres.voir'),
    refetchInterval: 60_000,
    staleTime: 20_000,
  });
}

export const totalEnAttente = (e: EnAttente | undefined) =>
  e ? FILES_ATTENTE.reduce((t, f) => t + (e[f.cle] ?? 0), 0) : 0;
