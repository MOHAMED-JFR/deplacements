import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuditService } from '../audit/audit.service.js';
import { AuthService } from './auth.service.js';
import { ConnexionDto } from './connexion.dto.js';
import { Public, Utilisateur } from './decorateurs.js';
import type { UtilisateurConnecte } from './utilisateur-connecte.js';
import { NOM_COOKIE_SESSION } from '../session.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly audit: AuditService,
  ) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('connexion')
  @HttpCode(200)
  async connexion(@Body() dto: ConnexionDto, @Req() req: Request) {
    const id = await this.auth.verifierIdentifiants(dto.identifiant.trim(), dto.motDePasse, req);

    // Nouvel identifiant de session après connexion (protection contre la fixation de session)
    await new Promise<void>((ok, ko) => req.session.regenerate((e) => (e ? ko(e) : ok())));
    req.session.utilisateurId = id;
    await new Promise<void>((ok, ko) => req.session.save((e) => (e ? ko(e) : ok())));

    return this.auth.charger(id);
  }

  @Post('deconnexion')
  @HttpCode(204)
  async deconnexion(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Utilisateur() u: UtilisateurConnecte,
  ) {
    await this.audit.journaliser({ action: 'deconnexion', utilisateurId: u.id, req });
    await new Promise<void>((ok) => req.session.destroy(() => ok()));
    res.clearCookie(NOM_COOKIE_SESSION);
  }

  /** Utilisateur connecté (utilisé par le React au chargement de l'application) */
  @Get('moi')
  moi(@Utilisateur() u: UtilisateurConnecte) {
    return u;
  }
}
