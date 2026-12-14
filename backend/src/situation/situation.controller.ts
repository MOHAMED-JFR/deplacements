import { Controller, Get, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuditService } from '../audit/audit.service.js';
import { Permission, Utilisateur } from '../auth/decorateurs.js';
import type { UtilisateurConnecte } from '../auth/utilisateur-connecte.js';
import { genererExcel } from './situation-excel.js';
import { SituationColonnesDto, SituationDto } from './situation.dto.js';
import { SituationService } from './situation.service.js';

@Controller('situation')
export class SituationController {
  constructor(
    private readonly service: SituationService,
    private readonly audit: AuditService,
  ) {}

  /** Totaux, regroupements et page du registre détaillé */
  @Get()
  @Permission('situation.voir')
  situation(@Utilisateur() u: UtilisateurConnecte, @Query() f: SituationDto) {
    return this.service.situation(u, f);
  }

  /** Fichier Excel (.xlsx) de la situation filtrée */
  @Get('export')
  @Permission('situation.voir', 'situation.exporter')
  async exporter(
    @Utilisateur() u: UtilisateurConnecte,
    @Query() f: SituationColonnesDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const [situation, lignes] = await Promise.all([this.service.situation(u, f), this.service.lignes(u, f)]);
    const filtres = descriptionFiltres(f);
    const fichier = await genererExcel(situation, lignes, filtres, u.nomComplet, f.colonnes?.split(','));

    await this.audit.journaliser({
      action: 'situation.exporter',
      utilisateurId: u.id,
      entite: 'situation',
      details: { filtres, lignes: lignes.length },
      req,
    });

    const nom = `Situation_indemnites_${f.annee ?? 'toutes'}_${new Date().toISOString().slice(0, 10)}.xlsx`;
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${nom}"`,
      'Cache-Control': 'no-store',
    });
    res.send(fichier);
  }
}

function descriptionFiltres(f: SituationDto): string[] {
  const t: string[] = [];
  if (f.annee) t.push(`Exercice ${f.annee}${f.trimestre ? `, T${f.trimestre}` : ''}`);
  if (f.du || f.au) t.push(`Missions du ${f.du ?? '…'} au ${f.au ?? '…'}`);
  if (f.juridictionId) t.push(`Juridiction n° ${f.juridictionId}`);
  if (f.chambre) t.push(`Chambre / section : ${f.chambre}`);
  if (f.zone) t.push(f.zone === 'interieur' ? 'Intérieur' : 'Étranger');
  if (f.statut) t.push(`Statut : ${f.statut}`);
  if (f.corps) t.push(f.corps === 'magistrat' ? 'Magistrats' : 'Fonctionnaires');
  if (f.fonctionnaireId) t.push(`Agent n° ${f.fonctionnaireId}`);
  if (f.q) t.push(`Recherche : « ${f.q} »`);
  return t;
}
