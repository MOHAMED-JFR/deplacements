import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuditService } from '../audit/audit.service.js';
import { NOM_COOKIE_SESSION } from '../session.js';
import { AuthService } from './auth.service.js';
import { ChangementMotDePasseDto, ConnexionDto } from './connexion.dto.js';
import { AutoriseAvantChangement, Public, Utilisateur } from './decorateurs.js';
import type { UtilisateurConnecte } from './utilisateur-connecte.js';

const sauver = (req: Request) => new Promise<void>((ok, ko) => req.session.save((e) => (e ? ko(e) : ok())));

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
    const { id, versionSession } = await this.auth.verifierIdentifiants(dto.identifiant.trim(), dto.motDePasse, req);

    // Nouvel identifiant de session après connexion (protection contre la fixation de session)
    await new Promise<void>((ok, ko) => req.session.regenerate((e) => (e ? ko(e) : ok())));
    req.session.utilisateurId = id;
    req.session.versionSession = versionSession;
    await sauver(req);

    return this.auth.charger(id);
  }

  @Post('deconnexion')
  @HttpCode(204)
  @AutoriseAvantChangement()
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
  @AutoriseAvantChangement()
  moi(@Utilisateur() u: UtilisateurConnecte) {
    return u;
  }

  /**
   * Secondes avant la déconnexion pour inactivité, pour l'avertissement affiché avant la fin.
   * L'écran l'appelle en arrière-plan (X-Arriere-Plan) : la consulter ne prolonge pas la session.
   */
  @Get('session')
  @AutoriseAvantChangement()
  session(@Req() req: Request) {
    const { maxAge, originalMaxAge } = req.session.cookie;
    return { restant: Math.max(0, Math.round((maxAge ?? 0) / 1000)), duree: Math.round((originalMaxAge ?? 0) / 1000) };
  }

  /** Changement de son propre mot de passe ; les autres sessions du compte sont déconnectées. */
  @Post('mot-de-passe')
  @HttpCode(200)
  @AutoriseAvantChangement()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async changerMotDePasse(@Body() dto: ChangementMotDePasseDto, @Req() req: Request, @Utilisateur() u: UtilisateurConnecte) {
    const version = await this.auth.changerMotDePasse(u.id, dto.actuel, dto.nouveau, req);
    // Nouvel identifiant de session : la session en cours reste ouverte, avec la nouvelle version
    await new Promise<void>((ok, ko) => req.session.regenerate((e) => (e ? ko(e) : ok())));
    req.session.utilisateurId = u.id;
    req.session.versionSession = version;
    await sauver(req);
    return this.auth.charger(u.id);
  }
}
