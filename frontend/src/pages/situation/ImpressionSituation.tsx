import type { EtatTri } from '../../composants/EnTeteTri';
import { dirhamsComptable } from '../../format';
import { nomMois } from './GraphiqueMensuel';
import type { Cumul, Onglet, Situation } from './PageSituation';
import { cellulesTotal, classeAlignement, COLONNES, trierCumuls, type CleColonne, type CleTriCumul } from './tableaux';

/**
 * Mise en page imprimée de la situation (PDF et Ctrl+P) : A4 paysage, en-tête officiel,
 * synthèse sur une ligne, tableau compact avec les colonnes choisies, dans l'ordre de tri de l'écran.
 * N'apparaît qu'à l'impression ; l'écran garde sa propre présentation.
 */

const cellule = 'border border-slate-300 px-1.5 py-1 align-top';
const enTete = `${cellule} bg-slate-100 text-left font-semibold text-slate-700`;
const montant = `${cellule} text-right font-mono whitespace-nowrap`;

const TITRES: Record<Onglet, string> = {
  registre: 'Registre détaillé des ordres de mission',
  agents: 'Cumul par bénéficiaire',
  juridictions: 'Cumul par juridiction',
  mois: 'Cumul par mois',
};

export default function ImpressionSituation({
  s,
  onglet,
  colonnes,
  triCumul,
  filtres,
  auteur,
}: {
  s: Situation;
  onglet: Onglet;
  colonnes: CleColonne[];
  triCumul: EtatTri<CleTriCumul>;
  filtres: string[];
  auteur: string;
}) {
  const r = s.resume;
  const lignes = s.registre.elements;
  const incomplet = onglet === 'registre' && s.registre.total > lignes.length;
  const affichees = COLONNES.filter((c) => colonnes.includes(c.cle));
  const { etiquette, suite } = cellulesTotal(affichees);

  return (
    <div className="hidden text-[8.5pt] leading-snug text-slate-900 print:block">
      {/* Page A4 en paysage pour ce document uniquement */}
      <style>{'@page { size: A4 landscape; margin: 10mm 10mm 14mm; }'}</style>

      {/* En-tête officiel */}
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
        <h1 className="text-[14pt] font-bold tracking-wide text-cdc-900 uppercase">Situation des indemnités de déplacement</h1>
        <p className="mt-0.5 text-[9pt] font-semibold">{TITRES[onglet]}</p>
        <p className="mt-0.5 text-[8pt] text-slate-600">
          {filtres.join(' • ')} — édité le {new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })} par {auteur}
        </p>
      </div>

      {/* Synthèse sur une ligne */}
      <table className="mb-3 w-full border-collapse text-center">
        <thead>
          <tr>
            {['Missions', 'Bénéficiaires', 'Jours', 'Indemnités de séjour', 'Frais annexes', 'Total général net', 'Réglé', 'En cours (enregistré / visé)'].map((t) => (
              <th key={t} className={`${cellule} bg-slate-100 text-[7.5pt] font-semibold text-slate-600`}>{t}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="font-mono text-[9.5pt] font-bold">
            <td className={cellule}>{r.nbMissions}</td>
            <td className={cellule}>{r.nbAgents}</td>
            <td className={cellule}>{r.nbJours}</td>
            <td className={cellule}>{dirhamsComptable(r.totalSejour)} DH</td>
            <td className={cellule}>{dirhamsComptable(r.totalAnnexes)} DH</td>
            <td className={`${cellule} bg-cdc-50`}>{dirhamsComptable(r.totalNet)} DH</td>
            <td className={cellule}>{dirhamsComptable(r.montantRegle)} DH</td>
            <td className={cellule}>{dirhamsComptable(r.montantEnCours)} DH</td>
          </tr>
        </tbody>
      </table>

      {onglet === 'registre' ? (
        <table className="w-full border-collapse">
          <thead>
            <tr>
              {affichees.map((c) => <th key={c.cle} className={`${enTete} ${classeAlignement(c)}`}>{c.libelle}</th>)}
            </tr>
          </thead>
          <tbody>
            {lignes.map((l) => (
              <tr key={l.uid} className="break-inside-avoid">
                {affichees.map((c) => (
                  <td key={c.cle} className={`${cellule} ${classeAlignement(c)} ${c.classeImprime ?? ''}`}>{c.imprime(l)}</td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 font-bold">
              {etiquette > 0 && (
                <td className={cellule} colSpan={etiquette}>Total ({lignes.length} ordre{lignes.length > 1 ? 's' : ''})</td>
              )}
              {suite.map((c) => (
                <td key={c.cle} className={`${cellule} ${classeAlignement(c)} font-mono whitespace-nowrap`}>{c.total?.(lignes).imprime}</td>
              ))}
            </tr>
          </tfoot>
        </table>
      ) : (
        <TableauCumulsImprime
          tri={triCumul}
          premiereColonne={onglet === 'agents' ? 'Bénéficiaire' : onglet === 'juridictions' ? 'Juridiction' : 'Mois'}
          lignes={
            onglet === 'agents'
              ? s.parAgent.map((a) => ({ cle: a.ppr, texteTri: a.agent, libelle: `${a.agent} (PPR ${a.ppr}) — ${a.juridiction}`, c: a }))
              : onglet === 'juridictions'
                ? s.parJuridiction.map((j) => ({ cle: j.juridiction, texteTri: j.juridiction, libelle: `${j.juridiction} — ${j.nbAgents} bénéficiaire(s)`, c: j }))
                : s.parMois.map((m) => ({ cle: m.mois, texteTri: m.mois, libelle: nomMois(m.mois), c: m }))
          }
        />
      )}

      {incomplet && (
        <p className="mt-2 text-[7.5pt] text-slate-600">
          Seuls les {lignes.length} premiers ordres sur {s.registre.total} figurent ci-dessus ; les totaux de la synthèse portent sur l’ensemble.
        </p>
      )}
    </div>
  );
}

/** Somme de montants en texte, calculée en centimes (pas d'erreur d'arrondi) */
function somme(montants: string[]) {
  return montants.reduce((t, m) => t + Math.round(Number(m) * 100), 0) / 100;
}

function TableauCumulsImprime({ premiereColonne, lignes: lignesRecues, tri }: {
  premiereColonne: string;
  lignes: { cle: string; texteTri: string; libelle: string; c: Cumul }[];
  tri: EtatTri<CleTriCumul>;
}) {
  const lignes = trierCumuls(lignesRecues, tri);
  return (
    <table className="w-full border-collapse">
      <thead>
        <tr>
          <th className={enTete}>{premiereColonne}</th>
          <th className={`${enTete} text-center`}>Missions</th>
          <th className={`${enTete} text-center`}>Jours</th>
          <th className={`${enTete} text-right`}>Total net (DH)</th>
          <th className={`${enTete} text-right`}>Réglé (DH)</th>
          <th className={`${enTete} text-right`}>En cours (DH)</th>
        </tr>
      </thead>
      <tbody>
        {lignes.map((l) => (
          <tr key={l.cle} className="break-inside-avoid">
            <td className={cellule}>{l.libelle}</td>
            <td className={`${cellule} text-center font-mono`}>{l.c.nbMissions}</td>
            <td className={`${cellule} text-center font-mono`}>{l.c.nbJours}</td>
            <td className={`${montant} font-bold`}>{dirhamsComptable(l.c.totalNet)}</td>
            <td className={montant}>{dirhamsComptable(l.c.montantRegle)}</td>
            <td className={montant}>{dirhamsComptable(l.c.montantEnCours)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="bg-slate-100 font-bold">
          <td className={cellule}>Total</td>
          <td className={`${cellule} text-center font-mono`}>{lignes.reduce((t, l) => t + l.c.nbMissions, 0)}</td>
          <td className={`${cellule} text-center font-mono`}>{lignes.reduce((t, l) => t + l.c.nbJours, 0)}</td>
          <td className={montant}>{dirhamsComptable(somme(lignes.map((l) => l.c.totalNet)))}</td>
          <td className={montant}>{dirhamsComptable(somme(lignes.map((l) => l.c.montantRegle)))}</td>
          <td className={montant}>{dirhamsComptable(somme(lignes.map((l) => l.c.montantEnCours)))}</td>
        </tr>
      </tfoot>
    </table>
  );
}
