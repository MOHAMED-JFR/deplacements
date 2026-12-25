import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';

const texte = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') || null : value));
/** "1 200 000,50" → "1200000.50" */
const montant = () =>
  Transform(({ value }) => (typeof value === 'number' ? String(value) : typeof value === 'string' ? value.replace(/\s/g, '').replace(',', '.') : value));

export class AnneeDto {
  @Type(() => Number)
  @IsInt({ message: 'Exercice invalide.' })
  @Min(2000, { message: 'Exercice invalide.' })
  @Max(2100, { message: 'Exercice invalide.' })
  annee: number;
}

export class DisponibleDto extends AnneeDto {
  @IsIn(['interieur', 'etranger'])
  zone: 'interieur' | 'etranger';
}

export class OuvertureDto extends AnneeDto {
  @montant()
  @Matches(/^\d{1,10}(\.\d{1,2})?$/, { message: 'Crédit intérieur : montant invalide (ex : 1200000 ou 1200000.50).' })
  interieur: string;

  @montant()
  @Matches(/^\d{1,10}(\.\d{1,2})?$/, { message: 'Crédit étranger : montant invalide (ex : 800000 ou 800000.50).' })
  etranger: string;

  /** Décision, loi de finances… */
  @texte()
  @IsOptional()
  @IsString()
  @Length(3, 200)
  reference?: string | null;
}

/** L'administrateur confirme avec son mot de passe */
export class ConfirmationDto {
  @IsString({ message: 'Saisissez votre mot de passe.' })
  @Length(1, 200, { message: 'Saisissez votre mot de passe.' })
  motDePasse: string;
}

export class RenommerDto {
  /** Vide = nom habituel (« Exercice 2026 ») */
  @texte()
  @IsOptional()
  @IsString()
  @Length(3, 80, { message: 'Le nom doit contenir entre 3 et 80 caractères.' })
  nom?: string | null;
}

export class MouvementDto extends ConfirmationDto {
  @IsIn(['interieur', 'etranger'])
  zone: 'interieur' | 'etranger';

  /** Positif : augmentation ; négatif : diminution */
  @montant()
  @Matches(/^-?\d{1,10}(\.\d{1,2})?$/, { message: 'Montant invalide (ex : 50000 ou -20000).' })
  montant: string;

  @texte()
  @IsString({ message: 'Le motif est obligatoire.' })
  @Length(5, 255, { message: 'Le motif doit contenir entre 5 et 255 caractères.' })
  motif: string;
}

export class ReouvertureDto extends ConfirmationDto {
  @texte()
  @IsString({ message: 'Le motif est obligatoire.' })
  @Length(5, 255, { message: 'Le motif doit contenir entre 5 et 255 caractères.' })
  motif: string;
}
