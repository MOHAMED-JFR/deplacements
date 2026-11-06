import { Injectable, Logger } from '@nestjs/common';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service.js';

export interface EntreeJournal {
  action: string; // ex : connexion.reussie, om.enregistrer, bareme.modifier
  utilisateurId?: number | null;
  entite?: string;
  entiteId?: number;
  details?: Record<string, unknown>;
  req?: Request;
}

/** Journal d'audit en ajout seul (aucune méthode de modification ou de suppression). */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async journaliser(e: EntreeJournal): Promise<void> {
    try {
      await this.prisma.journalAudit.create({
        data: {
          action: e.action,
          utilisateurId: e.utilisateurId ?? null,
          entite: e.entite,
          entiteId: e.entiteId,
          details: e.details as object | undefined,
          ip: e.req?.ip?.slice(0, 45),
          userAgent: e.req?.get('user-agent')?.slice(0, 255),
        },
      });
    } catch (err) {
      // Une erreur du journal ne doit jamais bloquer l'action, mais elle est tracée.
      this.logger.error(`Échec d'écriture du journal (${e.action})`, err as Error);
    }
  }
}
