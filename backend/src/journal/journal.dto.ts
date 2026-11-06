import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';
import { CATEGORIES } from './evenements.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class JournalDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsOptional()
  @IsString()
  @Length(1, 100)
  q?: string;

  @IsOptional()
  @IsIn(CATEGORIES)
  categorie?: (typeof CATEGORIES)[number];

  /** Code technique d'une action précise (ex : om.supprimer) */
  @IsOptional()
  @Matches(/^[a-z_]+(\.[a-z_]+)?$/)
  action?: string;

  @IsOptional()
  @IsIn(['ordre_mission', 'fonctionnaire', 'utilisateur', 'bareme', 'situation', 'journal'])
  entite?: string;

  @IsOptional()
  @IsIn(['admin', 'responsable_admin', 'responsable', 'aucun'])
  role?: 'admin' | 'responsable_admin' | 'responsable' | 'aucun';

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
  @Max(200)
  taille: number = 25;
}
