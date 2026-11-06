import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { History, LoaderCircle, RotateCcw, Save } from 'lucide-react';
import { Fragment, useState } from 'react';
import { api } from '../../api';
import BoiteConfirmation from '../../composants/BoiteConfirmation';
import { useNotifier } from '../../composants/Notifications';
import { aujourdhui, dateFr, dirhams } from '../../format';

interface LigneBareme {
  zone: 'interieur' | 'etranger';
  mode: 'par_taux' | 'par_jour';
  montant: string;
  dateDebut: string;
  dateFin: string | null;
  referenceTexte: string | null;
}

interface GradeBareme {
  id: number;
  code: string;
  libelle: string;
  corps: 'fonctionnaire' | 'magistrat';
  interieur: LigneBareme | null;
  etranger: LigneBareme | null;
  historique: LigneBareme[];
}

type Cle = `${number}-${'interieur' | 'etranger'}`;

const MONTANT = /^\d{1,6}([.,]\d{1,2})?$/;

export default function SectionBareme() {
  const client = useQueryClient();
  const notifier = useNotifier();
  const [saisies, setSaisies] = useState<Record<Cle, string>>({});
  const [dateEffet, setDateEffet] = useState(aujourdhui());
  const [reference, setReference] = useState('');
  const [confirmer, setConfirmer] = useState(false);
  const [historique, setHistorique] = useState<number | null>(null);

  const { data: grades, isPending, isError, error } = useQuery({
    queryKey: ['parametres', 'baremes'],
    queryFn: () => api.get<GradeBareme[]>('/parametres/baremes'),
  });

  const valeur = (g: GradeBareme, zone: 'interieur' | 'etranger') => {
    const cle: Cle = `${g.id}-${zone}`;
    return saisies[cle] ?? (g[zone] ? String(Number(g[zone]!.montant)) : '');
  };
  const modifie = (g: GradeBareme, zone: 'interieur' | 'etranger') => {
    const s = saisies[`${g.id}-${zone}`];
    return s !== undefined && g[zone] !== null && Number(s.replace(',', '.')) !== Number(g[zone]!.montant);
  };

  const modifications = (grades ?? []).flatMap((g) =>
    (['interieur', 'etranger'] as const)
      .filter((z) => modifie(g, z))
      .map((z) => ({ g, zone: z, ancien: g[z]!.montant, nouveau: saisies[`${g.id}-${z}`].replace(',', '.') })),
  );
  const invalides = Object.values(saisies).some((v) => !MONTANT.test(v.trim()));

  const enregistrement = useMutation({
    mutationFn: () =>
      api.post<{ changements: number }>('/parametres/baremes', {
        dateEffet,
        referenceTexte: reference || null,
        modifications: modifications.map((m) => ({ gradeId: m.g.id, zone: m.zone, montant: m.nouveau })),
      }),
    onSuccess: (r) => {
      setSaisies({});
      setReference('');
      setConfirmer(false);
      client.invalidateQueries({ queryKey: ['parametres', 'baremes'] });
      client.invalidateQueries({ queryKey: ['referentiels'] });
      notifier('succes', `${r.changements} montant(s) enregistré(s), applicables à partir du ${dateFr(dateEffet)}.`);
    },
    onError: (e: Error) => {
      setConfirmer(false);
      notifier('erreur', e.message);
    },
  });

  if (isPending) return <div className="flex justify-center py-10 text-cdc-700"><LoaderCircle className="h-6 w-6 animate-spin" /></div>;
  if (isError) return <p className="p-6 text-sm text-red-700">{error.message}</p>;

  const champ = (g: GradeBareme, zone: 'interieur' | 'etranger') => {
    const b = g[zone];
    if (!b) return <span className="text-xs text-slate-400">—</span>;
    const v = valeur(g, zone);
    const erreur = !MONTANT.test(v.trim());
    return (
      <label className="flex items-center gap-1.5">
        <input
          inputMode="decimal"
          value={v}
          onChange={(e) => setSaisies((s) => ({ ...s, [`${g.id}-${zone}`]: e.target.value }))}
          aria-label={`${g.libelle} — ${zone === 'interieur' ? 'intérieur' : 'étranger'}`}
          aria-invalid={erreur}
          className={`w-24 rounded-lg border px-2 py-1.5 text-right font-mono text-sm outline-none focus:ring-2 focus:ring-cdc-100 ${
            erreur ? 'border-red-400 bg-red-50' : modifie(g, zone) ? 'border-or-500 bg-amber-50 font-semibold' : 'border-slate-300'
          }`}
        />
        <span className="text-xs whitespace-nowrap text-slate-500">DH / {b.mode === 'par_taux' ? 'taux' : 'jour'}</span>
      </label>
    );
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-col gap-2 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-bold text-slate-900">Barème officiel des indemnités de déplacement</h2>
            <span className="rounded-md border border-cdc-100 bg-cdc-50 px-2 py-0.5 text-[11px] font-bold text-cdc-700">ADMINISTRATEUR</span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Un changement s’applique aux missions qui commencent à partir de la date d’effet. Les ordres déjà enregistrés gardent leurs montants.
          </p>
        </div>
      </header>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
            <tr>
              <th className="px-5 py-2.5">Corps & grade</th>
              <th className="px-3 py-2.5">Intérieur</th>
              <th className="px-3 py-2.5">Plafond intérieur / jour</th>
              <th className="px-3 py-2.5">Étranger</th>
              <th className="px-3 py-2.5">En vigueur depuis</th>
              <th className="px-3 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {grades.map((g) => {
              const parTaux = g.interieur?.mode === 'par_taux';
              const interieur = Number(valeur(g, 'interieur').replace(',', '.')) || 0;
              return (
                <Fragment key={g.id}>
                  <tr className="hover:bg-slate-50">
                    <td className="px-5 py-2.5">
                      <p className="font-medium text-slate-900">{g.libelle}</p>
                      <span className={`text-[10px] font-bold tracking-wide ${g.corps === 'magistrat' ? 'text-amber-700' : 'text-cdc-700'}`}>
                        {g.corps === 'magistrat' ? 'MAGISTRAT' : 'FONCTIONNAIRE'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">{champ(g, 'interieur')}</td>
                    <td className="px-3 py-2.5 font-mono text-xs text-slate-600">
                      {parTaux ? `${dirhams(interieur * 3)} DH (3 taux)` : 'Forfait par jour'}
                    </td>
                    <td className="px-3 py-2.5">{champ(g, 'etranger')}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-500">{g.interieur ? dateFr(g.interieur.dateDebut) : '—'}</td>
                    <td className="px-3 py-2.5 text-right">
                      <button type="button" onClick={() => setHistorique((h) => (h === g.id ? null : g.id))}
                        aria-expanded={historique === g.id}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-500 hover:bg-slate-100">
                        <History className="h-3.5 w-3.5" /> Historique
                      </button>
                    </td>
                  </tr>
                  {historique === g.id && (
                    <tr className="bg-slate-50/70">
                      <td colSpan={6} className="px-5 py-3">
                        <table className="w-full text-xs">
                          <thead className="text-slate-500">
                            <tr><th className="py-1 text-left">Zone</th><th className="text-right">Montant</th><th className="text-left pl-4">Du</th><th className="text-left">Au</th><th className="text-left">Texte de référence</th></tr>
                          </thead>
                          <tbody>
                            {g.historique.map((h, i) => (
                              <tr key={i} className={h.dateFin ? 'text-slate-500' : 'font-semibold text-slate-800'}>
                                <td className="py-1">{h.zone === 'interieur' ? 'Intérieur' : 'Étranger'}</td>
                                <td className="text-right font-mono">{dirhams(h.montant)} DH/{h.mode === 'par_taux' ? 'taux' : 'jour'}</td>
                                <td className="pl-4">{dateFr(h.dateDebut)}</td>
                                <td>{h.dateFin ? dateFr(h.dateFin) : 'en vigueur'}</td>
                                <td>{h.referenceTexte ?? '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <footer className="flex flex-col gap-3 border-t border-slate-100 p-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="grid gap-3 sm:grid-cols-2 lg:w-2/3">
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-slate-600">Date d’effet <span className="text-red-600">*</span></span>
            <input type="date" value={dateEffet} onChange={(e) => setDateEffet(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-slate-600">Texte de référence (décret, arrêté…)</span>
            <input value={reference} maxLength={255} onChange={(e) => setReference(e.target.value)} placeholder="ex : Décret n° 2-xx-xxx du …"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
        </div>
        <div className="flex gap-2">
          {modifications.length > 0 && (
            <button type="button" onClick={() => setSaisies({})} className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-100">
              <RotateCcw className="h-4 w-4" /> Annuler les saisies
            </button>
          )}
          <button type="button" disabled={modifications.length === 0 || invalides || !dateEffet} onClick={() => setConfirmer(true)}
            className="flex items-center gap-2 rounded-lg bg-cdc-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cdc-800 disabled:opacity-50">
            <Save className="h-4 w-4" /> Enregistrer les taux{modifications.length > 0 && ` (${modifications.length})`}
          </button>
        </div>
      </footer>

      <BoiteConfirmation
        ouvert={confirmer}
        titre="Enregistrer le nouveau barème ?"
        message={
          <>
            <p>Applicable aux missions commençant à partir du <strong>{dateFr(dateEffet)}</strong> :</p>
            <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto">
              {modifications.map((m) => (
                <li key={`${m.g.id}-${m.zone}`} className="text-xs">
                  {m.g.libelle} ({m.zone === 'interieur' ? 'intérieur' : 'étranger'}) :{' '}
                  <span className="line-through">{dirhams(m.ancien)}</span> → <strong>{dirhams(m.nouveau)} DH</strong>
                </li>
              ))}
            </ul>
          </>
        }
        libelleConfirmer="Enregistrer"
        onConfirmer={() => enregistrement.mutateAsync().then(() => undefined, () => undefined)}
        onAnnuler={() => setConfirmer(false)}
      />
    </section>
  );
}
