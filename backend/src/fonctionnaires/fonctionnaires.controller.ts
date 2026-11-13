import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { Permission, Utilisateur } from '../auth/decorateurs.js';
import type { UtilisateurConnecte } from '../auth/utilisateur-connecte.js';
import { FonctionnaireDto, ListeFonctionnairesDto } from './fonctionnaire.dto.js';
import { FonctionnairesService } from './fonctionnaires.service.js';

@Controller('fonctionnaires')
export class FonctionnairesController {
  constructor(private readonly service: FonctionnairesService) {}

  @Get()
  @Permission('fonctionnaires.voir')
  lister(@Utilisateur() u: UtilisateurConnecte, @Query() filtres: ListeFonctionnairesDto) {
    return this.service.lister(u, filtres);
  }

  @Get(':id')
  @Permission('fonctionnaires.voir')
  trouver(@Utilisateur() u: UtilisateurConnecte, @Param('id', ParseIntPipe) id: number) {
    return this.service.trouver(u, id);
  }

  /** Historique des missions de l'agent et cumuls par année */
  @Get(':id/missions')
  @Permission('fonctionnaires.voir', 'ordres.voir')
  missions(@Utilisateur() u: UtilisateurConnecte, @Param('id', ParseIntPipe) id: number) {
    return this.service.missions(u, id);
  }

  @Post()
  @Permission('fonctionnaires.creer')
  creer(@Utilisateur() u: UtilisateurConnecte, @Body() dto: FonctionnaireDto, @Req() req: Request) {
    return this.service.creer(u, dto, req);
  }

  @Put(':id')
  @Permission('fonctionnaires.modifier')
  modifier(
    @Utilisateur() u: UtilisateurConnecte,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: FonctionnaireDto,
    @Req() req: Request,
  ) {
    return this.service.modifier(u, id, dto, req);
  }

  @Delete(':id')
  @HttpCode(204)
  @Permission('fonctionnaires.supprimer')
  supprimer(@Utilisateur() u: UtilisateurConnecte, @Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    return this.service.supprimer(u, id, req);
  }
}
