import { Controller, Get, Param, ParseIntPipe, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuditService } from '../audit/audit.service.js';
import { Permission, Utilisateur } from '../auth/decorateurs.js';
import type { UtilisateurConnecte } from '../auth/utilisateur-connecte.js';
import { JournalDto } from './journal.dto.js';
import { JournalService } from './journal.service.js';

const ROLES: Record<string, string> = { admin: 'Administrateur', responsable_admin: 'Responsable admin', responsable: 'Responsable' };

/** Cellule CSV : guillemets doublés ; neutralise les formules (=, +, -, @) pour Excel */
function cellule(v: unknown): string {
  let s = v === null || v === undefined ? '' : typeof v === 'string' ? v : JSON.stringify(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

@Controller('journal')
export class JournalController {
  constructor(
    private readonly journal: JournalService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @Permission('journal.voir')
  lister(@Query() f: JournalDto) {
    return this.journal.lister(f);
  }

  /** Export CSV (séparateur « ; » et BOM UTF-8 : s'ouvre directement dans Excel en français) */
  @Get('export')
  @Permission('journal.voir')
  async exporter(@Utilisateur() u: UtilisateurConnecte, @Query() f: JournalDto, @Req() req: Request, @Res() res: Response) {
    const lignes = await this.journal.tout(f);

    const entete = ['Date et heure (UTC)', 'Utilisateur', 'Nom', 'Rôle', 'Catégorie', 'Action', 'Code action', 'Entité', 'N° entité', 'Détails', 'Adresse IP', 'Navigateur'];
    const corps = lignes.map((l) =>
      [
        l.horodatage.replace('T', ' ').slice(0, 19),
        l.utilisateur?.identifiant ?? '',
        l.utilisateur?.nomComplet ?? '',
        l.utilisateur ? ROLES[l.utilisateur.role] ?? l.utilisateur.role : '',
        l.categorie,
        l.libelle,
        l.action,
        l.entite ?? '',
        l.entiteId ?? '',
        l.details ?? '',
        l.ip ?? '',
        l.userAgent ?? '',
      ].map(cellule).join(';'),
    );
    const csv = `﻿${[entete.map(cellule).join(';'), ...corps].join('\r\n')}\r\n`;

    // L'export du journal est lui-même tracé
    await this.audit.journaliser({
      action: 'journal.exporter',
      utilisateurId: u.id,
      entite: 'journal',
      details: { lignes: lignes.length, filtres: { ...f, page: undefined, taille: undefined } },
      req,
    });

    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="Journal_audit_${new Date().toISOString().slice(0, 10)}.csv"`,
      'Cache-Control': 'no-store',
    });
    res.send(csv);
  }

  @Get(':id')
  @Permission('journal.voir')
  entree(@Param('id', ParseIntPipe) id: number) {
    return this.journal.entree(id);
  }
}
