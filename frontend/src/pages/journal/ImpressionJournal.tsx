import { horodatageFr } from '../../format';
import { CATEGORIES, CHAMPS, ENTITES, ROLES, type Categorie, type Resultat } from './PageJournal';

/**
 * Mise en page imprimée du journal d'audit (PDF et Ctrl+P) : A4 paysage, en-tête officiel,
 * compteurs sur une ligne, tableau compact où chaque événement tient en entier (détails complets).
 * N'apparaît qu'à l'impression ; l'écran garde sa propre présentation.
 */

const cellule = 'border border-slate-300 px-1.5 py-1 align-top';
const enTete = `${cellule} bg-slate-100 text-left font-semibold text-slate-700`;

/** Pagination de l'écran au moment de l'action : sans intérêt dans un registre imprimé */
const CLES_TECHNIQUES = new Set(['page', 'taille']);

/** Valeur lisible d'un détail : texte tel quel, objets résumés en « clé : valeur » */
function valeurLisible(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v !== 'object') return String(v);
  if (Array.isArray(v)) return v.map(valeurLisible).join(', ');
  return Object.entries(v as Record<string, unknown>)
    .filter(([k]) => !CLES_TECHNIQUES.has(k))
    .map(([k, x]) => `${CHAMPS[k] ?? k} : ${typeof x === 'object' && x !== null ? JSON.stringify(x) : valeurLisible(x)}`)
    .join(' ; ');
}

export default function ImpressionJournal({ data, filtres, auteur }: { data: Resultat; filtres: string[]; auteur: string }) {
  const incomplet = data.total > data.elements.length;

  return (
    <div className="hidden text-[8pt] leading-snug text-slate-900 print:block">
      {/* Page A4 en paysage pour ce document uniquement */}
      <style>{'@page { size: A4 landscape; margin: 10mm 10mm 14mm; }'}</style>

      <header className="mb-3 grid grid-cols-[1fr_auto_1fr] items-center gap-4 border-b-2 border-cdc-800 pb-2">
        <div className="text-[8pt] leading-tight font-semibold uppercase">
          <p>Royaume du Maroc</p>
          <p>Cour des comptes</p>
        </div>
        <img src="/sceau-cdc.png" alt="" className="h-14 w-14" />
        <div className="text-right text-[10pt] leading-snug font-semibold" dir="rtl" lang="ar">
          <p>المملكة المغربية</p>
          <p>المجلس الأعلى للحسابات</p>
        </div>
      </header>

      <div className="mb-3 text-center">
        <h1 className="text-[14pt] font-bold tracking-wide text-cdc-900 uppercase">Journal d’audit & registre des activités</h1>
        <p className="mt-0.5 text-[8pt] text-slate-600">
          {filtres.join(' • ')} — édité le {new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })} par {auteur}
        </p>
        <p className="mt-0.5 text-[7.5pt] text-slate-500">Journal en ajout seul : aucune entrée ne peut être modifiée ni supprimée depuis l’application.</p>
      </div>

      {/* Compteurs sur une ligne */}
      <table className="mb-3 w-full border-collapse text-center">
        <thead>
          <tr>
            <th className={`${cellule} bg-slate-100 text-[7.5pt] font-semibold text-slate-600`}>Total événements</th>
            {(Object.keys(CATEGORIES) as Categorie[]).map((c) => (
              <th key={c} className={`${cellule} bg-slate-100 text-[7.5pt] font-semibold text-slate-600`}>
                {CATEGORIES[c].libelle} <span className="font-normal">({CATEGORIES[c].detail})</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="font-mono text-[9.5pt] font-bold">
            <td className={`${cellule} bg-cdc-50`}>{data.compteurs.tous}</td>
            {(Object.keys(CATEGORIES) as Categorie[]).map((c) => <td key={c} className={cellule}>{data.compteurs[c]}</td>)}
          </tr>
        </tbody>
      </table>

      {data.elements.length === 0 ? (
        <p className="py-6 text-center text-slate-500">Aucun événement pour ces filtres.</p>
      ) : (
        <table className="w-full table-fixed border-collapse">
          <colgroup>
            <col className="w-[5%]" />
            <col className="w-[10%]" />
            <col className="w-[14%]" />
            <col className="w-[8%]" />
            <col className="w-[15%]" />
            <col className="w-[11%]" />
            <col />
            <col className="w-[8%]" />
          </colgroup>
          <thead>
            <tr>
              <th className={enTete}>N°</th>
              <th className={enTete}>Date et heure</th>
              <th className={enTete}>Utilisateur</th>
              <th className={enTete}>Nature</th>
              <th className={enTete}>Action</th>
              <th className={enTete}>Entité</th>
              <th className={enTete}>Détails</th>
              <th className={enTete}>Adresse IP</th>
            </tr>
          </thead>
          <tbody>
            {data.elements.map((e) => {
              const alerte = e.categorie === 'securite' && /echec|bloquee/.test(e.action);
              const details = Object.entries(e.details ?? {});
              return (
                <tr key={e.id} className={`break-inside-avoid ${alerte ? 'bg-red-50' : ''}`}>
                  <td className={`${cellule} font-mono text-slate-500`}>{e.id}</td>
                  <td className={`${cellule} font-mono`}>{horodatageFr(e.horodatage)}</td>
                  <td className={`${cellule} break-words`}>
                    {e.utilisateur ? (
                      <>
                        <span className="font-semibold">{e.utilisateur.nomComplet}</span>
                        <span className="block text-[7pt] text-slate-500">@{e.utilisateur.identifiant} • {ROLES[e.utilisateur.role]}</span>
                      </>
                    ) : (
                      <span className="text-slate-500 italic">Sans compte</span>
                    )}
                  </td>
                  <td className={cellule}>{CATEGORIES[e.categorie].libelle}</td>
                  <td className={`${cellule} font-semibold`}>{e.libelle}</td>
                  <td className={`${cellule} break-words`}>
                    {e.entite ? `${ENTITES[e.entite] ?? e.entite}${e.entiteId ? ` n° ${e.entiteId}` : ''}` : '—'}
                  </td>
                  <td className={`${cellule} break-words`}>
                    {details.length === 0
                      ? '—'
                      : details.map(([k, v]) => (
                          <span key={k} className="block">
                            <span className="text-slate-500">{CHAMPS[k] ?? k} :</span> {valeurLisible(v)}
                          </span>
                        ))}
                  </td>
                  <td className={`${cellule} font-mono break-all`}>{e.ip ?? '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {incomplet && (
        <p className="mt-2 text-[7.5pt] text-slate-600">
          Seuls les {data.elements.length} premiers événements sur {data.total} figurent ci-dessus (selon l’ordre choisi) ; les compteurs portent sur l’ensemble.
        </p>
      )}
    </div>
  );
}
