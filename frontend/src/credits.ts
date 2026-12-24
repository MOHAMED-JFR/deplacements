import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import type { Zone } from './types';

/** Montants en DH ("1234.50"). disponible = crédit − engagé − réglé */
export interface Solde {
  credit: string;
  engage: string;
  regle: string;
  disponible: string;
}

export type Soldes = Record<Zone, Solde>;

export interface Exercice {
  annee: number;
  clotureLe: string | null;
  cloturePar: string | null;
  /** Ordres enregistrés ou visés, pas encore réglés */
  nonRegles: number;
  soldes: Soldes;
  mouvements: { id: number; zone: Zone; montant: string; motif: string; par: string; le: string }[];
}

export interface Disponible {
  etat: 'sans_limite' | 'non_ouvert' | 'ouvert' | 'cloture';
  disponible: string | null;
}

/** Toutes les requêtes sur les crédits commencent par cette clé (à invalider après un ordre ou un mouvement) */
export const CLE_CREDITS = 'credits';

export function useExercices() {
  return useQuery({ queryKey: [CLE_CREDITS, 'exercices'], queryFn: () => api.get<Exercice[]>('/credits') });
}

/** Crédit restant pour un ordre de cette année et de ce régime */
export function useDisponible(annee: number, zone: Zone) {
  return useQuery({
    queryKey: [CLE_CREDITS, 'disponible', annee, zone],
    queryFn: () => api.get<Disponible>(`/credits/disponible?annee=${annee}&zone=${zone}`),
    enabled: annee >= 2000 && annee <= 2100,
  });
}

export function useCreditsSituation(annee: string, actif: boolean) {
  return useQuery({
    queryKey: [CLE_CREDITS, 'situation', annee],
    queryFn: () => api.get<{ exercice: Pick<Exercice, 'annee' | 'clotureLe' | 'soldes'> | null }>(`/credits/situation?annee=${annee}`),
    enabled: actif && annee !== '',
  });
}
