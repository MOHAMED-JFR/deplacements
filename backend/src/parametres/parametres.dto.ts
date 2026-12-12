import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';

const texte = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') || null : value));

// ───────────── Barème ─────────────

export class ModificationBaremeDto {
  @IsInt()
  gradeId: number;

  @IsIn(['interieur', 'etranger'])
  zone: 'interieur' | 'etranger';

  @Transform(({ value }) => (typeof value === 'number' ? String(value) : typeof value === 'string' ? value.replace(',', '.').trim() : value))
  @Matches(/^\d{1,6}(\.\d{1,2})?$/, { message: 'Montant invalide (ex : 60 ou 60.50).' })
  montant: string;
}

export class NouveauBaremeDto {
  /** Date à partir de laquelle les nouveaux montants s'appliquent (date de départ des missions) */
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Date d'effet invalide." })
  dateEffet: string;

  /** Texte officiel (décret, arrêté) qui fixe les nouveaux montants */
  @texte()
  @IsOptional()
  @IsString()
  @Length(3, 255)
  referenceTexte?: string | null;

  @IsArray()
  @ArrayMinSize(1, { message: 'Aucune modification à enregistrer.' })
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ModificationBaremeDto)
  modifications: ModificationBaremeDto[];
}

// ───────────── Comptes ─────────────

export const ROLES_ATTRIBUABLES = ['responsable_admin', 'responsable'] as const;

export class CompteDto {
  @texte()
  @IsString({ message: 'Le nom complet est obligatoire.' })
  @Length(3, 160)
  nomComplet: string;

  @IsIn(ROLES_ATTRIBUABLES, { message: 'Rôle invalide (un seul administrateur national est autorisé).' })
  role: (typeof ROLES_ATTRIBUABLES)[number];

  /** Obligatoire pour le rôle "responsable" (accès limité à cette juridiction) */
  @IsOptional()
  @IsInt()
  juridictionId?: number | null;

  /**
   * Rôle "responsable" : noms des chambres / sections / groupes auxquels il est limité, dans chaque juridiction
   * de son périmètre (« Première Chambre » = la Première Chambre de chaque juridiction). Vide ou absent = pas de limite.
   */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @Length(1, 160, { each: true })
  servicesNoms?: string[];

  /** Agent lié au compte (facultatif) */
  @IsOptional()
  @IsInt()
  fonctionnaireId?: number | null;

  /** Droits accordés en plus de ceux du rôle (ex : "ordres.regler" pour le régisseur) */
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  permissionsSupplementaires: string[];
}

export class NouveauCompteDto extends CompteDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @Matches(/^[a-z0-9][a-z0-9._-]{2,59}$/, {
    message: 'Identifiant invalide : 3 à 60 caractères, lettres minuscules, chiffres, point, tiret (ex : r.tazi).',
  })
  identifiant: string;

  @IsString()
  @Length(1, 200)
  motDePasse: string;
}

export class ReinitialisationDto {
  @IsString()
  @Length(1, 200)
  motDePasse: string;
}

export class ActivationDto {
  @IsBoolean()
  actif: boolean;
}
