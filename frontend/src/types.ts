export type Corps = 'fonctionnaire' | 'magistrat';
export type SituationFamiliale = 'celibataire' | 'marie' | 'divorce' | 'veuf';

export interface BaremeCourant {
  mode: 'par_taux' | 'par_jour';
  montant: string;
}

export interface Grade {
  id: number;
  code: string;
  libelle: string;
  corps: Corps;
  interieur: BaremeCourant | null;
  etranger: BaremeCourant | null;
}

export interface Juridiction {
  id: number;
  code: string;
  nom: string;
  ville: string;
  type: 'siege' | 'crc';
}

export interface Service {
  id: number;
  juridictionId: number;
  nom: string;
}

export interface Referentiels {
  pays: Pays[];
  grades: Grade[];
  juridictions: Juridiction[];
  services: Service[];
}

export interface Fonctionnaire {
  id: number;
  ppr: string;
  cin: string;
  nom: string;
  prenom: string;
  residence: string | null;
  situationFamiliale: SituationFamiliale | null;
  rib: string | null;
  grade: { id: number; libelle: string; corps: Corps };
  juridiction: { id: number; code: string; nom: string };
  service: { id: number; nom: string } | null;
}

export interface Page<T> {
  total: number;
  page: number;
  taille: number;
  elements: T[];
}

export const LIBELLE_SITUATION: Record<SituationFamiliale, string> = {
  celibataire: 'Célibataire',
  marie: 'Marié(e)',
  divorce: 'Divorcé(e)',
  veuf: 'Veuf / veuve',
};

// ───────────── Ordres de mission ─────────────

export type Zone = 'interieur' | 'etranger';
export type StatutOrdre = 'brouillon' | 'enregistre' | 'vise' | 'regle';
export type ModeReglement = 'especes' | 'virement' | 'cheque';
export type MoyenTransport = 'voiture_service' | 'vehicule_personnel' | 'train' | 'avion' | 'autocar' | 'autre';

export interface Pays {
  id: number;
  codeIso: string;
  nom: string;
}

export interface Deplacement {
  numeroEtape: number;
  lieuDepart: string;
  destination: string;
  /** Égal au lieu de départ pour un aller-retour */
  lieuRetour: string;
  departLe: string; // AAAA-MM-JJTHH:mm
  retourLe: string;
  moyenTransport: MoyenTransport;
  immatriculation: string | null;
  objet: string | null;
  nbTaux: number;
  nbJours: number;
  modeCalcul: 'par_taux' | 'par_jour';
  montantUnitaire: string;
  montantSejour: string;
  montantAnnexes: string;
}

export interface OrdreMission {
  id: number;
  uid: string;
  numero: string | null;
  numeroTracabilite: string | null;
  annee: number;
  statut: StatutOrdre;
  zone: Zone;
  dateOrdre: string;
  /** « Fait à … » : ville du compte qui a créé l'ordre */
  lieuEmission: string;
  objet: string;
  modeReglement: ModeReglement;
  totalSejour: string;
  totalAnnexes: string;
  totalNet: string;
  totalNetEnLettres: string;
  fonctionnaire: {
    id: number;
    nom: string;
    prenom: string;
    ppr: string;
    rib: string | null;
    residence: string | null;
    service: string | null;
  };
  grade: { id: number; libelle: string; corps: Corps };
  juridiction: { id: number; code: string; nom: string; ville: string };
  /** Pays de destination (étranger), texte libre */
  pays: string | null;
  historique: {
    creePar: string;
    creeLe: string;
    enregistrePar: string | null;
    enregistreLe: string | null;
    visePar: string | null;
    viseLe: string | null;
    reglePar: string | null;
    regleLe: string | null;
  };
  deplacements: Deplacement[];
}

export interface PageOrdres extends Page<OrdreMission> {
  montantTotal: string;
}

export interface Simulation {
  grade: string;
  modeCalcul: 'par_taux' | 'par_jour';
  montantUnitaire: string;
  nbTaux: number;
  nbJours: number;
  totalSejour: string;
  totalAnnexes: string;
  totalNet: string;
  etapes: { nbTaux: number; nbJours: number; montantSejour: string; montantAnnexes: string; total: string }[];
}

export const LIBELLE_STATUT: Record<StatutOrdre, string> = {
  brouillon: 'Brouillon',
  enregistre: 'Enregistré',
  vise: 'Visé',
  regle: 'Réglé',
};

export const LIBELLE_TRANSPORT: Record<MoyenTransport, string> = {
  voiture_service: 'Voiture de service',
  vehicule_personnel: 'Véhicule personnel',
  train: 'Train',
  avion: 'Avion',
  autocar: 'Autocar',
  autre: 'Autre',
};

export const LIBELLE_REGLEMENT: Record<ModeReglement, string> = {
  especes: 'Espèces',
  virement: 'Virement',
  cheque: 'Chèque',
};
