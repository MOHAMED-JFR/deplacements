import { BarChart3, ChevronDown } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { dirhams } from '../../format';
import { COULEURS } from './ElementsGraphique';
import GraphiqueMensuel from './GraphiqueMensuel';
import type { Cumul, Situation } from './PageSituation';

/**
 * Panneau « Statistiques » de la situation : évolution mensuelle, répartitions du montant net
 * et classements (juridictions, bénéficiaires). Mêmes filtres que le reste de la page.
 */

const CLE_AFFICHAGE = 'situation.graphiques';

function lireAffichage() {
  try {
    return localStorage.getItem(CLE_AFFICHAGE) !== 'masque';
  } catch {
    return true;
  }
}

const part = (valeur: number, total: number) =>
  total > 0 ? `${(Math.round((valeur / total) * 1000) / 10).toLocaleString('fr-FR')} %` : '0 %';

const net = (c: Cumul | undefined) => Number(c?.totalNet ?? 0);

export default function GraphiquesSituation({ s }: { s: Situation }) {
  const [ouvert, setOuvert] = useState(lireAffichage);
  const r = s.resume;

  function basculer() {
    const suivant = !ouvert;
    setOuvert(suivant);
    try {
      localStorage.setItem(CLE_AFFICHAGE, suivant ? 'visible' : 'masque');
    } catch {
      /* stockage indisponible : le choix vaut pour cette visite seulement */
    }
  }

  return (
    <section className="no-print rounded-2xl border border-slate-200 bg-white shadow-sm">
      <button type="button" onClick={basculer} aria-expanded={ouvert}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left">
        <span className="flex items-center gap-2 text-xs font-bold tracking-wide text-slate-700 uppercase">
          <BarChart3 className="h-4 w-4 text-cdc-600" /> Statistiques
        </span>
        <span className="flex items-center gap-1 text-xs text-slate-500">
          {ouvert ? 'Masquer' : 'Afficher'} <ChevronDown className={`h-4 w-4 transition-transform ${ouvert ? 'rotate-180' : ''}`} />
        </span>
      </button>

      {ouvert && (
        <div className="space-y-4 border-t border-slate-100 p-4">
          {r.nbMissions === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">Aucune mission ne correspond aux filtres.</p>
          ) : (
            <>
              <div className="grid gap-4 xl:grid-cols-3">
                <Carte titre="Évolution mensuelle du montant net (DH)" sousTitre="Mois de l’ordre de mission. Survolez une colonne pour le détail."
                  className="xl:col-span-2">
                  <GraphiqueMensuel donnees={s.parMois} />
                </Carte>

                <Carte titre="Répartition du montant net" sousTitre={`Total : ${dirhams(r.totalNet)} DH`}>
                  <div className="space-y-4">
                    <Repartition titre="Par statut" parts={[
                      { libelle: 'Enregistrés', valeur: net(r.parStatut.enregistre), couleur: COULEURS.enregistre },
                      { libelle: 'Visés', valeur: net(r.parStatut.vise), couleur: COULEURS.vise },
                      { libelle: 'Réglés', valeur: net(r.parStatut.regle), couleur: COULEURS.regle },
                    ]} />
                    <Repartition titre="Par régime" parts={[
                      { libelle: 'Intérieur', valeur: net(r.parZone.interieur), couleur: COULEURS.partA },
                      { libelle: 'Étranger', valeur: net(r.parZone.etranger), couleur: COULEURS.partB },
                    ]} />
                    <Repartition titre="Par corps" parts={[
                      { libelle: 'Fonctionnaires', valeur: net(r.parCorps.fonctionnaire), couleur: COULEURS.partA },
                      { libelle: 'Magistrats', valeur: net(r.parCorps.magistrat), couleur: COULEURS.partB },
                    ]} />
                    <Repartition titre="Par nature" parts={[
                      { libelle: 'Indemnités de séjour', valeur: Number(r.totalSejour), couleur: COULEURS.partA },
                      { libelle: 'Frais annexes', valeur: Number(r.totalAnnexes), couleur: COULEURS.partB },
                    ]} />
                  </div>
                </Carte>
              </div>

              <div className={`grid gap-4 ${s.parJuridiction.length > 1 ? 'lg:grid-cols-2' : ''}`}>
                {s.parJuridiction.length > 1 && (
                  <Carte titre="Montant net par juridiction (DH)" sousTitre="Du plus élevé au plus faible">
                    <Classement lignes={s.parJuridiction.map((j) => ({
                      cle: j.juridiction, libelle: j.juridiction, detail: `${j.nbMissions} mission(s) • ${j.nbAgents} bénéficiaire(s)`, valeur: net(j),
                    }))} />
                  </Carte>
                )}
                <Carte titre="Bénéficiaires les mieux indemnisés (DH)" sousTitre="Montant net cumulé sur la période">
                  <Classement lignes={s.parAgent.map((a) => ({
                    cle: a.ppr, libelle: a.agent, detail: `${a.juridiction} • ${a.nbMissions} mission(s), ${a.nbJours} jour(s)`, valeur: net(a),
                  }))} />
                </Carte>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

function Carte({ titre, sousTitre, className = '', children }: { titre: string; sousTitre?: string; className?: string; children: ReactNode }) {
  return (
    <div className={`min-w-0 rounded-xl border border-slate-200 p-4 ${className}`}>
      <h3 className="text-sm font-semibold text-slate-800">{titre}</h3>
      {sousTitre && <p className="mb-3 text-xs text-slate-500">{sousTitre}</p>}
      {children}
    </div>
  );
}

/**
 * Un total découpé en parts : barre fine segmentée (sans texte) puis, ligne par ligne,
 * pastille + libellé + montant + part. Les chiffres sont dans les lignes, pas sur la barre.
 */
function Repartition({ titre, parts }: { titre: string; parts: { libelle: string; valeur: number; couleur: string }[] }) {
  const total = parts.reduce((t, p) => t + p.valeur, 0);
  const visibles = parts.filter((p) => p.valeur > 0);
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{titre}</p>
      <div className="flex h-2 gap-0.5" role="img"
        aria-label={`${titre} : ${parts.map((p) => `${p.libelle} ${dirhams(p.valeur)} DH (${part(p.valeur, total)})`).join(', ')}`}>
        {total === 0 ? (
          <span className="h-full w-full rounded-full bg-slate-100" />
        ) : (
          visibles.map((p, i) => (
            <span key={p.libelle} title={`${p.libelle} : ${dirhams(p.valeur)} DH (${part(p.valeur, total)})`}
              className={`h-full ${i === 0 ? 'rounded-l-full' : ''} ${i === visibles.length - 1 ? 'rounded-r-full' : ''}`}
              style={{ width: `${(p.valeur / total) * 100}%`, background: p.couleur }} />
          ))
        )}
      </div>
      <ul className="mt-2 space-y-0.5 text-xs">
        {parts.map((p) => (
          <li key={p.libelle} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: p.couleur }} />
            <span className="min-w-0 flex-1 truncate text-slate-600">{p.libelle}</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">{dirhams(p.valeur)}</span>
            <span className="w-12 text-right text-slate-500 tabular-nums">{part(p.valeur, total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const MAX_CLASSEMENT = 8;

/**
 * Barres horizontales classées, une seule teinte : la longueur compare les montants,
 * le montant est écrit au bout de chaque barre. Au-delà de 8, le reste est regroupé dans « Autres ».
 */
function Classement({ lignes }: { lignes: { cle: string; libelle: string; detail: string; valeur: number }[] }) {
  const [survol, setSurvol] = useState<string | null>(null);
  const triees = [...lignes].sort((a, b) => b.valeur - a.valeur);
  const affichees = triees.slice(0, MAX_CLASSEMENT);
  const reste = triees.slice(MAX_CLASSEMENT);
  if (reste.length > 0) {
    affichees.push({
      cle: '__autres',
      libelle: `Autres (${reste.length})`,
      detail: 'Regroupés',
      valeur: reste.reduce((t, l) => t + l.valeur, 0),
    });
  }
  const max = Math.max(...affichees.map((l) => l.valeur), 0);

  return (
    <ul className="space-y-1">
      {affichees.map((l) => {
        const autres = l.cle === '__autres';
        return (
          <li key={l.cle} tabIndex={0}
            onMouseEnter={() => setSurvol(l.cle)} onMouseLeave={() => setSurvol(null)}
            onFocus={() => setSurvol(l.cle)} onBlur={() => setSurvol(null)}
            aria-label={`${l.libelle} : ${dirhams(l.valeur)} DH. ${l.detail}`}
            className="grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3 rounded-lg px-2 py-1 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-cdc-100 sm:grid-cols-[minmax(0,12rem)_1fr]">
            <div className="min-w-0">
              <p className={`truncate text-xs font-semibold ${autres ? 'text-slate-500' : 'text-slate-800'}`}>{l.libelle}</p>
              <p className="truncate text-[11px] text-slate-500">{l.detail}</p>
            </div>
            <div className="flex min-w-0 items-center gap-2">
              <span className="h-2.5 shrink-0 rounded-r" style={{
                width: `calc((100% - 5.5rem) * ${max > 0 ? l.valeur / max : 0})`,
                minWidth: l.valeur > 0 ? 2 : 0,
                background: autres ? '#94a3b8' : COULEURS.classement,
                opacity: survol && survol !== l.cle ? 0.5 : 1,
              }} />
              <span className="font-mono text-xs font-semibold whitespace-nowrap text-slate-900 tabular-nums">{dirhams(l.valeur)}</span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
