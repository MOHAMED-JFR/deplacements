import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AuthService } from './auth.service.js';
import { CLE_AVANT_CHANGEMENT, CLE_PERMISSIONS, CLE_PUBLIC } from './decorateurs.js';

/**
 * Garde globale : toute route exige une session valide, sauf celles marquées @Public().
 * Les droits sont relus en base à chaque requête : un compte désactivé, un droit retiré
 * ou un mot de passe changé prennent effet immédiatement.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const cibles = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(CLE_PUBLIC, cibles)) return true;

    const req = ctx.switchToHttp().getRequest<Request>();
    const id = req.session?.utilisateurId;
    const charge = id ? await this.auth.chargerSession(id) : null;

    // Session d'un compte supprimé, désactivé, ou dont le mot de passe a changé depuis
    if (!charge || charge.versionSession !== (req.session.versionSession ?? 0)) {
      if (id) await new Promise<void>((ok) => req.session.destroy(() => ok()));
      throw new UnauthorizedException('Session expirée. Veuillez vous reconnecter.');
    }

    const utilisateur = charge.utilisateur;
    req.utilisateur = utilisateur;

    if (utilisateur.doitChangerMotDePasse && !this.reflector.getAllAndOverride<boolean>(CLE_AVANT_CHANGEMENT, cibles)) {
      throw new ForbiddenException('Vous devez d’abord changer votre mot de passe.');
    }

    const requises = this.reflector.getAllAndOverride<string[]>(CLE_PERMISSIONS, cibles) ?? [];
    if (!requises.every((p) => utilisateur.permissions.includes(p))) {
      throw new ForbiddenException("Vous n'avez pas les droits nécessaires pour cette action.");
    }

    return true;
  }
}
