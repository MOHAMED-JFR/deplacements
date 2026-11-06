import type { ReactNode } from 'react';
import type { OrdreMission } from '../../../types';

/**
 * Éléments communs aux documents officiels imprimés.
 * Les intitulés exacts (signataires, mentions légales) seront ajustés sur les modèles officiels de la Cour.
 */

export function EnTeteOfficiel({ o }: { o: OrdreMission }) {
  return (
    <header className="grid grid-cols-[1fr_auto_1fr] items-start gap-4 border-b-2 border-cdc-800 pb-3">
      <div className="text-[11px] leading-tight font-semibold tracking-wide text-slate-800 uppercase">
        <p>Royaume du Maroc</p>
        <p className="mt-0.5">Cour des comptes</p>
        <p className="mt-1 text-[10px] font-medium normal-case">{o.juridiction.nom}</p>
      </div>
      <img src="/sceau-cdc.png" alt="Sceau de la Cour des comptes" className="h-20 w-20" />
      <div className="text-right text-[13px] leading-snug font-semibold text-slate-800" dir="rtl" lang="ar">
        <p>المملكة المغربية</p>
        <p>المجلس الأعلى للحسابات</p>
      </div>
    </header>
  );
}

export function TitreDocument({ titre, sousTitre, o }: { titre: string; sousTitre?: string; o: OrdreMission }) {
  return (
    <div className="my-5 text-center">
      <h1 className="inline-block border-y-2 border-or-500 px-6 py-1.5 text-xl font-bold tracking-[0.15em] text-cdc-900 uppercase">
        {titre}
      </h1>
      {sousTitre && <p className="mt-1.5 text-xs text-slate-600">{sousTitre}</p>}
      <p className="mt-2 font-mono text-sm font-bold text-slate-900">N° {o.numero}</p>
    </div>
  );
}

/** Ligne "libellé : valeur" des blocs d'identification */
export function Ligne({ libelle, children }: { libelle: string; children: ReactNode }) {
  return (
    <tr>
      <th className="w-48 py-1 pr-3 text-left align-top text-[11px] font-medium text-slate-500">{libelle}</th>
      <td className="py-1 text-[13px] font-semibold text-slate-900">{children}</td>
    </tr>
  );
}

export function CadreSignature({ titre, sousTitre, mention }: { titre: string; sousTitre?: string; mention?: string }) {
  return (
    <div className="eviter-coupure flex flex-col text-center">
      {mention && <p className="text-[11px] text-slate-600 italic">{mention}</p>}
      <p className="text-[12px] font-bold text-slate-900">{titre}</p>
      {sousTitre && <p className="text-[10px] text-slate-500">{sousTitre}</p>}
      <div className="mt-2 h-24 rounded border border-dashed border-slate-300" />
    </div>
  );
}

export function PiedDocument({ o, imprimePar }: { o: OrdreMission; imprimePar: string }) {
  const maintenant = new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
  return (
    <footer className="mt-8 flex justify-between border-t border-slate-300 pt-2 text-[9px] text-slate-500">
      <span>Traçabilité : <span className="font-mono">{o.numeroTracabilite}</span></span>
      <span>Édité le {maintenant} par {imprimePar}</span>
    </footer>
  );
}
