import { dateFr, dirhamsComptable, horodatageFr, itineraire } from '../../../format';
import type { OrdreMission } from '../../../types';
import { CadreSignature, EnTeteOfficiel, Ligne, PiedDocument, TitreDocument } from './ElementsDocument';

const cellule = 'border border-slate-400 px-2 py-1.5';

export default function DocumentEtatSommesDues({ o, imprimePar }: { o: OrdreMission; imprimePar: string }) {
  const parTaux = o.deplacements[0]?.modeCalcul === 'par_taux';
  const totalQuantite = o.deplacements.reduce((s, d) => s + (parTaux ? d.nbTaux : d.nbJours), 0);

  return (
    <article>
      <EnTeteOfficiel o={o} />
      <TitreDocument
        titre="État des sommes dues"
        sousTitre={`Indemnités de déplacement — ${o.zone === 'etranger' ? `mission à l’étranger${o.pays ? ` (${o.pays})` : ''}` : 'mission à l’intérieur du Royaume'}`}
        o={o}
      />

      <table className="mb-4 w-full">
        <tbody>
          <Ligne libelle="Bénéficiaire">{o.fonctionnaire.nom} {o.fonctionnaire.prenom}</Ligne>
          <Ligne libelle="N° PPR"><span className="font-mono">{o.fonctionnaire.ppr}</span></Ligne>
          <Ligne libelle="Grade">{o.grade.libelle}</Ligne>
          <Ligne libelle="Affectation">{o.juridiction.nom}</Ligne>
          <Ligne libelle="Ordre de mission">N° {o.numero} du {dateFr(o.dateOrdre)}</Ligne>
        </tbody>
      </table>

      <h2 className="mb-1.5 text-[11px] font-bold tracking-wide text-slate-700 uppercase">Décompte</h2>
      <table className="mb-4 w-full border-collapse text-[11.5px]">
        <thead className="bg-slate-100 text-[10.5px]">
          <tr>
            <th className={`${cellule} w-7 text-center`}>N°</th>
            <th className={`${cellule} text-left`}>Itinéraire</th>
            <th className={`${cellule} text-left`}>Départ</th>
            <th className={`${cellule} text-left`}>Retour</th>
            <th className={`${cellule} text-center`}>{parTaux ? 'Taux' : 'Jours'}</th>
            <th className={`${cellule} text-right`}>Indemnité (DH)</th>
            <th className={`${cellule} text-right`}>Frais annexes (DH)</th>
            <th className={`${cellule} text-right`}>Total (DH)</th>
          </tr>
        </thead>
        <tbody>
          {o.deplacements.map((d) => (
            <tr key={d.numeroEtape}>
              <td className={`${cellule} text-center`}>{d.numeroEtape}</td>
              <td className={cellule}>{itineraire(d)}</td>
              <td className={`${cellule} font-mono whitespace-nowrap`}>{dateFr(d.departLe)}</td>
              <td className={`${cellule} font-mono whitespace-nowrap`}>{dateFr(d.retourLe)}</td>
              <td className={`${cellule} text-center`}>{parTaux ? d.nbTaux : d.nbJours}</td>
              <td className={`${cellule} text-right font-mono`}>{dirhamsComptable(d.montantSejour)}</td>
              <td className={`${cellule} text-right font-mono`}>{dirhamsComptable(d.montantAnnexes)}</td>
              <td className={`${cellule} text-right font-mono font-semibold`}>{dirhamsComptable(Number(d.montantSejour) + Number(d.montantAnnexes))}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="bg-slate-100 font-bold">
          <tr>
            <td className={`${cellule} text-right`} colSpan={4}>Totaux</td>
            <td className={`${cellule} text-center`}>{totalQuantite}</td>
            <td className={`${cellule} text-right font-mono`}>{dirhamsComptable(o.totalSejour)}</td>
            <td className={`${cellule} text-right font-mono`}>{dirhamsComptable(o.totalAnnexes)}</td>
            <td className={`${cellule} text-right font-mono text-[13px]`}>{dirhamsComptable(o.totalNet)}</td>
          </tr>
        </tfoot>
      </table>

      {/* Mentions réglementaires de l'état des sommes dues */}
      <div className="eviter-coupure mb-5 space-y-2.5 text-[12px] leading-relaxed text-slate-800">
        <p className="rounded border border-slate-300 bg-slate-50 px-3 py-2">
          Le présent état s’élevant à la somme de : <strong>{o.totalNetEnLettres}</strong> (<strong className="font-mono">{dirhamsComptable(o.totalNet)} DH</strong>).
        </p>
        <p className="text-justify">
          Dressé par le soussigné qui atteste n’avoir pas été logé gratuitement à quelque titre que ce soit et n’avoir pas utilisé
          un matériel de campement fourni par l’administration. Il atteste en outre n’avoir bénéficié au cours de son transport
          d’aucune réduction de tarif à titre personnel.
        </p>
        <p className="text-justify">
          Le soussigné certifie que les déplacements mentionnés au présent état ont eu lieu pour les besoins du service.
        </p>
        <p>
          Arrêté par nous, ordonnateur, à la somme de : <strong>{o.totalNetEnLettres}</strong> (<strong className="font-mono">{dirhamsComptable(o.totalNet)} DH</strong>).
        </p>
        <p>
          Régie de dépenses : {o.historique.regleLe
            ? <strong className="font-mono">{dateFr(o.historique.regleLe.slice(0, 10))}</strong>
            : <span className="inline-block w-40 border-b border-dotted border-slate-500 align-bottom">&nbsp;</span>}
        </p>
      </div>

      <div className="mb-4 grid grid-cols-4 gap-3">
        {/* « Pour acquit » : signé par celui qui reçoit la somme, donc le bénéficiaire */}
        <CadreSignature mention="Pour acquit" titre="Le bénéficiaire" />
        <CadreSignature titre="Certifié service fait" sousTitre="Signature et cachet" />
        <CadreSignature titre="L’Ordonnateur" sousTitre="Signature et cachet" />
        <CadreSignature titre="Le Régisseur" sousTitre="Signature et cachet" />
      </div>

      {(o.historique.viseLe || o.historique.regleLe) && (
        <p className="text-[10.5px] text-slate-600">
          {o.historique.viseLe && <>Visé le {horodatageFr(o.historique.viseLe)} par {o.historique.visePar}. </>}
          {o.historique.regleLe && <>Réglé le {horodatageFr(o.historique.regleLe)} par {o.historique.reglePar}.</>}
        </p>
      )}

      <PiedDocument o={o} imprimePar={imprimePar} />
    </article>
  );
}
