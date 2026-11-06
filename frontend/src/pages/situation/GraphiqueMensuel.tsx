import { useState } from 'react';
import { dirhams } from '../../format';
import { COULEURS, Legende } from './ElementsGraphique';

export interface Mois {
  mois: string; // AAAA-MM
  nbMissions: number;
  totalNet: string;
  montantRegle: string;
  montantEnCours: string;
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

/** Chemin d'un rectangle dont seul le haut est arrondi (base carrée, posée sur l'axe) */
function barre(x: number, haut: number, bas: number, largeur: number, rayon: number) {
  const r = Math.min(rayon, bas - haut, largeur / 2);
  if (r <= 0) return `M${x},${bas} V${haut} H${x + largeur} V${bas} Z`;
  return `M${x},${bas} V${haut + r} Q${x},${haut} ${x + r},${haut} H${x + largeur - r} Q${x + largeur},${haut} ${x + largeur},${haut + r} V${bas} Z`;
}

/**
 * Montant net par mois, empilé : réglé (en bas) puis en cours (au-dessus).
 * Légende au-dessus, seul le mois le plus élevé est étiqueté ; le survol (ou le clavier) donne le détail.
 * Le tableau « Par mois » reprend toutes les valeurs.
 */
export default function GraphiqueMensuel({ donnees }: { donnees: Mois[] }) {
  const [survol, setSurvol] = useState<number | null>(null);
  const totaux = donnees.map((d) => Number(d.totalNet));
  const max = Math.max(...totaux, 0);
  const pas = pasArrondi(max);
  const haut = Math.max(Math.ceil(max / pas), 1) * pas;
  const graduations = Array.from({ length: Math.round(haut / pas) + 1 }, (_, i) => i * pas);
  const indexMax = max > 0 ? totaux.indexOf(max) : -1;

  const L = 720;
  const H = 240;
  const marge = { haut: 22, droite: 8, bas: 26, gauche: 48 };
  const largeurZone = L - marge.gauche - marge.droite;
  const hauteurZone = H - marge.haut - marge.bas;
  const bande = largeurZone / Math.max(donnees.length, 1);
  const epaisseur = Math.min(24, bande * 0.6);
  const y = (v: number) => marge.haut + hauteurZone - (v / haut) * hauteurZone;

  if (donnees.length === 0 || max === 0) return <p className="py-10 text-center text-sm text-slate-500">Aucun montant sur la période.</p>;

  // Une étiquette de mois sur deux quand les colonnes sont serrées (plusieurs exercices)
  const saut = bande < 34 ? Math.ceil(34 / bande) : 1;

  return (
    <div className="relative">
      <Legende elements={[{ libelle: 'Réglé', couleur: COULEURS.regle }, { libelle: 'En cours (enregistré / visé)', couleur: COULEURS.enCours }]} />
      <svg viewBox={`0 0 ${L} ${H}`} className="mt-2 h-auto w-full" role="img"
        aria-label="Montant net des indemnités par mois, réglé et en cours (le détail figure dans l'onglet Par mois)">
        {graduations.map((g) => (
          <g key={g}>
            <line x1={marge.gauche} x2={L - marge.droite} y1={y(g)} y2={y(g)} stroke="#e2e8f0" strokeWidth={1} />
            <text x={marge.gauche - 8} y={y(g)} dy="0.32em" textAnchor="end" className="fill-slate-500 text-[11px] tabular-nums">{compact(g)}</text>
          </g>
        ))}

        {donnees.map((d, i) => {
          const regle = Number(d.montantRegle);
          const enCours = Number(d.montantEnCours);
          const x = marge.gauche + i * bande + (bande - epaisseur) / 2;
          const yRegle = y(regle);
          const yTotal = y(regle + enCours);
          const actif = survol === i;
          const attenue = survol !== null && !actif;
          return (
            <g key={d.mois} opacity={attenue ? 0.45 : 1}>
              {regle > 0 && (
                <path d={barre(x, yRegle, y(0), epaisseur, enCours > 0 ? 0 : 4)} fill={COULEURS.regle} />
              )}
              {/* 2 px de vide entre les deux segments */}
              {enCours > 0 && (
                <path d={barre(x, yTotal, regle > 0 ? yRegle - 2 : y(0), epaisseur, 4)} fill={COULEURS.enCours} />
              )}
              {i === indexMax && (
                <text x={x + epaisseur / 2} y={yTotal - 6} textAnchor="middle" className="fill-slate-700 text-[11px] font-semibold">
                  {dirhams(regle + enCours)}
                </text>
              )}
              {i % saut === 0 && (
                <text x={x + epaisseur / 2} y={H - 8} textAnchor="middle" className="fill-slate-500 text-[11px]">{nomMois(d.mois)}</text>
              )}
              {/* Zone de survol : toute la colonne, plus large que la barre */}
              <rect x={marge.gauche + i * bande} y={marge.haut} width={bande} height={hauteurZone} fill="transparent"
                className="outline-none"
                onMouseEnter={() => setSurvol(i)} onMouseLeave={() => setSurvol(null)}
                onFocus={() => setSurvol(i)} onBlur={() => setSurvol(null)} tabIndex={0}
                aria-label={`${nomMois(d.mois)} : ${dirhams(d.totalNet)} DH dont ${dirhams(regle)} DH réglés, ${d.nbMissions} mission(s)`} />
            </g>
          );
        })}
        <line x1={marge.gauche} x2={L - marge.droite} y1={y(0)} y2={y(0)} stroke="#94a3b8" strokeWidth={1} />
      </svg>

      {survol !== null && (
        <div
          className="pointer-events-none absolute top-8 z-10 min-w-40 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
          style={{ left: `${Math.min(85, Math.max(15, ((marge.gauche + survol * bande + bande / 2) / L) * 100))}%`, transform: 'translateX(-50%)' }}
        >
          <p className="mb-1 font-semibold text-slate-500">{nomMois(donnees[survol].mois)} • {donnees[survol].nbMissions} mission(s)</p>
          <p className="font-mono text-sm font-bold text-slate-900">{dirhams(donnees[survol].totalNet)} DH</p>
          <LigneInfobulle couleur={COULEURS.regle} libelle="Réglé" valeur={donnees[survol].montantRegle} />
          <LigneInfobulle couleur={COULEURS.enCours} libelle="En cours" valeur={donnees[survol].montantEnCours} />
        </div>
      )}
    </div>
  );
}

function LigneInfobulle({ couleur, libelle, valeur }: { couleur: string; libelle: string; valeur: string }) {
  return (
    <p className="flex items-center gap-2 text-slate-600">
      <span className="h-0.5 w-3 rounded-full" style={{ background: couleur }} />
      <span className="font-mono font-semibold text-slate-900">{dirhams(valeur)}</span> {libelle}
    </p>
  );
}

export { nomMois };
