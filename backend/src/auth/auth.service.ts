import { Injectable, UnauthorizedException } from '@nestjs/common';
import argon2 from 'argon2';
import type { Request } from 'express';
import { AuditService } from '../audit/audit.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UtilisateurConnecte } from './utilisateur-connecte.js';

const MAX_TENTATIVES = 5;
const DUREE_BLOCAGE_MS = 15 * 60 * 1000;
const MESSAGE_ECHEC = 'Identifiant ou mot de passe incorrect.';

@Injectable()
export class AuthService {
  /** Hash factice : vérifié quand l'identifiant n'existe pas, pour ne pas révéler son existence par le temps de réponse. */
  private hashFactice?: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  static hacher(motDePasse: string): Promise<string> {
    return argon2.hash(motDePasse, { type: argon2.argon2id });
  }

  async verifierIdentifiants(identifiant: string, motDePasse: string, req: Request): Promise<number> {
    const u = await this.prisma.utilisateur.findUnique({ where: { identifiant } });

    if (!u) {
      this.hashFactice ??= AuthService.hacher('mot-de-passe-factice');
      await argon2.verify(await this.hashFactice, motDePasse);
      await this.audit.journaliser({ action: 'connexion.echec', details: { identifiant }, req });
      throw new UnauthorizedException(MESSAGE_ECHEC);
    }

    if (u.bloqueJusqua && u.bloqueJusqua > new Date()) {
      await this.audit.journaliser({ action: 'connexion.bloquee', utilisateurId: u.id, req });
      throw new UnauthorizedException(
        'Compte temporairement bloqué après plusieurs échecs. Réessayez dans 15 minutes.',
      );
    }

    const valide = await argon2.verify(u.motDePasse, motDePasse);

    if (!valide || !u.actif) {
      const tentatives = u.tentativesEchouees + 1;
      await this.prisma.utilisateur.update({
        where: { id: u.id },
        data: {
          tentativesEchouees: tentatives >= MAX_TENTATIVES ? 0 : tentatives,
          bloqueJusqua: tentatives >= MAX_TENTATIVES ? new Date(Date.now() + DUREE_BLOCAGE_MS) : null,
        },
      });
      await this.audit.journaliser({
        action: 'connexion.echec',
        utilisateurId: u.id,
        details: { tentatives, compteInactif: !u.actif },
        req,
      });
      throw new UnauthorizedException(MESSAGE_ECHEC);
    }

    await this.prisma.utilisateur.update({
      where: { id: u.id },
      data: { tentativesEchouees: 0, bloqueJusqua: null, derniereConnexionLe: new Date() },
    });
    await this.audit.journaliser({ action: 'connexion.reussie', utilisateurId: u.id, req });

    return u.id;
  }

  /** Recharge l'utilisateur et ses droits. Retourne null si le compte n'existe plus ou est désactivé. */
  async charger(id: number): Promise<UtilisateurConnecte | null> {
    const u = await this.prisma.utilisateur.findUnique({
      where: { id },
      include: {
        role: { include: { permissions: { include: { permission: true } } } },
        permissions: { include: { permission: true } },
      },
    });

    if (!u || !u.actif) return null;

    const permissions =
      u.role.code === 'admin'
        ? (await this.prisma.permission.findMany({ select: { code: true } })).map((p) => p.code)
        : [
            ...new Set([
              ...u.role.permissions.map((rp) => rp.permission.code),
              ...u.permissions.map((up) => up.permission.code),
            ]),
          ];

    return {
      id: u.id,
      identifiant: u.identifiant,
      nomComplet: u.nomComplet,
      role: u.role.code,
      // Seul le rôle "responsable" est limité à sa juridiction
      juridictionId: u.role.code === 'responsable' ? u.juridictionId : null,
      permissions: permissions.sort(),
    };
  }
}
