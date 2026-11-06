import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, LoaderCircle, Printer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '../../../api';
import { useAuth } from '../../../auth';
import { useNotifier } from '../../../composants/Notifications';
import type { OrdreMission } from '../../../types';
import DocumentEtatSommesDues from './DocumentEtatSommesDues';
import DocumentOrdreMission from './DocumentOrdreMission';

const DOCUMENTS = {
  'ordre-mission': { api: 'ordre_mission', titre: 'Ordre de mission', fichier: 'Ordre_mission' },
  'etat-sommes-dues': { api: 'etat_sommes_dues', titre: 'État des sommes dues', fichier: 'Etat_sommes_dues' },
} as const;

type CleDocument = keyof typeof DOCUMENTS;

/**
 * Page A4 prête à imprimer. Le bouton ouvre la fenêtre d'impression du navigateur,
 * où l'on peut imprimer ou choisir « Enregistrer au format PDF ».
 */
export default function PageImpression() {
  const { uid = '', document: cle = '' } = useParams();
  const { utilisateur } = useAuth();
  const notifier = useNotifier();
  const [envoi, setEnvoi] = useState(false);
  const doc = DOCUMENTS[cle as CleDocument];

  const { data: o, isPending, isError, error } = useQuery({
    queryKey: ['ordre', uid],
    queryFn: () => api.get<OrdreMission>(`/ordres-mission/${uid}`),
    retry: false,
  });

  // Le titre de la page devient le nom proposé pour le fichier PDF
  useEffect(() => {
    if (!o?.numero || !doc) return;
    const avant = document.title;
    document.title = `${doc.fichier}_${o.numero.replace(/[^\w-]/g, '-')}`;
    return () => {
      document.title = avant;
    };
  }, [o, doc]);

  async function imprimer() {
    setEnvoi(true);
    try {
      await api.post(`/ordres-mission/${uid}/impression`, { document: doc.api });
      window.print();
    } catch (e) {
      notifier('erreur', e instanceof Error ? e.message : 'Impression impossible.');
    } finally {
      setEnvoi(false);
    }
  }

  const retour = (
    <Link to={`/ordres/${uid}`} className="flex items-center gap-1 text-sm text-slate-600 hover:text-cdc-700">
      <ArrowLeft className="h-4 w-4" /> Retour à l’ordre de mission
    </Link>
  );

  if (!doc) return <div className="p-10 text-center">Document inconnu. {retour}</div>;
  if (isPending) return <div className="flex justify-center py-20 text-cdc-700"><LoaderCircle className="h-8 w-8 animate-spin" /></div>;
  if (isError) return <div className="space-y-4 p-10 text-center"><p>{error.message}</p>{retour}</div>;
  if (o.statut === 'brouillon') {
    return (
      <div className="mx-auto max-w-md space-y-4 p-10 text-center">
        <p className="font-medium text-slate-800">Un brouillon ne peut pas être imprimé.</p>
        <p className="text-sm text-slate-500">Enregistrez d’abord l’ordre définitivement : il recevra son numéro officiel.</p>
        {retour}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-200 pb-10">
      <div className="no-print sticky top-0 z-10 border-b border-slate-300 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-3 px-4 py-3">
          {retour}
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-slate-500 sm:inline">Pour un PDF : choisir « Enregistrer au format PDF » comme imprimante.</span>
            <button type="button" onClick={imprimer} disabled={envoi}
              className="flex items-center gap-2 rounded-lg bg-cdc-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cdc-800 disabled:opacity-60">
              {envoi ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
              Imprimer / PDF
            </button>
          </div>
        </div>
      </div>

      {/* Feuille A4 : défilable horizontalement sur petit écran */}
      <div className="overflow-x-auto px-2 sm:px-4">
        <div className="feuille-a4 mx-auto mt-6 w-[210mm] min-h-[297mm] bg-white p-[14mm] text-slate-900 shadow-lg">
          {cle === 'ordre-mission' ? (
            <DocumentOrdreMission o={o} imprimePar={utilisateur?.nomComplet ?? ''} />
          ) : (
            <DocumentEtatSommesDues o={o} imprimePar={utilisateur?.nomComplet ?? ''} />
          )}
        </div>
      </div>
    </div>
  );
}
