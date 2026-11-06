import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { ErreurApi } from './api';
import App from './App';
import { FournisseurAuth } from './auth';
import { FournisseurNotifications } from './composants/Notifications';
import './index.css';

/** Session expirée (401) pendant l'utilisation : retour propre à la page de connexion. */
function siSessionExpiree(erreur: unknown) {
  if (erreur instanceof ErreurApi && erreur.statut === 401 && location.pathname !== '/connexion') {
    location.assign('/connexion?expiree');
  }
}

const client = new QueryClient({
  queryCache: new QueryCache({ onError: siSessionExpiree }),
  mutationCache: new MutationCache({ onError: siSessionExpiree }),
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <FournisseurAuth>
          <FournisseurNotifications>
            <App />
          </FournisseurNotifications>
        </FournisseurAuth>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
