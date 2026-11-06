import { useState } from 'react';
import { dirhams } from '../../format';

export interface Mois {
  mois: string; // AAAA-MM
  nbMissions: number;
  totalNet: string;
}

const NOMS_MOIS = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];
const nomMois = (m: string) => `${NOMS_MOIS[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;

/** Graduation "propre" de l'axe : 1, 2 ou 5 × 10^n */
function pasArrondi(max: number) {
  const brut = max / 4;
  const puissance = 10 ** Math.floor(Math.log10(brut || 1));
  return [1, 2, 5, 10].map((k) => k * puissance).find((p) => p >= brut) ?? puissance * 10;
}

const compact = (n: number) => (n >= 10_000 ? `${Math.round(n / 1000)} k` : n.toLocaleString('fr-FR'));

/**
 * Montant net par mois (une seule série : pas de légende, le titre la nomme).
 * Barres fines arrondies en haut, grille discrète, seul le mois le plus élevé est étiqueté ;
 * le survol de chaque colonne donne le détail. Le tableau sous le graphique reprend toutes les valeurs.
 */
export default function GraphiqueMensuel({ donnees }: { donnees: Mois[] }) {
  const [survol, setSurvol] = useState<number | null>(null);
  const valeurs = donnees.map((d) => Number(d.totalNet));
  const max = Math.max(...valeurs, 0);
  const pas = pasArrondi(max);
  // Haut de l'axe = graduation ronde juste au-dessus du maximum (pas de vide inutile)
  const haut = Math.max(Math.ceil(max / pas), 1) * pas;
  const graduations = Array.from({ length: Math.round(haut / pas) + 1 }, (_, i) => i * pas);
  const indexMax = max > 0 ? valeurs.indexOf(max) : -1;

  const L = 720;
  const H = 260;
  const marge = { haut: 24, droite: 8, bas: 28, gauche: 52 };
  const largeurZone = L - marge.gauche - marge.droite;
  const hauteurZone = H - marge.haut - marge.bas;
  const bande = largeurZone / Math.max(donnees.length, 1);
  const epaisseur = Math.min(24, bande * 0.6);
  const y = (v: number) => marge.haut + hauteurZone - (v / haut) * hauteurZone;

  if (donnees.length === 0) return <p className="py-10 text-center text-sm text-slate-500">Aucune donnée.</p>;

  return (
    <div className="relative mx-auto max-w-3xl">
      <svg viewBox={`0 0 ${L} ${H}`} className="h-auto w-full" role="img"
        aria-label="Montant net des indemnités par mois (le détail figure dans le tableau ci-dessous)">
        {graduations.map((g) => (
          <g key={g}>
            <line x1={marge.gauche} x2={L - marge.droite} y1={y(g)} y2={y(g)} stroke="#e2e8f0" strokeWidth={1} />
            <text x={marge.gauche - 8} y={y(g)} dy="0.32em" textAnchor="end" className="fill-slate-500 text-[11px]">{compact(g)}</text>
          </g>
        ))}

        {donnees.map((d, i) => {
          const v = valeurs[i];
          const x = marge.gauche + i * bande + (bande - epaisseur) / 2;
          const hBarre = Math.max(0, y(0) - y(v));
          const r = Math.min(4, hBarre, epaisseur / 2);
          const actif = survol === i;
          return (
            <g key={d.mois}>
              {/* Barre : 4 px arrondis en haut, carrée sur la ligne de base */}
              {hBarre > 0 && (
                <path
                  d={`M${x},${y(0)} V${y(v) + r} Q${x},${y(v)} ${x + r},${y(v)} H${x + epaisseur - r} Q${x + epaisseur},${y(v)} ${x + epaisseur},${y(v) + r} V${y(0)} Z`}
                  fill={actif ? '#0b4f3c' : '#137452'}
                />
              )}
              {i === indexMax && (
                <text x={x + epaisseur / 2} y={y(v) - 6} textAnchor="middle" className="fill-slate-700 text-[11px] font-semibold">
                  {dirhams(v)}
                </text>
              )}
              <text x={x + epaisseur / 2} y={H - 8} textAnchor="middle" className="fill-slate-500 text-[11px]">{nomMois(d.mois)}</text>
              {/* Zone de survol : toute la colonne, plus large que la barre */}
              <rect x={marge.gauche + i * bande} y={marge.haut} width={bande} height={hauteurZone} fill="transparent"
                onMouseEnter={() => setSurvol(i)} onMouseLeave={() => setSurvol(null)}
                onFocus={() => setSurvol(i)} onBlur={() => setSurvol(null)} tabIndex={0}
                aria-label={`${nomMois(d.mois)} : ${dirhams(v)} DH, ${d.nbMissions} mission(s)`} />
            </g>
          );
        })}
        <line x1={marge.gauche} x2={L - marge.droite} y1={y(0)} y2={y(0)} stroke="#94a3b8" strokeWidth={1} />
      </svg>

      {survol !== null && (
        <div
          className="pointer-events-none absolute top-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
          style={{ left: `${Math.min(88, Math.max(12, ((marge.gauche + survol * bande + bande / 2) / L) * 100))}%`, transform: 'translateX(-50%)' }}
        >
          <p className="font-semibold text-slate-900">{nomMois(donnees[survol].mois)}</p>
          <p className="text-slate-700">{dirhams(donnees[survol].totalNet)} DH</p>
          <p className="text-slate-500">{donnees[survol].nbMissions} mission(s)</p>
        </div>
      )}
    </div>
  );
}

export { nomMois };
