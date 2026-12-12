import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Put, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Permission, Utilisateur } from '../auth/decorateurs.js';
import type { UtilisateurConnecte } from '../auth/utilisateur-connecte.js';
import { BaremesService } from './baremes.service.js';
import { ComptesService } from './comptes.service.js';
import { ActivationDto, CompteDto, NouveauBaremeDto, NouveauCompteDto, ReinitialisationDto } from './parametres.dto.js';

@Controller('parametres')
export class ParametresController {
  constructor(
    private readonly baremes: BaremesService,
    private readonly comptes: ComptesService,
  ) {}

  // ───────────── Barème (administrateur national) ─────────────

  @Get('baremes')
  @Permission('baremes.modifier')
  listerBaremes() {
    return this.baremes.lister();
  }

  @Post('baremes')
  @HttpCode(200)
  @Permission('baremes.modifier')
  modifierBaremes(@Utilisateur() u: UtilisateurConnecte, @Body() dto: NouveauBaremeDto, @Req() req: Request) {
    return this.baremes.modifier(u, dto, req);
  }

  // ───────────── Comptes utilisateurs (administrateur national) ─────────────

  @Get('comptes')
  @Permission('utilisateurs.gerer')
  listerComptes() {
    return this.comptes.lister();
  }

  @Get('droits')
  @Permission('utilisateurs.gerer')
  droits() {
    return this.comptes.referentiel();
  }

  @Post('comptes')
  @Permission('utilisateurs.gerer')
  creerCompte(@Utilisateur() u: UtilisateurConnecte, @Body() dto: NouveauCompteDto, @Req() req: Request) {
    return this.comptes.creer(u, dto, req);
  }

  @Put('comptes/:id')
  @Permission('utilisateurs.gerer')
  modifierCompte(
    @Utilisateur() u: UtilisateurConnecte,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CompteDto,
    @Req() req: Request,
  ) {
    return this.comptes.modifier(u, id, dto, req);
  }

  @Post('comptes/:id/mot-de-passe')
  @HttpCode(200)
  @Permission('utilisateurs.gerer')
  reinitialiser(
    @Utilisateur() u: UtilisateurConnecte,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReinitialisationDto,
    @Req() req: Request,
  ) {
    return this.comptes.reinitialiser(u, id, dto.motDePasse, req);
  }

  /** Déblocage immédiat d'un compte bloqué après des échecs de connexion */
  @Post('comptes/:id/deblocage')
  @HttpCode(200)
  @Permission('utilisateurs.gerer')
  debloquer(@Utilisateur() u: UtilisateurConnecte, @Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    return this.comptes.debloquer(u, id, req);
  }

  @Post('comptes/:id/activation')
  @HttpCode(200)
  @Permission('utilisateurs.gerer')
  activer(
    @Utilisateur() u: UtilisateurConnecte,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ActivationDto,
    @Req() req: Request,
  ) {
    return this.comptes.activer(u, id, dto.actif, req);
  }
}
