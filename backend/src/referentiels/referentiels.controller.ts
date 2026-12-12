import { Controller, Get } from '@nestjs/common';
import { Utilisateur } from '../auth/decorateurs.js';
import type { UtilisateurConnecte } from '../auth/utilisateur-connecte.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Listes de référence pour les formulaires : grades (avec barème en vigueur), juridictions, services. */
@Controller('referentiels')
export class ReferentielsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async lister(@Utilisateur() u: UtilisateurConnecte) {
    const aujourdhui = new Date(new Date().toISOString().slice(0, 10));
    const perimetre = u.juridictionId ? { id: u.juridictionId } : {};

    const [grades, juridictions, services, pays] = await Promise.all([
      this.prisma.grade.findMany({
        where: { actif: true },
        orderBy: { ordreAffichage: 'asc' },
        include: {
          baremes: {
            where: {
              dateDebut: { lte: aujourdhui },
              OR: [{ dateFin: null }, { dateFin: { gte: aujourdhui } }],
            },
            orderBy: { dateDebut: 'desc' },
          },
        },
      }),
      this.prisma.juridiction.findMany({
        where: { actif: true, ...perimetre },
        // Le Siège d'abord (ordre de déclaration de l'enum : siege, crc), puis les CRC par nom
        orderBy: [{ type: 'asc' }, { nom: 'asc' }],
        select: { id: true, code: true, nom: true, ville: true, type: true },
      }),
      this.prisma.service.findMany({
        where: { actif: true, ...(u.juridictionId ? { juridictionId: u.juridictionId } : {}), ...(u.servicesNoms ? { nom: { in: u.servicesNoms } } : {}) },
        orderBy: { nom: 'asc' },
        select: { id: true, juridictionId: true, nom: true },
      }),
      this.prisma.pays.findMany({ orderBy: { nom: 'asc' }, select: { id: true, codeIso: true, nom: true } }),
    ]);

    return {
      grades: grades.map((g) => {
        const bareme = (zone: 'interieur' | 'etranger') => {
          const b = g.baremes.find((x) => x.zone === zone);
          return b ? { mode: b.mode, montant: b.montant.toString() } : null;
        };
        return {
          id: g.id,
          code: g.code,
          libelle: g.libelle,
          corps: g.corps,
          interieur: bareme('interieur'),
          etranger: bareme('etranger'),
        };
      }),
      juridictions,
      services,
      pays,
    };
  }
}
