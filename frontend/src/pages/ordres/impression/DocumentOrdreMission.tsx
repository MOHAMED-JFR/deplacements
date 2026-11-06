import { dateFr } from '../../../format';
import { LIBELLE_TRANSPORT, type OrdreMission } from '../../../types';
import { CadreSignature, EnTeteOfficiel, Ligne, PiedDocument, TitreDocument } from './ElementsDocument';

const cellule = 'border border-slate-400 px-2 py-1.5 text-left';

export default function DocumentOrdreMission({ o, imprimePar }: { o: OrdreMission; imprimePar: string }) {
  const destinations = [...new Set(o.deplacements.map((d) => d.destination))].join(', ');
  const premier = o.deplacements[0];
  const dernier = o.deplacements[o.deplacements.length - 1];

  return (
    <article>
      <EnTeteOfficiel o={o} />
      <TitreDocument
        titre="Ordre de mission"
        sousTitre={o.zone === 'etranger' ? `Mission à l’étranger${o.pays ? ` — ${o.pays.nom}` : ''}` : 'Mission à l’intérieur du Royaume'}
        o={o}
      />

      <p className="mb-2 text-[13px] text-slate-800">Il est ordonné à :</p>
      <table className="mb-4 w-full">
        <tbody>
          <Ligne libelle="Nom et prénom">{o.fonctionnaire.nom} {o.fonctionnaire.prenom}</Ligne>
          <Ligne libelle="N° PPR"><span className="font-mono">{o.fonctionnaire.ppr}</span></Ligne>
          <Ligne libelle="Grade">{o.grade.libelle}</Ligne>
          <Ligne libelle="Affectation">
            {o.juridiction.nom}
            {o.fonctionnaire.service && <span className="font-normal"> — {o.fonctionnaire.service}</span>}
          </Ligne>
          <Ligne libelle="Résidence administrative">{o.fonctionnaire.residence ?? '—'}</Ligne>
        </tbody>
      </table>

      <table className="mb-4 w-full">
        <tbody>
          <Ligne libelle="De se rendre à">{destinations}{o.pays && ` (${o.pays.nom})`}</Ligne>
          <Ligne libelle="Objet de la mission"><span className="font-normal">{o.objet}</span></Ligne>
          {premier && (
            <Ligne libelle="Période">
              du <span className="font-mono">{dateFr(premier.departLe)}</span> au <span className="font-mono">{dateFr(dernier.retourLe)}</span>
            </Ligne>
          )}
        </tbody>
      </table>

      <h2 className="mb-1.5 text-[11px] font-bold tracking-wide text-slate-700 uppercase">Itinéraire</h2>
      <table className="mb-5 w-full border-collapse text-[12px]">
        <thead className="bg-slate-100">
          <tr>
            <th className={`${cellule} w-8 text-center`}>N°</th>
            <th className={cellule}>Départ → Destination</th>
            <th className={cellule}>Date et heure de départ</th>
            <th className={cellule}>Date et heure de retour</th>
            <th className={cellule}>Moyen de transport</th>
          </tr>
        </thead>
        <tbody>
          {o.deplacements.map((d) => (
            <tr key={d.numeroEtape}>
              <td className={`${cellule} text-center`}>{d.numeroEtape}</td>
              <td className={cellule}>{d.lieuDepart} → {d.destination}{d.objet && <span className="block text-[10px] text-slate-500">{d.objet}</span>}</td>
              <td className={`${cellule} font-mono`}>{dateFr(d.departLe)}</td>
              <td className={`${cellule} font-mono`}>{dateFr(d.retourLe)}</td>
              <td className={cellule}>{LIBELLE_TRANSPORT[d.moyenTransport]}{d.immatriculation && <span className="block font-mono text-[10px]">{d.immatriculation}</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mb-6 grid grid-cols-2 gap-8">
        <div className="text-[12px] text-slate-700">
          <p>Fait à <strong>{o.juridiction.ville}</strong>, le <strong>{dateFr(o.dateOrdre)}</strong></p>
        </div>
        <CadreSignature titre="L’Ordonnateur" sousTitre="Signature et cachet" />
      </div>

      <section className="eviter-coupure">
        <h2 className="mb-1.5 text-[11px] font-bold tracking-wide text-slate-700 uppercase">Visas des autorités des lieux de mission</h2>
        <table className="w-full border-collapse text-[11px]">
          <thead className="bg-slate-100">
            <tr>
              <th className={cellule}>Lieu</th>
              <th className={cellule}>Arrivée le (date, heure, cachet)</th>
              <th className={cellule}>Départ le (date, heure, cachet)</th>
            </tr>
          </thead>
          <tbody>
            {o.deplacements.map((d) => (
              <tr key={d.numeroEtape}>
                <td className={`${cellule} w-40 font-semibold`}>{d.destination}</td>
                <td className={`${cellule} h-16`} />
                <td className={`${cellule} h-16`} />
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <PiedDocument o={o} imprimePar={imprimePar} />
    </article>
  );
}
