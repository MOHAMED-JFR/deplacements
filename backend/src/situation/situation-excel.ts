import ExcelJS from 'exceljs';
import type { SituationService } from './situation.service.js';

type Situation = Awaited<ReturnType<SituationService['situation']>>;
type Lignes = Awaited<ReturnType<SituationService['lignes']>>;

const VERT = 'FF0B4F3C';
const FORMAT_DH = '#,##0.00 "DH"';

const STATUTS: Record<string, string> = { enregistre: 'Enregistré', vise: 'Visé', regle: 'Réglé' };
const ZONES: Record<string, string> = { interieur: 'Intérieur', etranger: 'Étranger' };

function styliserEnTete(ligne: ExcelJS.Row) {
  ligne.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ligne.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VERT } };
  ligne.alignment = { vertical: 'middle', wrapText: true };
  ligne.height = 22;
}

/** Ajoute une feuille avec en-tête coloré, filtres automatiques et première ligne figée. */
function feuille(
  classeur: ExcelJS.Workbook,
  nom: string,
  colonnes: { titre: string; cle: string; largeur: number; montant?: boolean }[],
  lignes: Record<string, unknown>[],
) {
  const f = classeur.addWorksheet(nom, { views: [{ state: 'frozen', ySplit: 1 }] });
  f.columns = colonnes.map((c) => ({ header: c.titre, key: c.cle, width: c.largeur }));
  styliserEnTete(f.getRow(1));
  for (const l of lignes) f.addRow(l);
  colonnes.forEach((c, i) => {
    if (c.montant) f.getColumn(i + 1).numFmt = FORMAT_DH;
  });
  f.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: colonnes.length } };
  return f;
}

/**
 * Colonnes de la feuille « Détail », dans l'ordre du registre à l'écran.
 * `ecran` : clé de la colonne à l'écran qui les fait apparaître (une colonne de l'écran peut en donner plusieurs ici).
 */
const COLONNES_DETAIL: { ecran: string; titre: string; cle: string; largeur: number; montant?: boolean }[] = [
  { ecran: 'numero', titre: 'N° ordre', cle: 'numero', largeur: 22 },
  { ecran: 'tracabilite', titre: 'N° traçabilité', cle: 'numeroTracabilite', largeur: 17 },
  { ecran: 'dateOrdre', titre: 'Date OM', cle: 'dateOrdre', largeur: 11 },
  { ecran: 'statut', titre: 'Statut', cle: 'statut', largeur: 11 },
  { ecran: 'agent', titre: 'Bénéficiaire', cle: 'agent', largeur: 26 },
  { ecran: 'agent', titre: 'PPR', cle: 'ppr', largeur: 10 },
  { ecran: 'grade', titre: 'Grade', cle: 'grade', largeur: 30 },
  { ecran: 'juridiction', titre: 'Juridiction', cle: 'juridiction', largeur: 15 },
  { ecran: 'destination', titre: 'Zone', cle: 'zone', largeur: 10 },
  { ecran: 'destination', titre: 'Destinations', cle: 'destinations', largeur: 28 },
  { ecran: 'destination', titre: 'Pays', cle: 'pays', largeur: 14 },
  { ecran: 'periode', titre: 'Départ', cle: 'debut', largeur: 17 },
  { ecran: 'periode', titre: 'Retour', cle: 'fin', largeur: 17 },
  { ecran: 'jours', titre: 'Jours', cle: 'nbJours', largeur: 7 },
  { ecran: 'taux', titre: 'Taux', cle: 'nbTaux', largeur: 7 },
  { ecran: 'sejour', titre: 'Séjour', cle: 'sejour', largeur: 14, montant: true },
  { ecran: 'annexes', titre: 'Frais annexes', cle: 'annexes', largeur: 14, montant: true },
  { ecran: 'net', titre: 'Total net', cle: 'net', largeur: 14, montant: true },
];

/** Colonnes de « Détail » à exporter : celles choisies à l'écran (le N° d'ordre reste toujours), ou toutes par défaut */
export function colonnesDetail(choisies?: string[]) {
  if (!choisies?.length) return COLONNES_DETAIL;
  const garder = new Set([...choisies, 'numero']);
  return COLONNES_DETAIL.filter((c) => garder.has(c.ecran));
}

/** @param colonnes clés des colonnes du registre choisies à l'écran ; absent = toutes */
export async function genererExcel(s: Situation, lignes: Lignes, filtresTexte: string[], auteur: string, colonnes?: string[]) {
  const classeur = new ExcelJS.Workbook();
  classeur.creator = 'Cour des comptes — Indemnités de déplacement';
  classeur.created = new Date();
  const n = (montant: string) => Number(montant);

  // 1. Synthèse
  const synthese = classeur.addWorksheet('Synthèse');
  synthese.columns = [{ width: 42 }, { width: 24 }];
  synthese.addRow(['Cour des comptes — Situation des indemnités de déplacement']).font = { bold: true, size: 14, color: { argb: VERT } };
  synthese.addRow([`Éditée le ${new Date().toLocaleString('fr-FR')} par ${auteur}`]).font = { italic: true, color: { argb: 'FF64748B' } };
  synthese.addRow([`Filtres : ${filtresTexte.length ? filtresTexte.join(' • ') : 'aucun (toutes les missions enregistrées)'}`]);
  synthese.addRow([]);
  const r = s.resume;
  const lignesSynthese: [string, number | string, boolean?][] = [
    ['Nombre de missions', r.nbMissions],
    ['Nombre de bénéficiaires', r.nbAgents],
    ['Jours de mission', r.nbJours],
    ['Taux (fonctionnaires, intérieur)', r.nbTaux],
    ['Indemnités de séjour', n(r.totalSejour), true],
    ['Frais annexes', n(r.totalAnnexes), true],
    ['Total général net', n(r.totalNet), true],
    ['Montant réglé', n(r.montantRegle), true],
    ['En cours (enregistré / visé)', n(r.montantEnCours), true],
  ];
  for (const [libelle, valeur, montant] of lignesSynthese) {
    const ligne = synthese.addRow([libelle, valeur]);
    ligne.getCell(1).font = { bold: true };
    if (montant) ligne.getCell(2).numFmt = FORMAT_DH;
  }

  // 2. Détail
  feuille(
    classeur,
    'Détail',
    colonnesDetail(colonnes),
    lignes.map((l) => ({
      ...l,
      statut: STATUTS[l.statut] ?? l.statut,
      zone: ZONES[l.zone] ?? l.zone,
      debut: l.debut.replace('T', ' '),
      fin: l.fin.replace('T', ' '),
      sejour: n(l.sejour),
      annexes: n(l.annexes),
      net: n(l.net),
    })),
  );

  // 3. Par agent
  feuille(
    classeur,
    'Par agent',
    [
      { titre: 'Bénéficiaire', cle: 'agent', largeur: 28 },
      { titre: 'PPR', cle: 'ppr', largeur: 10 },
      { titre: 'Grade', cle: 'grade', largeur: 30 },
      { titre: 'Juridiction', cle: 'juridiction', largeur: 15 },
      { titre: 'Missions', cle: 'nbMissions', largeur: 9 },
      { titre: 'Jours', cle: 'nbJours', largeur: 7 },
      { titre: 'Taux', cle: 'nbTaux', largeur: 7 },
      { titre: 'Total net', cle: 'totalNet', largeur: 15, montant: true },
      { titre: 'Réglé', cle: 'montantRegle', largeur: 15, montant: true },
      { titre: 'En cours', cle: 'montantEnCours', largeur: 15, montant: true },
    ],
    s.parAgent.map((a) => ({ ...a, totalNet: n(a.totalNet), montantRegle: n(a.montantRegle), montantEnCours: n(a.montantEnCours) })),
  );

  // 4. Par juridiction
  feuille(
    classeur,
    'Par juridiction',
    [
      { titre: 'Juridiction', cle: 'juridiction', largeur: 18 },
      { titre: 'Missions', cle: 'nbMissions', largeur: 9 },
      { titre: 'Bénéficiaires', cle: 'nbAgents', largeur: 12 },
      { titre: 'Jours', cle: 'nbJours', largeur: 8 },
      { titre: 'Total net', cle: 'totalNet', largeur: 15, montant: true },
      { titre: 'Réglé', cle: 'montantRegle', largeur: 15, montant: true },
      { titre: 'En cours', cle: 'montantEnCours', largeur: 15, montant: true },
    ],
    s.parJuridiction.map((j) => ({ ...j, totalNet: n(j.totalNet), montantRegle: n(j.montantRegle), montantEnCours: n(j.montantEnCours) })),
  );

  return Buffer.from(await classeur.xlsx.writeBuffer());
}
