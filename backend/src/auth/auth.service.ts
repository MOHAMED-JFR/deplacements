import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import argon2 from 'argon2';
import type { Request } from 'express';
import { AuditService } from '../audit/audit.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { verifierPolitique } from './politique-mot-de-passe.js';
import type { UtilisateurConnecte } from './utilisateur-connecte.js';

import { apresEchec, EchecsInconnus, messageBlocage, messageEchec } from './blocage.js';

@Injectable()
export class AuthService {
  /** Hash factice : vérifié quand l'identifiant n'existe pas, pour ne pas révéler son existence par le temps de réponse. */
  private hashFactice?: Promise<string>;
  /** Échecs sur des identifiants inconnus (mêmes règles de blocage que les comptes) */
  private readonly inconnus = new EchecsInconnus();

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  static hacher(motDePasse: string): Promise<string> {
    return argon2.hash(motDePasse, { type: argon2.argon2id });
  }

  /**
   * Vérifie l'identifiant et le mot de passe. Un identifiant inconnu suit exactement les mêmes règles
   * (avertissements, blocage, messages) qu'un compte existant : la réponse ne dit pas si le compte existe.
   */
  async verifierIdentifiants(identifiant: string, motDePasse: string, req: Request): Promise<{ id: number; versionSession: number }> {
    const u = await this.prisma.utilisateur.findUnique({ where: { identifiant } });

    if (!u) {
      const bloque = this.inconnus.bloque(identifiant);
      if (bloque) {
        await this.audit.journaliser({ action: 'connexion.bloquee', details: { identifiant }, req });
        throw new UnauthorizedException(messageBlocage(bloque));
      }
      this.hashFactice ??= AuthService.hacher('mot-de-passe-factice');
      await argon2.verify(await this.hashFactice, motDePasse);
      const r = this.inconnus.echec(identifiant);
      await this.audit.journaliser({ action: 'connexion.echec', details: { identifiant, tentatives: r.tentatives }, req });
      throw new UnauthorizedException(r.bloqueJusqua ? messageBlocage(r.bloqueJusqua) : messageEchec(r.tentatives));
    }

    if (u.bloqueJusqua && u.bloqueJusqua > new Date()) {
      await this.audit.journaliser({ action: 'connexion.bloquee', utilisateurId: u.id, req });
      throw new UnauthorizedException(messageBlocage(u.bloqueJusqua));
    }

    const valide = await argon2.verify(u.motDePasse, motDePasse);

    if (!valide || !u.actif) {
      // Un blocage terminé repart de zéro (le compteur a été remis à 0 au moment du blocage)
      const r = apresEchec(u.tentativesEchouees);
      await this.prisma.utilisateur.update({
        where: { id: u.id },
        data: { tentativesEchouees: r.bloqueJusqua ? 0 : r.tentatives, bloqueJusqua: r.bloqueJusqua },
      });
      await this.audit.journaliser({
        action: 'connexion.echec',
        utilisateurId: u.id,
        details: { tentatives: r.tentatives, compteInactif: !u.actif },
        req,
      });
      throw new UnauthorizedException(r.bloqueJusqua ? messageBlocage(r.bloqueJusqua) : messageEchec(r.tentatives));
    }

    await this.prisma.utilisateur.update({
      where: { id: u.id },
      data: { tentativesEchouees: 0, bloqueJusqua: null, derniereConnexionLe: new Date() },
    });
    await this.audit.journaliser({ action: 'connexion.reussie', utilisateurId: u.id, req });

    return { id: u.id, versionSession: u.versionSession };
  }

  /** Mot de passe redemandé à une personne déjà connectée, avant une action très sensible */
  async motDePasseCorrect(id: number, motDePasse: string): Promise<boolean> {
    const u = await this.prisma.utilisateur.findUniqueOrThrow({ where: { id }, select: { motDePasse: true } });
    return argon2.verify(u.motDePasse, motDePasse);
  }

  async charger(id: number): Promise<UtilisateurConnecte | null> {
    return (await this.chargerSession(id))?.utilisateur ?? null;
  }

  /** Recharge l'utilisateur, ses droits et la version de ses sessions. null si le compte n'existe plus ou est désactivé. */
  async chargerSession(id: number): Promise<{ utilisateur: UtilisateurConnecte; versionSession: number } | null> {
    const u = await this.prisma.utilisateur.findUnique({
      where: { id },
      include: {
        role: { include: { permissions: { include: { permission: true } } } },
        permissions: { include: { permission: true } },
        perimetreServices: { select: { nomService: true } },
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
      versionSession: u.versionSession,
      utilisateur: {
        id: u.id,
        identifiant: u.identifiant,
        nomComplet: u.nomComplet,
        role: u.role.code,
        // Seul le rôle "responsable" peut être limité à une juridiction (aucune = toutes)
        juridictionId: u.role.code === 'responsable' ? u.juridictionId : null,
        // … et, si l'administrateur l'a précisé, aux chambres / sections portant ces noms
        servicesNoms: u.role.code === 'responsable' && u.perimetreServices.length ? u.perimetreServices.map((s) => s.nomService).sort() : null,
        permissions: permissions.sort(),
        doitChangerMotDePasse: u.doitChangerMotDePasse,
      },
    };
  }

  /**
   * Changement de son propre mot de passe. Les autres sessions du compte sont déconnectées
   * (la nouvelle version de session est renvoyée pour garder la session en cours).
   */
  async changerMotDePasse(id: number, actuel: string, nouveau: string, req: Request): Promise<number> {
    const u = await this.prisma.utilisateur.findUniqueOrThrow({ where: { id } });

    if (!(await argon2.verify(u.motDePasse, actuel))) {
      await this.audit.journaliser({ action: 'mot_de_passe.echec', utilisateurId: id, req });
      throw new BadRequestException('Mot de passe actuel incorrect.');
    }
    const refus = verifierPolitique(nouveau, u.identifiant);
    if (refus) throw new BadRequestException(refus);
    if (await argon2.verify(u.motDePasse, nouveau)) {
      throw new BadRequestException("Le nouveau mot de passe doit être différent de l'ancien.");
    }

    const maj = await this.prisma.utilisateur.update({
      where: { id },
      data: {
        motDePasse: await AuthService.hacher(nouveau),
        doitChangerMotDePasse: false,
        versionSession: { increment: 1 },
      },
    });
    await this.audit.journaliser({ action: 'mot_de_passe.changer', utilisateurId: id, req });
    return maj.versionSession;
  }
}
