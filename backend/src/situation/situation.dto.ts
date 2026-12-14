import { SENS, type Sens } from '../commun/tri.js';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Filtres de la situation. Les brouillons ne sont jamais comptés (ce ne sont pas des engagements). */
export const TRIS_SITUATION = ['numero', 'periode', 'agent', 'juridiction', 'destination', 'jours', 'sejour', 'annexes', 'net'] as const;

export class SituationDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsOptional()
  @IsString()
  @Length(1, 100)
  q?: string;

  /** Exercice budgétaire (année de l'ordre de mission) */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  annee?: number;

  /** 1 à 4, utilisé avec l'exercice */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(4)
  trimestre?: number;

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
  juridictionId?: number;

  /** Chambre / section / groupe, désigné par son nom : vaut pour la chambre de ce nom de chaque juridiction */
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsOptional()
  @IsString()
  @Length(1, 160)
  chambre?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  fonctionnaireId?: number;

  @IsOptional()
  @IsIn(['interieur', 'etranger'])
  zone?: 'interieur' | 'etranger';

  @IsOptional()
  @IsIn(['enregistre', 'vise', 'regle'])
  statut?: 'enregistre' | 'vise' | 'regle';

  @IsOptional()
  @IsIn(['fonctionnaire', 'magistrat'])
  corps?: 'fonctionnaire' | 'magistrat';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(10)
  @Max(5000) // un PDF reprend tout le registre filtré
  taille: number = 25;

  /** Colonne de tri (clic sur l'en-tête) */
  @IsOptional()
  @IsIn(TRIS_SITUATION)
  tri?: (typeof TRIS_SITUATION)[number];

  @IsOptional()
  @IsIn(SENS)
  sens?: Sens;
}

/** Filtres + colonnes du registre choisies à l'écran (export Excel et PDF) */
export class SituationColonnesDto extends SituationDto {
  /** Clés des colonnes séparées par des virgules ; absent = toutes les colonnes */
  @IsOptional()
  @Matches(/^[a-zA-Z]{2,20}(,[a-zA-Z]{2,20}){0,19}$/)
  colonnes?: string;
}
