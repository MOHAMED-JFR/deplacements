import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import type { Referentiels } from './types';

/** Grades, juridictions et services (gardés en mémoire 10 minutes). */
export function useReferentiels() {
  return useQuery({
    queryKey: ['referentiels'],
    queryFn: () => api.get<Referentiels>('/referentiels'),
    staleTime: 10 * 60 * 1000,
  });
}
