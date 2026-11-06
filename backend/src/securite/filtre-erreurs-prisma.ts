import { ArgumentsHost, Catch, ConflictException, ExceptionFilter, NotFoundException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '../generated/prisma/client.js';

/**
 * Traduit les erreurs connues de la base en messages clairs.
 * Les autres erreurs donnent un 500 générique (aucun détail technique envoyé au navigateur).
 */
@Catch(Prisma.PrismaClientKnownRequestError)
export class FiltreErreursPrisma extends BaseExceptionFilter implements ExceptionFilter {
  catch(err: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    switch (err.code) {
      case 'P2002': // valeur unique déjà utilisée
        return super.catch(new ConflictException('Cette valeur existe déjà (doublon).'), host);
      case 'P2025': // enregistrement introuvable
        return super.catch(new NotFoundException('Élément introuvable.'), host);
      case 'P2003': // lien vers un élément inexistant ou encore utilisé
        return super.catch(
          new ConflictException('Opération impossible : élément lié inexistant ou encore utilisé.'),
          host,
        );
      default:
        return super.catch(err, host);
    }
  }
}
