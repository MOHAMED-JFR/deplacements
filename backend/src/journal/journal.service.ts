import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { actionsDe, CATEGORIES, decrire, EVENEMENTS, type Categorie } from './evenements.js';
import type { JournalDto } from './journal.dto.js';

const INCLUSION = {
  utilisateur: { select: { identifiant: true, nomComplet: true, role: { select: { code: true } } } },
} satisfies Prisma.JournalAuditInclude;

type Entree = Prisma.JournalAuditGetPayload<{ include: typeof INCLUSION }>;

/** Lecture seule : aucune méthode de modification ou de suppression du journal n'existe. */
@Injectable()
export class JournalService {
  constructor(private readonly prisma: PrismaService) {}

  /** Filtres communs ; `sansCategorie` sert aux compteurs (qui montrent toutes les catégories). */
  private filtre(f: JournalDto, sansCategorie = false): Prisma.JournalAuditWhereInput {
    const et: Prisma.JournalAuditWhereInput[] = [];
    if (f.categorie && !sansCategorie) et.push({ action: { in: actionsDe(f.categorie) } });
    if (f.action) et.push({ action: f.action });
    if (f.entite) et.push({ entite: f.entite });
    if (f.role === 'aucun') et.push({ utilisateurId: null });
    else if (f.role) et.push({ utilisateur: { role: { code: f.role } } });
    if (f.du || f.au) {
      et.push({
        createdAt: {
          ...(f.du ? { gte: new Date(`${f.du}T00:00:00Z`) } : {}),
          ...(f.au ? { lt: new Date(new Date(`${f.au}T00:00:00Z`).getTime() + 86_400_000) } : {}),
        },
      });
    }
    if (f.q) {
      et.push({
        OR: [
          { action: { contains: f.q } },
          { ip: { contains: f.q } },
          { utilisateur: { identifiant: { contains: f.q } } },
          { utilisateur: { nomComplet: { contains: f.q } } },
          { details: { path: '$.numero', string_contains: f.q } },
          { details: { path: '$.identifiant', string_contains: f.q } },
          { details: { path: '$.ppr', string_contains: f.q } },
          { details: { path: '$.nom', string_contains: f.q } },
          // Recherche d'actions par leur libellé français (ex : « visa », « grade »)
          {
            action: {
              in: Object.keys(EVENEMENTS).filter((a) => EVENEMENTS[a].libelle.toLowerCase().includes(f.q!.toLowerCase())),
            },
          },
        ],
      });
    }
    return { AND: et };
  }

  async lister(f: JournalDto) {
    const where = this.filtre(f);
    const [total, entrees, parAction] = await Promise.all([
      this.prisma.journalAudit.count({ where }),
      this.prisma.journalAudit.findMany({
        where,
        include: INCLUSION,
        orderBy: triJournal(f),
        skip: (f.page - 1) * f.taille,
        take: f.taille,
      }),
      this.prisma.journalAudit.groupBy({ by: ['action'], where: this.filtre(f, true), _count: { _all: true } }),
    ]);

    const compteurs = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Categorie, number>;
    for (const g of parAction) compteurs[decrire(g.action).categorie] += g._count._all;

    return {
      total,
      page: f.page,
      taille: f.taille,
      compteurs: { ...compteurs, tous: Object.values(compteurs).reduce((s, n) => s + n, 0) },
      elements: await this.serialiser(entrees),
    };
  }

  /** Toutes les entrées filtrées, pour l'export (plafonné pour rester raisonnable) */
  async tout(f: JournalDto) {
    const entrees = await this.prisma.journalAudit.findMany({
      where: this.filtre(f),
      include: INCLUSION,
      orderBy: triJournal(f),
      take: 100_000,
    });
    return this.serialiser(entrees);
  }

  /** Un seul événement (fiche imprimée) */
  async entree(id: number) {
    const e = await this.prisma.journalAudit.findUnique({ where: { id }, include: INCLUSION });
    if (!e) throw new NotFoundException('Événement introuvable.');
    return (await this.serialiser([e]))[0];
  }

  private async serialiser(entrees: Entree[]) {
    // Lien vers l'ordre de mission concerné (les URL utilisent l'identifiant non devinable)
    const idsOrdres = entrees.filter((e) => e.entite === 'ordre_mission' && e.entiteId).map((e) => e.entiteId!);
    const ordres = idsOrdres.length
      ? await this.prisma.ordreMission.findMany({ where: { id: { in: idsOrdres }, deletedAt: null }, select: { id: true, uid: true } })
      : [];
    const uidParId = new Map(ordres.map((o) => [o.id, o.uid]));

    return entrees.map((e) => {
      const { libelle, categorie } = decrire(e.action);
      return {
        id: e.id,
        horodatage: e.createdAt.toISOString(),
        action: e.action,
        libelle,
        categorie,
        entite: e.entite,
        entiteId: e.entiteId,
        lienOrdre: e.entite === 'ordre_mission' && e.entiteId ? (uidParId.get(e.entiteId) ?? null) : null,
        details: e.details as Record<string, unknown> | null,
        ip: e.ip,
        userAgent: e.userAgent,
        utilisateur: e.utilisateur
          ? { identifiant: e.utilisateur.identifiant, nomComplet: e.utilisateur.nomComplet, role: e.utilisateur.role.code }
          : null,
      };
    });
  }
}

/** Ordre du journal selon la colonne choisie (par défaut : le plus récent d'abord) */
function triJournal(f: JournalDto): Prisma.JournalAuditOrderByWithRelationInput[] {
  const s = f.sens ?? 'desc';
  switch (f.tri) {
    case 'utilisateur':
      return [{ utilisateur: { identifiant: s } }, { id: 'desc' }];
    case 'action':
      return [{ action: s }, { id: 'desc' }];
    case 'ip':
      return [{ ip: s }, { id: 'desc' }];
    default:
      return [{ createdAt: s }, { id: s }];
  }
}
