import { dateFr, dirhams, dirhamsComptable, formaterRib, horodatageFr } from '../../../format';
import { LIBELLE_REGLEMENT, type OrdreMission } from '../../../types';
import { CadreSignature, EnTeteOfficiel, Ligne, PiedDocument, TitreDocument } from './ElementsDocument';

const cellule = 'border border-slate-400 px-2 py-1.5';

export default function DocumentEtatSommesDues({ o, imprimePar }: { o: OrdreMission; imprimePar: string }) {
  const parTaux = o.deplacements[0]?.modeCalcul === 'par_taux';
  const unitaire = o.deplacements[0]?.montantUnitaire ?? '0';
  const totalQuantite = o.deplacements.reduce((s, d) => s + (parTaux ? d.nbTaux : d.nbJours), 0);

  return (
    <article>
      <EnTeteOfficiel o={o} />
      <TitreDocument
        titre="État des sommes dues"
        sousTitre={`Indemnités de déplacement — ${o.zone === 'etranger' ? `mission à l’étranger${o.pays ? ` (${o.pays.nom})` : ''}` : 'mission à l’intérieur du Royaume'}`}
        o={o}
      />

      <table className="mb-4 w-full">
        <tbody>
          <Ligne libelle="Bénéficiaire">{o.fonctionnaire.nom} {o.fonctionnaire.prenom}</Ligne>
          <Ligne libelle="N° PPR"><span className="font-mono">{o.fonctionnaire.ppr}</span></Ligne>
          <Ligne libelle="Grade">{o.grade.libelle}</Ligne>
          <Ligne libelle="Affectation">{o.juridiction.nom}</Ligne>
          <Ligne libelle="Ordre de mission">N° {o.numero} du {dateFr(o.dateOrdre)}</Ligne>
          <Ligne libelle="Mode de règlement">{LIBELLE_REGLEMENT[o.modeReglement]}</Ligne>
          <Ligne libelle="RIB"><span className="font-mono">{formaterRib(o.fonctionnaire.rib)}</span></Ligne>
          <Ligne libelle="Barème appliqué">
            {dirhams(unitaire)} DH par {parTaux ? 'taux (3 taux maximum par jour)' : 'jour'}
          </Ligne>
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
              <td className={cellule}>{d.lieuDepart} → {d.destination}</td>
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

      <p className="eviter-coupure mb-6 rounded border border-slate-300 bg-slate-50 px-3 py-2.5 text-[12.5px] text-slate-800">
        Arrêté le présent état à la somme de : <strong>{o.totalNetEnLettres}</strong> (<strong className="font-mono">{dirhamsComptable(o.totalNet)} DH</strong>).
      </p>

      <div className="mb-4 grid grid-cols-3 gap-5">
        <CadreSignature mention="Certifié exact" titre="Le bénéficiaire" />
        <CadreSignature titre="L’Ordonnateur" sousTitre="Signature et cachet" />
        <CadreSignature mention="Pour acquit" titre="Le Régisseur" />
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
