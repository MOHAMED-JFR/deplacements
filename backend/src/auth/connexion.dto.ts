import { IsString, Length } from 'class-validator';

export class ConnexionDto {
  @IsString()
  @Length(1, 60)
  identifiant: string;

  @IsString()
  @Length(1, 200)
  motDePasse: string;
}

export class ChangementMotDePasseDto {
  @IsString({ message: 'Saisissez votre mot de passe actuel.' })
  @Length(1, 200)
  actuel: string;

  /** Les règles détaillées sont vérifiées par verifierPolitique (message clair en français) */
  @IsString({ message: 'Saisissez le nouveau mot de passe.' })
  @Length(1, 200)
  nouveau: string;
}
