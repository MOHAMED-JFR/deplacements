import { BadRequestException, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AuditService } from '../audit/audit.service.js';
import type { UtilisateurConnecte } from '../auth/utilisateur-connecte.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { NouveauBaremeDto } from './parametres.dto.js';

const jour = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Barème historisé : une modification ne remplace jamais un montant.
 * Elle ferme la ligne en cours (date de fin = veille de la date d'effet) et en ouvre une nouvelle.
 * Les ordres déjà enregistrés gardent leurs montants ; les nouveaux utilisent le barème
 * en vigueur à la date de départ de la mission.
 */
@Injectable()
export class BaremesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async lister() {
    const grades = await this.prisma.grade.findMany({
      orderBy: { ordreAffichage: 'asc' },
      include: { baremes: { orderBy: [{ zone: 'asc' }, { dateDebut: 'desc' }] } },
    });

    return grades.map((g) => {
      const historique = g.baremes.map((b) => ({
        zone: b.zone,
        mode: b.mode,
        montant: b.montant.toFixed(2),
        dateDebut: jour(b.dateDebut),
        dateFin: b.dateFin ? jour(b.dateFin) : null,
        referenceTexte: b.referenceTexte,
      }));
      // Ligne ouverte (sans date de fin) = dernier barème connu, éventuellement à venir
      const courant = (zone: 'interieur' | 'etranger') => historique.find((h) => h.zone === zone && h.dateFin === null) ?? null;
      return {
        id: g.id,
        code: g.code,
        libelle: g.libelle,
        corps: g.corps,
        interieur: courant('interieur'),
        etranger: courant('etranger'),
        historique,
      };
    });
  }

  async modifier(u: UtilisateurConnecte, dto: NouveauBaremeDto, req: Request) {
    const effet = new Date(`${dto.dateEffet}T00:00:00Z`);
    if (Number.isNaN(effet.getTime())) throw new BadRequestException("Date d'effet invalide.");
    const veille = new Date(effet.getTime() - 86_400_000);

    const changements = await this.prisma.$transaction(async (tx) => {
      const faits: { grade: string; zone: string; ancien: string; nouveau: string }[] = [];

      for (const m of dto.modifications) {
        const actuel = await tx.bareme.findFirst({
          where: { gradeId: m.gradeId, zone: m.zone, dateFin: null },
          include: { grade: true },
        });
        if (!actuel) throw new BadRequestException(`Aucun barème en cours pour le grade n° ${m.gradeId} (${m.zone}).`);
        if (Number(actuel.montant) === Number(m.montant)) continue;
        if (effet <= actuel.dateDebut) {
          throw new BadRequestException(
            `« ${actuel.grade.libelle} » (${m.zone === 'interieur' ? 'intérieur' : 'étranger'}) : la date d'effet doit être postérieure au ${jour(actuel.dateDebut).split('-').reverse().join('/')}, date du barème actuel.`,
          );
        }

        await tx.bareme.update({ where: { id: actuel.id }, data: { dateFin: veille } });
        await tx.bareme.create({
          data: {
            gradeId: m.gradeId,
            zone: m.zone,
            mode: actuel.mode,
            montant: m.montant,
            dateDebut: effet,
            referenceTexte: dto.referenceTexte ?? null,
          },
        });
        faits.push({ grade: actuel.grade.code, zone: m.zone, ancien: actuel.montant.toFixed(2), nouveau: Number(m.montant).toFixed(2) });
      }

      if (faits.length === 0) throw new BadRequestException('Aucun montant n’a changé.');
      return faits;
    });

    await this.audit.journaliser({
      action: 'bareme.modifier',
      utilisateurId: u.id,
      entite: 'bareme',
      details: { dateEffet: dto.dateEffet, referenceTexte: dto.referenceTexte ?? null, changements },
      req,
    });
    return { changements: changements.length, baremes: await this.lister() };
  }
}
