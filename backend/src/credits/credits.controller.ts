import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { Permission, Utilisateur } from '../auth/decorateurs.js';
import type { UtilisateurConnecte } from '../auth/utilisateur-connecte.js';
import { AnneeDto, ConfirmationDto, DisponibleDto, MouvementDto, OuvertureDto, RenommerDto, ReouvertureDto } from './credits.dto.js';
import { CreditsService } from './credits.service.js';

/** Mot de passe redemandé : essais limités, comme la connexion */
const ESSAIS = { default: { limit: 10, ttl: 60_000 } };

/** Crédits annuels des indemnités : gestion par l'administrateur, consultation dans la situation et le formulaire d'ordre. */
@Controller('credits')
export class CreditsController {
  constructor(private readonly service: CreditsService) {}

  @Get()
  @Permission('credits.gerer')
  lister() {
    return this.service.lister();
  }

  @Get('situation')
  @Permission('situation.voir')
  situation(@Utilisateur() u: UtilisateurConnecte, @Query() f: AnneeDto) {
    return this.service.situation(u, f.annee);
  }

  @Get('disponible')
  @Permission('ordres.creer')
  disponible(@Query() f: DisponibleDto) {
    return this.service.disponible(f.annee, f.zone);
  }

  @Post('exercices')
  @Permission('credits.gerer')
  ouvrir(@Utilisateur() u: UtilisateurConnecte, @Body() dto: OuvertureDto, @Req() req: Request) {
    return this.service.ouvrir(u, dto, req);
  }

  @Put('exercices/:annee')
  @Permission('credits.gerer')
  renommer(@Utilisateur() u: UtilisateurConnecte, @Param('annee', ParseIntPipe) annee: number, @Body() dto: RenommerDto, @Req() req: Request) {
    return this.service.renommer(u, annee, dto.nom ?? null, req);
  }

  @Post('exercices/:annee/mouvements')
  @Throttle(ESSAIS)
  @Permission('credits.gerer')
  mouvement(@Utilisateur() u: UtilisateurConnecte, @Param('annee', ParseIntPipe) annee: number, @Body() dto: MouvementDto, @Req() req: Request) {
    return this.service.mouvement(u, annee, dto, req);
  }

  @Post('exercices/:annee/cloture')
  @HttpCode(200)
  @Throttle(ESSAIS)
  @Permission('credits.gerer')
  cloturer(@Utilisateur() u: UtilisateurConnecte, @Param('annee', ParseIntPipe) annee: number, @Body() dto: ConfirmationDto, @Req() req: Request) {
    return this.service.cloturer(u, annee, dto.motDePasse, req);
  }

  @Post('exercices/:annee/reouverture')
  @HttpCode(200)
  @Throttle(ESSAIS)
  @Permission('credits.gerer')
  rouvrir(@Utilisateur() u: UtilisateurConnecte, @Param('annee', ParseIntPipe) annee: number, @Body() dto: ReouvertureDto, @Req() req: Request) {
    return this.service.rouvrir(u, annee, dto.motif, dto.motDePasse, req);
  }
}
