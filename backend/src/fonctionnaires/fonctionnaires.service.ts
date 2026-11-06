import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Request } from 'express';
import { AuditService } from '../audit/audit.service.js';
import type { UtilisateurConnecte } from '../auth/utilisateur-connecte.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Sens } from '../commun/tri.js';
import type { FonctionnaireDto, ListeFonctionnairesDto, TRIS_FONCTIONNAIRES } from './fonctionnaire.dto.js';

const SELECTION = {
  id: true,
  ppr: true,
  cin: true,
  nom: true,
  prenom: true,
  residence: true,
  situationFamiliale: true,
  rib: true,
  grade: { select: { id: true, libelle: true, corps: true } },
  juridiction: { select: { id: true, code: true, nom: true } },
  service: { select: { id: true, nom: true } },
} satisfies Prisma.FonctionnaireSelect;

/** Champs suivis dans le journal lors d'une modification */
const CHAMPS_SUIVIS = [
  'ppr', 'cin', 'nom', 'prenom', 'gradeId', 'juridictionId', 'serviceId', 'residence', 'situationFamiliale', 'rib',
] as const;

@Injectable()
export class FonctionnairesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Un "responsable" ne voit que sa juridiction ; les autres voient tout. */
  private perimetre(u: UtilisateurConnecte): Prisma.FonctionnaireWhereInput {
    return { deletedAt: null, ...(u.juridictionId ? { juridictionId: u.juridictionId } : {}) };
  }

  async lister(u: UtilisateurConnecte, f: ListeFonctionnairesDto) {
    const recherche = f.q
      ? {
          OR: [
            { nom: { contains: f.q } },
            { prenom: { contains: f.q } },
            { ppr: { contains: f.q } },
            { cin: { contains: f.q } },
            { service: { nom: { contains: f.q } } },
          ],
        }
      : {};

    const where: Prisma.FonctionnaireWhereInput = {
      AND: [
        this.perimetre(u),
        recherche,
        f.corps ? { grade: { corps: f.corps } } : {},
        f.juridictionId ? { juridictionId: f.juridictionId } : {},
      ],
    };

    const [total, elements] = await this.prisma.$transaction([
      this.prisma.fonctionnaire.count({ where }),
      this.prisma.fonctionnaire.findMany({
        where,
        select: SELECTION,
        orderBy: triFonctionnaires(f.tri ?? 'nom', f.sens ?? 'asc'),
        skip: (f.page - 1) * f.taille,
        take: f.taille,
      }),
    ]);

    return { total, page: f.page, taille: f.taille, elements };
  }

  async trouver(u: UtilisateurConnecte, id: number) {
    const f = await this.prisma.fonctionnaire.findFirst({ where: { id, ...this.perimetre(u) }, select: SELECTION });
    // 404 (et non 403) : on ne révèle pas l'existence d'un agent hors périmètre
    if (!f) throw new NotFoundException('Agent introuvable.');
    return f;
  }

  async creer(u: UtilisateurConnecte, dto: FonctionnaireDto, req: Request) {
    await this.verifierJuridiction(u, dto.juridictionId);
    await this.verifierDoublons(dto);

    const data = await this.versDonnees(dto);
    const cree = await this.prisma.fonctionnaire.create({ data, select: SELECTION });

    await this.audit.journaliser({
      action: 'fonctionnaire.creer',
      utilisateurId: u.id,
      entite: 'fonctionnaire',
      entiteId: cree.id,
      details: { ppr: cree.ppr, nom: `${cree.nom} ${cree.prenom}` },
      req,
    });
    return cree;
  }

  async modifier(u: UtilisateurConnecte, id: number, dto: FonctionnaireDto, req: Request) {
    const avant = await this.prisma.fonctionnaire.findFirst({ where: { id, ...this.perimetre(u) } });
    if (!avant) throw new NotFoundException('Agent introuvable.');

    if (dto.gradeId !== avant.gradeId && !u.permissions.includes('fonctionnaires.modifier_grade')) {
      throw new ForbiddenException("Vous n'avez pas le droit de modifier le grade d'un agent.");
    }
    await this.verifierJuridiction(u, dto.juridictionId);
    await this.verifierDoublons(dto, id);

    const data = await this.versDonnees(dto);
    const apres = await this.prisma.fonctionnaire.update({ where: { id }, data, select: SELECTION });

    // Journal : seulement les champs réellement modifiés (avant → après)
    const changements: Record<string, [unknown, unknown]> = {};
    for (const champ of CHAMPS_SUIVIS) {
      if ((avant[champ] ?? null) !== (data[champ] ?? null)) changements[champ] = [avant[champ], data[champ]];
    }
    if (changements.rib) changements.rib = ['(masqué)', '(masqué)'];

    await this.audit.journaliser({
      action: changements.gradeId ? 'fonctionnaire.modifier_grade' : 'fonctionnaire.modifier',
      utilisateurId: u.id,
      entite: 'fonctionnaire',
      entiteId: id,
      details: { ppr: apres.ppr, changements },
      req,
    });
    return apres;
  }

  /** Suppression logique : l'agent disparaît des listes mais reste dans l'historique des ordres de mission. */
  async supprimer(u: UtilisateurConnecte, id: number, req: Request) {
    const f = await this.prisma.fonctionnaire.findFirst({ where: { id, ...this.perimetre(u) } });
    if (!f) throw new NotFoundException('Agent introuvable.');

    await this.prisma.fonctionnaire.update({ where: { id }, data: { deletedAt: new Date(), actif: false } });

    await this.audit.journaliser({
      action: 'fonctionnaire.supprimer',
      utilisateurId: u.id,
      entite: 'fonctionnaire',
      entiteId: id,
      details: { ppr: f.ppr, nom: `${f.nom} ${f.prenom}` },
      req,
    });
  }

  private async verifierJuridiction(u: UtilisateurConnecte, juridictionId: number) {
    if (u.juridictionId && u.juridictionId !== juridictionId) {
      throw new ForbiddenException('Vous ne pouvez gérer que les agents de votre juridiction.');
    }
    const j = await this.prisma.juridiction.findFirst({ where: { id: juridictionId, actif: true } });
    if (!j) throw new NotFoundException('Juridiction introuvable.');
  }

  private async verifierDoublons(dto: FonctionnaireDto, exclureId?: number) {
    const existant = await this.prisma.fonctionnaire.findFirst({
      where: { OR: [{ ppr: dto.ppr }, { cin: dto.cin }], ...(exclureId ? { NOT: { id: exclureId } } : {}) },
      select: { ppr: true, cin: true, nom: true, prenom: true, deletedAt: true },
    });
    if (!existant) return;

    const champ = existant.ppr === dto.ppr ? `le PPR ${dto.ppr}` : `la CIN ${dto.cin}`;
    const archive = existant.deletedAt ? ' (agent supprimé, contactez l’administrateur pour le restaurer)' : '';
    throw new ConflictException(`Un agent existe déjà avec ${champ} : ${existant.nom} ${existant.prenom}${archive}.`);
  }

  /** Convertit le formulaire en données ; crée la chambre/section si elle n'existe pas encore. */
  private async versDonnees(dto: FonctionnaireDto) {
    const grade = await this.prisma.grade.findFirst({ where: { id: dto.gradeId, actif: true } });
    if (!grade) throw new NotFoundException('Grade introuvable.');

    let serviceId: number | null = null;
    if (dto.service) {
      const s = await this.prisma.service.upsert({
        where: { juridictionId_nom: { juridictionId: dto.juridictionId, nom: dto.service } },
        update: {},
        create: { juridictionId: dto.juridictionId, nom: dto.service },
      });
      serviceId = s.id;
    }

    return {
      ppr: dto.ppr,
      cin: dto.cin,
      nom: dto.nom.toUpperCase(),
      prenom: dto.prenom,
      gradeId: dto.gradeId,
      juridictionId: dto.juridictionId,
      serviceId,
      residence: dto.residence ?? null,
      situationFamiliale: dto.situationFamiliale ?? null,
      rib: dto.rib ?? null,
    };
  }
}

/** Ordre de la liste selon la colonne choisie (à égalité : par nom) */
function triFonctionnaires(tri: (typeof TRIS_FONCTIONNAIRES)[number], s: Sens): Prisma.FonctionnaireOrderByWithRelationInput[] {
  const parNom: Prisma.FonctionnaireOrderByWithRelationInput[] = [{ nom: 'asc' }, { prenom: 'asc' }];
  switch (tri) {
    case 'ppr':
      return [{ ppr: s }];
    case 'cin':
      return [{ cin: s }];
    case 'grade':
      return [{ grade: { ordreAffichage: s } }, ...parNom];
    case 'juridiction':
      return [{ juridiction: { code: s } }, ...parNom];
    case 'service':
      return [{ service: { nom: s } }, ...parNom];
    default:
      return [{ nom: s }, { prenom: s }];
  }
}
