import { LoaderCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { useAuth } from './auth';
import Gabarit from './composants/Gabarit';
import ChangementObligatoire from './pages/ChangementObligatoire';
import Connexion from './pages/Connexion';
import { AccesRefuse, PageIntrouvable } from './pages/PageMessage';
import PageImpression from './pages/ordres/impression/PageImpression';
import PageDetailOrdre from './pages/ordres/PageDetailOrdre';
import PageOrdres from './pages/ordres/PageOrdres';
import ImpressionEvenement from './pages/journal/ImpressionEvenement';
import PageJournal from './pages/journal/PageJournal';
import PageParametres from './pages/parametres/PageParametres';
import PageSituation from './pages/situation/PageSituation';
import PageFonctionnaires from './pages/fonctionnaires/PageFonctionnaires';
import PageDetailFonctionnaire from './pages/fonctionnaires/PageDetailFonctionnaire';

/** Affiche la page seulement si l'utilisateur est connecté (et a la permission demandée). */
function Protege({ permission, children }: { permission?: string; children: ReactNode }) {
  const { utilisateur, chargement, peut } = useAuth();

  if (chargement) {
    return (
      <div className="flex min-h-screen items-center justify-center text-cdc-700">
        <LoaderCircle className="h-8 w-8 animate-spin" />
      </div>
    );
  }
  if (!utilisateur) return <Navigate to="/connexion" replace />;
  if (utilisateur.doitChangerMotDePasse) return <ChangementObligatoire />;
  if (permission && !peut(permission)) {
    return <AccesRefuse />;
  }
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/connexion" element={<Connexion />} />
      {/* Documents officiels : page A4 sans le menu de l'application */}
      <Route
        path="/ordres/:uid/imprimer/:document"
        element={<Protege permission="ordres.imprimer"><PageImpression /></Protege>}
      />
      <Route path="/journal/:id/imprimer" element={<Protege permission="journal.voir"><ImpressionEvenement /></Protege>} />
      <Route
        element={
          <Protege>
            <Gabarit />
          </Protege>
        }
      >
        <Route index element={<Protege permission="ordres.voir"><PageOrdres /></Protege>} />
        <Route path="ordres/:uid" element={<Protege permission="ordres.voir"><PageDetailOrdre /></Protege>} />
        <Route path="fonctionnaires" element={<Protege permission="fonctionnaires.voir"><PageFonctionnaires /></Protege>} />
        <Route path="fonctionnaires/:id" element={<Protege permission="fonctionnaires.voir"><PageDetailFonctionnaire /></Protege>} />
        <Route path="situation" element={<Protege permission="situation.voir"><PageSituation /></Protege>} />
        <Route path="parametres" element={<Protege permission="utilisateurs.gerer"><PageParametres /></Protege>} />
        <Route path="journal" element={<Protege permission="journal.voir"><PageJournal /></Protege>} />
        <Route path="*" element={<PageIntrouvable />} />
      </Route>
    </Routes>
  );
}
