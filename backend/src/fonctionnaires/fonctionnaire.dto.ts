import { SENS, type Sens } from '../commun/tri.js';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';

const SITUATIONS = ['celibataire', 'marie', 'divorce', 'veuf'] as const;
const CORPS = ['fonctionnaire', 'magistrat'] as const;
/** Lettres (y compris accents et arabe), espaces, tirets, apostrophes, points */
const NOM_VALIDE = /^[\p{L}][\p{L}\s'’.-]*$/u;

/** Nettoie un texte : espaces retirés ; vide → null */
const texte = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') || null : value));

export class FonctionnaireDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/\s/g, '') : value))
  @Matches(/^\d{5,10}$/, { message: 'Le PPR doit contenir uniquement des chiffres (5 à 10).' })
  ppr: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/\s/g, '').toUpperCase() : value))
  @Matches(/^[A-Z]{1,2}\d{1,7}$/, { message: 'CIN invalide (ex : AB123456).' })
  cin: string;

  @texte()
  @IsString({ message: 'Le nom est obligatoire.' })
  @Length(2, 80, { message: 'Le nom doit contenir entre 2 et 80 caractères.' })
  @Matches(NOM_VALIDE, { message: 'Le nom ne peut contenir que des lettres, espaces, tirets et apostrophes.' })
  nom: string;

  @texte()
  @IsString({ message: 'Le prénom est obligatoire.' })
  @Length(2, 80, { message: 'Le prénom doit contenir entre 2 et 80 caractères.' })
  @Matches(NOM_VALIDE, { message: 'Le prénom ne peut contenir que des lettres, espaces, tirets et apostrophes.' })
  prenom: string;

  @IsInt({ message: 'Le grade est obligatoire.' })
  gradeId: number;

  @IsInt({ message: 'La juridiction est obligatoire.' })
  juridictionId: number;

  /** Nom de la chambre / section / groupe (créé automatiquement s'il n'existe pas) */
  @texte()
  @IsOptional()
  @IsString()
  @Length(2, 160)
  service?: string | null;

  @texte()
  @IsOptional()
  @IsString()
  @Length(2, 80)
  residence?: string | null;

  @Transform(({ value }) => value || null)
  @IsOptional()
  @IsIn(SITUATIONS, { message: 'Situation familiale invalide.' })
  situationFamiliale?: (typeof SITUATIONS)[number] | null;

  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/\s/g, '') || null : value))
  @IsOptional()
  @Matches(/^\d{24}$/, { message: 'Le RIB doit contenir exactement 24 chiffres.' })
  rib?: string | null;
}

export const TRIS_FONCTIONNAIRES = ['nom', 'ppr', 'cin', 'grade', 'juridiction', 'service'] as const;

export class ListeFonctionnairesDto {
  @texte()
  @IsOptional()
  @IsString()
  @Length(0, 100)
  q?: string;

  @IsOptional()
  @IsIn(CORPS)
  corps?: (typeof CORPS)[number];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  juridictionId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  taille: number = 24;

  /** Colonne de tri (clic sur l'en-tête) */
  @IsOptional()
  @IsIn(TRIS_FONCTIONNAIRES)
  tri?: (typeof TRIS_FONCTIONNAIRES)[number];

  @IsOptional()
  @IsIn(SENS)
  sens?: Sens;
}
