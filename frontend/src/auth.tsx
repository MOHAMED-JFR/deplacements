import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, type ReactNode } from 'react';
import { api, ErreurApi } from './api';
import SurveillanceSession from './composants/SurveillanceSession';
import { modePdf } from './hooks';

export type RoleCode = 'admin' | 'responsable_admin' | 'responsable';

export interface Utilisateur {
  id: number;
  identifiant: string;
  nomComplet: string;
  role: RoleCode;
  juridictionId: number | null;
  permissions: string[];
  /** Compte nouveau ou réinitialisé : changement de mot de passe obligatoire */
  doitChangerMotDePasse: boolean;
}

interface ContexteAuth {
  utilisateur: Utilisateur | null;
  chargement: boolean;
  connexion: (identifiant: string, motDePasse: string) => Promise<void>;
  changerMotDePasse: (actuel: string, nouveau: string) => Promise<void>;
  deconnexion: () => Promise<void>;
  peut: (permission: string) => boolean;
}

const Contexte = createContext<ContexteAuth | null>(null);
const CLE = ['auth', 'moi'];

export function FournisseurAuth({ children }: { children: ReactNode }) {
  const client = useQueryClient();

  const { data, isPending } = useQuery({
    queryKey: CLE,
    queryFn: async () => {
      try {
        return await api.get<Utilisateur>('/auth/moi');
      } catch (e) {
        if (e instanceof ErreurApi && e.statut === 401) return null;
        throw e;
      }
    },
    staleTime: 5 * 60 * 1000,
  });

  const utilisateur = data ?? null;

  const valeur: ContexteAuth = {
    utilisateur,
    chargement: isPending,
    async connexion(identifiant, motDePasse) {
      const u = await api.post<Utilisateur>('/auth/connexion', { identifiant, motDePasse });
      client.setQueryData(CLE, u);
    },
    async changerMotDePasse(actuel, nouveau) {
      const u = await api.post<Utilisateur>('/auth/mot-de-passe', { actuel, nouveau });
      client.setQueryData(CLE, u);
    },
    async deconnexion() {
      await api.post('/auth/deconnexion').catch(() => undefined);
      // Rechargement complet : efface toutes les données gardées en mémoire (poste partagé)
      location.assign('/connexion');
    },
    peut: (permission) => utilisateur?.permissions.includes(permission) ?? false,
  };

  return (
    <Contexte.Provider value={valeur}>
      {children}
      {utilisateur && !modePdf() && <SurveillanceSession onDeconnexion={valeur.deconnexion} />}
    </Contexte.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(Contexte);
  if (!ctx) throw new Error('useAuth doit être utilisé dans <FournisseurAuth>');
  return ctx;
}
