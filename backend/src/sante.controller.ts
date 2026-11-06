import { Controller, Get } from '@nestjs/common';
import { Public } from './auth/decorateurs.js';

/** Vérification de disponibilité (supervision). Ne révèle aucune information. */
@Controller('sante')
export class SanteController {
  @Public()
  @Get()
  ok() {
    return { statut: 'ok' };
  }
}
