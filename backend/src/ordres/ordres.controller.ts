import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { Permission, Utilisateur } from '../auth/decorateurs.js';
import type { UtilisateurConnecte } from '../auth/utilisateur-connecte.js';
import { ImpressionDto, ListeOrdresDto, LotDto, OrdreDto, SimulationDto, SuppressionDto, SuppressionRegleDto } from './ordre.dto.js';
import { OrdresService } from './ordres.service.js';
import { UidPipe } from './uid.pipe.js';

@Controller('ordres-mission')
export class OrdresController {
  constructor(private readonly service: OrdresService) {}

  @Get()
  @Permission('ordres.voir')
  lister(@Utilisateur() u: UtilisateurConnecte, @Query() f: ListeOrdresDto) {
    return this.service.lister(u, f);
  }

  /** Aperçu du calcul, sans rien enregistrer */
  @Post('simulation')
  @HttpCode(200)
  @Permission('ordres.creer')
  simuler(@Utilisateur() u: UtilisateurConnecte, @Body() dto: SimulationDto) {
    return this.service.simuler(u, dto);
  }

  /** Nombre d'ordres en attente d'une action de l'utilisateur (pastille du menu, filtres rapides) */
  @Get('en-attente')
  @Permission('ordres.voir')
  enAttente(@Utilisateur() u: UtilisateurConnecte) {
    return this.service.enAttente(u);
  }

  /** Vise plusieurs ordres en une fois ; chaque ordre refusé est signalé avec sa raison */
  @Post('lot/viser')
  @HttpCode(200)
  @Permission('ordres.viser')
  viserLot(@Utilisateur() u: UtilisateurConnecte, @Body() dto: LotDto, @Req() req: Request) {
    return this.service.traiterLot(u, dto.uids, 'viser', req);
  }

  @Post('lot/regler')
  @HttpCode(200)
  @Permission('ordres.regler')
  reglerLot(@Utilisateur() u: UtilisateurConnecte, @Body() dto: LotDto, @Req() req: Request) {
    return this.service.traiterLot(u, dto.uids, 'regler', req);
  }

  @Get(':uid')
  @Permission('ordres.voir')
  detail(@Utilisateur() u: UtilisateurConnecte, @Param('uid', UidPipe) uid: string) {
    return this.service.detail(u, uid);
  }

  /** Crée un brouillon */
  @Post()
  @Permission('ordres.creer')
  creer(@Utilisateur() u: UtilisateurConnecte, @Body() dto: OrdreDto, @Req() req: Request) {
    return this.service.creer(u, dto, false, req);
  }

  /** Crée et enregistre définitivement en une fois (verrouillé) */
  @Post('enregistrer')
  @Permission('ordres.creer')
  creerEtEnregistrer(@Utilisateur() u: UtilisateurConnecte, @Body() dto: OrdreDto, @Req() req: Request) {
    return this.service.creer(u, dto, true, req);
  }

  /** Modifie un brouillon */
  @Put(':uid')
  @Permission('ordres.creer')
  modifier(
    @Utilisateur() u: UtilisateurConnecte,
    @Param('uid', UidPipe) uid: string,
    @Body() dto: OrdreDto,
    @Req() req: Request,
  ) {
    return this.service.modifier(u, uid, dto, false, req);
  }

  /** Modifie un brouillon et l'enregistre définitivement */
  @Put(':uid/enregistrer')
  @Permission('ordres.creer')
  modifierEtEnregistrer(
    @Utilisateur() u: UtilisateurConnecte,
    @Param('uid', UidPipe) uid: string,
    @Body() dto: OrdreDto,
    @Req() req: Request,
  ) {
    return this.service.modifier(u, uid, dto, true, req);
  }

  @Post(':uid/enregistrer')
  @HttpCode(200)
  @Permission('ordres.creer')
  enregistrer(@Utilisateur() u: UtilisateurConnecte, @Param('uid', UidPipe) uid: string, @Req() req: Request) {
    return this.service.enregistrer(u, uid, req);
  }

  @Post(':uid/viser')
  @HttpCode(200)
  @Permission('ordres.viser')
  viser(@Utilisateur() u: UtilisateurConnecte, @Param('uid', UidPipe) uid: string, @Req() req: Request) {
    return this.service.viser(u, uid, req);
  }

  @Post(':uid/regler')
  @HttpCode(200)
  @Permission('ordres.regler')
  regler(@Utilisateur() u: UtilisateurConnecte, @Param('uid', UidPipe) uid: string, @Req() req: Request) {
    return this.service.regler(u, uid, req);
  }

  /** Appelé par l'écran d'impression : trace qui imprime quel document, et quand */
  @Post(':uid/impression')
  @HttpCode(204)
  @Permission('ordres.imprimer')
  impression(
    @Utilisateur() u: UtilisateurConnecte,
    @Param('uid', UidPipe) uid: string,
    @Body() dto: ImpressionDto,
    @Req() req: Request,
  ) {
    return this.service.journaliserImpression(u, uid, dto.document, req);
  }

  /** Ordre réglé : administrateur national seulement, avec son mot de passe (essais limités, comme la connexion) */
  @Post(':uid/suppression-regle')
  @HttpCode(204)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Permission('ordres.supprimer')
  supprimerRegle(
    @Utilisateur() u: UtilisateurConnecte,
    @Param('uid', UidPipe) uid: string,
    @Body() dto: SuppressionRegleDto,
    @Req() req: Request,
  ) {
    return this.service.supprimerRegle(u, uid, dto.motif, dto.motDePasse, req);
  }

  @Delete(':uid')
  @HttpCode(204)
  @Permission('ordres.supprimer')
  supprimer(
    @Utilisateur() u: UtilisateurConnecte,
    @Param('uid', UidPipe) uid: string,
    @Body() dto: SuppressionDto,
    @Req() req: Request,
  ) {
    return this.service.supprimer(u, uid, dto.motif, req);
  }
}
