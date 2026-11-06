import { IsString, Length } from 'class-validator';

export class ConnexionDto {
  @IsString()
  @Length(1, 60)
  identifiant: string;

  @IsString()
  @Length(1, 200)
  motDePasse: string;
}
