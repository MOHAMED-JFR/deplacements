import { SENS, type Sens } from '../commun/tri.js';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export const ZONES = ['interieur', 'etranger'] as const;
export const STATUTS = ['brouillon', 'enregistre', 'vise', 'regle'] as const;
export const MODES_REGLEMENT = ['especes', 'virement', 'cheque'] as const;
export const MOYENS_TRANSPORT = [
  'voiture_service', 'vehicule_personnel', 'train', 'avion', 'autocar', 'autre',
] as const;

const DATE_HEURE = /^\d{4}-\d{2}-\d{2}T\d{2}:(00|15|30|45)$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTANT = /^\d{1,7}(\.\d{1,2})?$/;

const texte = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') || null : value));

/** Champs utilisés pour le calcul (simulation en direct dans le formulaire) */
export class EtapeCalculDto {
  @Matches(DATE_HEURE, { message: 'Départ : date et heure invalides (minutes 00, 15, 30 ou 45).' })
  departLe: string;

  @Matches(DATE_HEURE, { message: 'Retour : date et heure invalides (minutes 00, 15, 30 ou 45).' })
  retourLe: string;

  @Transform(({ value }) => (value === '' || value === null || value === undefined ? '0' : String(value)))
  @Matches(MONTANT, { message: 'Frais annexes : montant invalide (ex : 120 ou 120.50).' })
  montantAnnexes: string;
}

export class EtapeDto extends EtapeCalculDto {
  @texte()
  @IsString({ message: 'Le lieu de départ est obligatoire.' })
  @Length(2, 120)
  lieuDepart: string;

  @texte()
  @IsString({ message: 'La destination est obligatoire.' })
  @Length(2, 120)
  destination: string;

  /** Lieu de retour ; vide = retour au lieu de départ (aller-retour) */
  @texte()
  @IsOptional()
  @IsString()
  @Length(2, 120)
  lieuRetour?: string | null;

  @IsIn(MOYENS_TRANSPORT, { message: 'Moyen de transport invalide.' })
  moyenTransport: (typeof MOYENS_TRANSPORT)[number];

  @texte()
  @IsOptional()
  @IsString()
  @Length(1, 30)
  immatriculation?: string | null;

  @texte()
  @IsOptional()
  @IsString()
  @Length(1, 255)
  objet?: string | null;
}

export class SimulationDto {
  @IsInt({ message: 'Choisissez un fonctionnaire / magistrat.' })
  fonctionnaireId: number;

  @IsIn(ZONES)
  zone: (typeof ZONES)[number];

  @IsArray()
  @ArrayMinSize(1, { message: 'Ajoutez au moins un déplacement.' })
  @ArrayMaxSize(20, { message: '20 déplacements au maximum par ordre.' })
  @ValidateNested({ each: true })
  @Type(() => EtapeCalculDto)
  etapes: EtapeCalculDto[];
}

export class OrdreDto {
  @IsInt({ message: 'Choisissez un fonctionnaire / magistrat.' })
  fonctionnaireId: number;

  @Matches(DATE, { message: "Date de l'ordre invalide." })
  dateOrdre: string;

  @IsIn(ZONES)
  zone: (typeof ZONES)[number];

  /** Pays de destination (missions à l'étranger), texte libre */
  @texte()
  @IsOptional()
  @IsString()
  @Length(2, 100, { message: 'Le pays doit contenir entre 2 et 100 caractères.' })
  paysDestination?: string | null;

  @texte()
  @IsString({ message: "L'objet de la mission est obligatoire." })
  @Length(3, 2000, { message: "L'objet doit contenir au moins 3 caractères." })
  objet: string;

  @IsIn(MODES_REGLEMENT, { message: 'Mode de règlement invalide.' })
  modeReglement: (typeof MODES_REGLEMENT)[number];

  @IsArray()
  @ArrayMinSize(1, { message: 'Ajoutez au moins un déplacement.' })
  @ArrayMaxSize(20, { message: '20 déplacements au maximum par ordre.' })
  @ValidateNested({ each: true })
  @Type(() => EtapeDto)
  etapes: EtapeDto[];
}

export class SuppressionDto {
  @texte()
  @IsString({ message: 'Le motif est obligatoire.' })
  @Length(5, 500, { message: 'Le motif doit contenir entre 5 et 500 caractères.' })
  motif: string;
}

/** Suppression d'un ordre réglé : l'administrateur national confirme avec son mot de passe */
export class SuppressionRegleDto extends SuppressionDto {
  @IsString({ message: 'Saisissez votre mot de passe.' })
  @Length(1, 200, { message: 'Saisissez votre mot de passe.' })
  motDePasse: string;
}

/** Ordres à viser ou à régler en une fois */
export class LotDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'Sélectionnez au moins un ordre.' })
  @ArrayMaxSize(100, { message: '100 ordres au maximum à la fois.' })
  @ArrayUnique()
  @Matches(/^[0-9a-z]{26}$/, { each: true, message: 'Ordre invalide dans la sélection.' })
  uids: string[];
}

export const DOCUMENTS = ['ordre_mission', 'etat_sommes_dues'] as const;

export class ImpressionDto {
  @IsIn(DOCUMENTS, { message: 'Document inconnu.' })
  document: (typeof DOCUMENTS)[number];
}

export const TRIS_ORDRES = ['numero', 'agent', 'date', 'montant'] as const;

export class ListeOrdresDto {
  @texte()
  @IsOptional()
  @IsString()
  @Length(0, 100)
  q?: string;

  @IsOptional()
  @IsIn(ZONES)
  zone?: (typeof ZONES)[number];

  @IsOptional()
  @IsIn(STATUTS)
  statut?: (typeof STATUTS)[number];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  juridictionId?: number;

  /** Missions dont un déplacement commence entre ces deux dates (incluses) */
  @IsOptional()
  @Matches(DATE)
  du?: string;

  @IsOptional()
  @Matches(DATE)
  au?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(10)
  @Max(100)
  taille: number = 25;

  /** Colonne de tri (clic sur l'en-tête) */
  @IsOptional()
  @IsIn(TRIS_ORDRES)
  tri?: (typeof TRIS_ORDRES)[number];

  @IsOptional()
  @IsIn(SENS)
  sens?: Sens;
}
