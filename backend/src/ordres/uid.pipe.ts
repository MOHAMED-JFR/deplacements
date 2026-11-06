import { NotFoundException, PipeTransform } from '@nestjs/common';

/** Refuse tout identifiant d'URL qui n'a pas le format attendu (26 caractères a-z0-9). */
export class UidPipe implements PipeTransform<string, string> {
  transform(valeur: string): string {
    if (!/^[0-9a-z]{26}$/.test(valeur)) throw new NotFoundException('Ordre de mission introuvable.');
    return valeur;
  }
}
