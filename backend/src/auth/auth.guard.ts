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
import { CLE_PERMISSIONS, CLE_PUBLIC } from './decorateurs.js';

/**
 * Garde globale : toute route exige une session valide, sauf celles marquées @Public().
 * Les droits sont relus en base à chaque requête : un compte désactivé ou un droit retiré
 * prend effet immédiatement.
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
    const utilisateur = id ? await this.auth.charger(id) : null;

    if (!utilisateur) {
      if (id) req.session.destroy(() => undefined);
      throw new UnauthorizedException('Session expirée. Veuillez vous reconnecter.');
    }

    req.utilisateur = utilisateur;

    const requises = this.reflector.getAllAndOverride<string[]>(CLE_PERMISSIONS, cibles) ?? [];
    if (!requises.every((p) => utilisateur.permissions.includes(p))) {
      throw new ForbiddenException("Vous n'avez pas les droits nécessaires pour cette action.");
    }

    return true;
  }
}
