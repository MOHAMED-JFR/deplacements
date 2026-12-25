import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, FileText, LoaderCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '../../api';
import { useAuth } from '../../auth';
import { useSignalPdf } from '../../hooks';
import { CATEGORIES, CHAMPS, detailsOrdonnes, ENTITES, ROLES, valeurSimple, type Entree } from './PageJournal';

/** Adresse du PDF d'un événement (ouvert dans le lecteur PDF du navigateur) */
export const urlPdfEvenement = (id: number) => `/api/pdf/journal/${id}`;

function Ligne({ libelle, children }: { libelle: string; children: ReactNode }) {
  return (
    <tr className="align-top">
      <th className="w-44 py-1 pr-3 text-left text-[11px] font-medium text-slate-500">{libelle}</th>
      <td className="py-1 text-[13px] font-semibold break-words text-slate-900">{children}</td>
    </tr>
  );
}

const cellule = 'border border-slate-300 px-2 py-1.5 text-left align-top';

/** Détails en toutes lettres : un objet (« Avant », « Après », filtres…) devient un tableau dans le tableau */
function Valeur({ cle, v }: { cle: string; v: unknown }) {
  if (Array.isArray(v)) {
    if (v.length === 0) return <>—</>;
    if (v.every((x) => typeof x !== 'object' || x === null)) return <>{v.map((x) => valeurSimple(cle, x)).join(', ')}</>;
    return <div className="space-y-2">{v.map((x, i) => <Valeur key={i} cle={cle} v={x} />)}</div>;
  }
  if (v !== null && typeof v === 'object') return <TableauDetails details={v as Record<string, unknown>} />;
  return <>{valeurSimple(cle, v)}</>;
}

function TableauDetails({ details }: { details: Record<string, unknown> }) {
  return (
    <table className="w-full border-collapse text-[12px]">
      <tbody>
        {detailsOrdonnes(details).map(([k, v]) => (
          <tr key={k}>
            <th className={`${cellule} w-40 bg-slate-50 font-medium text-slate-600`}>{CHAMPS[k] ?? k}</th>
            <td className={`${cellule} break-words whitespace-pre-wrap text-slate-900`}><Valeur cle={k} v={v} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * Fiche A4 d'un événement du journal d'audit, avec tous ses détails.
 * Le serveur la transforme en PDF (?pdf=1) ; ouverte directement, son bouton ouvre ce PDF.
 */
export default function ImpressionEvenement() {
  const { id = '' } = useParams();
  const { utilisateur } = useAuth();
  const { data: e, isPending, isError, error } = useQuery({
    queryKey: ['journal', 'evenement', id],
    queryFn: () => api.get<Entree>(`/journal/${encodeURIComponent(id)}`),
    retry: false,
  });
  useSignalPdf(Boolean(e), isError ? error.message : null);

  const retour = <Link to="/journal" className="flex items-center gap-1 text-sm text-slate-600 hover:text-cdc-700"><ArrowLeft className="h-4 w-4" /> Retour au journal</Link>;
  if (isPending) return <div className="flex justify-center py-20 text-cdc-700"><LoaderCircle className="h-8 w-8 animate-spin" /></div>;
  if (isError) return <div className="space-y-4 p-10 text-center"><p>{error.message}</p>{retour}</div>;

  const complet = (d: Date) => d.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'medium' });
  const auteur = e.utilisateur;

  return (
    <div className="min-h-screen bg-slate-200 pb-10 print:bg-white print:pb-0">
      <div className="no-print sticky top-0 z-10 border-b border-slate-300 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[210mm] items-center justify-between gap-3 px-4 py-3">
          {retour}
          <a href={urlPdfEvenement(e.id)} target="_blank" rel="noopener" className="flex items-center gap-2 rounded-lg bg-cdc-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cdc-800"><FileText className="h-4 w-4" /> Ouvrir le PDF</a>
        </div>
      </div>
      <div className="overflow-x-auto px-2 sm:px-4 print:p-0">
        <article className="feuille-a4 mx-auto mt-6 min-h-[297mm] w-[210mm] bg-white p-[14mm] text-slate-900 shadow-lg">
          <header className="grid grid-cols-[1fr_auto_1fr] items-start gap-4 border-b-2 border-cdc-800 pb-3">
            <div className="text-[11px] leading-tight font-semibold tracking-wide uppercase"><p>Royaume du Maroc</p><p className="mt-0.5">Cour des comptes</p></div>
            <img src="/sceau-cdc.png" alt="Sceau de la Cour des comptes" className="h-20 w-20" />
            <div className="text-right text-[13px] leading-snug font-semibold" dir="rtl" lang="ar"><p>المملكة المغربية</p><p>المجلس الأعلى للحسابات</p></div>
          </header>

          <div className="my-5 text-center">
            <h1 className="inline-block border-y-2 border-or-500 px-6 py-1.5 text-xl font-bold tracking-[0.12em] text-cdc-900 uppercase">Journal d’audit</h1>
            <p className="mt-2 font-mono text-sm font-bold">Événement n° {e.id}</p>
          </div>

          <table className="mb-6 w-full border-collapse">
            <tbody>
              <Ligne libelle="Date et heure">{complet(new Date(e.horodatage))}</Ligne>
              <Ligne libelle="Action">{e.libelle} <span className="font-mono text-[11px] font-normal text-slate-500">({e.action})</span></Ligne>
              <Ligne libelle="Nature">{CATEGORIES[e.categorie].libelle}</Ligne>
              <Ligne libelle="Utilisateur">{auteur ? `${auteur.nomComplet} (${auteur.identifiant})` : 'Sans compte'}</Ligne>
              {auteur && <Ligne libelle="Rôle">{ROLES[auteur.role]}</Ligne>}
              <Ligne libelle="Entité concernée">{e.entite ? `${ENTITES[e.entite] ?? e.entite}${e.entiteId ? ` n° ${e.entiteId}` : ''}` : '—'}</Ligne>
              <Ligne libelle="Adresse IP"><span className="font-mono">{e.ip ?? '—'}</span></Ligne>
              <Ligne libelle="Navigateur"><span className="text-[11px] font-normal">{e.userAgent ?? '—'}</span></Ligne>
            </tbody>
          </table>

          <h2 className="mb-1.5 text-[11px] font-bold tracking-wide text-slate-700 uppercase">Détails enregistrés</h2>
          {e.details && Object.keys(e.details).length > 0
            ? <TableauDetails details={e.details} />
            : <p className="text-[12px] text-slate-600">Aucun détail pour cet événement.</p>}

          <footer className="mt-8 flex justify-between gap-6 border-t border-slate-300 pt-2 text-[9px] text-slate-500">
            <span>Extrait du journal d’audit, en ajout seul : aucune entrée ne peut être modifiée ni supprimée depuis l’application.</span>
            <span className="shrink-0">Édité le {complet(new Date())} par {utilisateur?.nomComplet}</span>
          </footer>
        </article>
      </div>
    </div>
  );
}
