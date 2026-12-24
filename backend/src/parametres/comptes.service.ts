import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Request } from 'express';
import { AuditService } from '../audit/audit.service.js';
import { AuthService } from '../auth/auth.service.js';
import { verifierPolitique } from '../auth/politique-mot-de-passe.js';
import type { UtilisateurConnecte } from '../auth/utilisateur-connecte.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CompteDto, NouveauCompteDto } from './parametres.dto.js';
import { memeNom } from '../commun/perimetre.js';

/** Droits réservés à l'administrateur national : jamais accordés à un autre compte. */
const RESERVES_ADMIN = ['baremes.modifier', 'credits.gerer', 'utilisateurs.gerer', 'journal.voir'];

const SELECTION = {
  id: true,
  identifiant: true,
  nomComplet: true,
  actif: true,
  doitChangerMotDePasse: true,
  derniereConnexionLe: true,
  bloqueJusqua: true,
  createdAt: true,
  role: { select: { code: true, libelle: true } },
  juridiction: { select: { id: true, code: true, nom: true } },
  perimetreServices: { select: { nomService: true }, orderBy: { nomService: 'asc' } },
  fonctionnaire: { select: { id: true, nom: true, prenom: true, ppr: true } },
  permissions: { select: { permission: { select: { code: true } } } },
} satisfies Prisma.UtilisateurSelect;

@Injectable()
export class ComptesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async lister() {
    const comptes = await this.prisma.utilisateur.findMany({
      select: SELECTION,
      orderBy: [{ role: { id: 'asc' } }, { nomComplet: 'asc' }],
    });
    return comptes.map(({ permissions, perimetreServices, ...c }) => ({
      ...c,
      servicesNoms: perimetreServices.map((s) => s.nomService),
      permissionsSupplementaires: permissions.map((p) => p.permission.code).sort(),
    }));
  }

  /** Liste des droits et droits par défaut de chaque rôle (pour les cases à cocher) */
  async referentiel() {
    const [permissions, roles] = await Promise.all([
      this.prisma.permission.findMany({ orderBy: { code: 'asc' } }),
      this.prisma.role.findMany({ include: { permissions: { include: { permission: true } } } }),
    ]);
    return {
      permissions: permissions.map((p) => ({ code: p.code, libelle: p.libelle, accordable: !RESERVES_ADMIN.includes(p.code) })),
      roles: roles.map((r) => ({ code: r.code, libelle: r.libelle, permissions: r.permissions.map((rp) => rp.permission.code).sort() })),
    };
  }

  async creer(admin: UtilisateurConnecte, dto: NouveauCompteDto, req: Request) {
    const refus = verifierPolitique(dto.motDePasse, dto.identifiant);
    if (refus) throw new BadRequestException(refus);
    const donnees = await this.verifier(dto);

    if (await this.prisma.utilisateur.findUnique({ where: { identifiant: dto.identifiant } })) {
      throw new ConflictException(`L’identifiant « ${dto.identifiant} » est déjà utilisé.`);
    }

    const cree = await this.prisma.utilisateur.create({
      data: {
        identifiant: dto.identifiant,
        motDePasse: await AuthService.hacher(dto.motDePasse),
        doitChangerMotDePasse: true,
        ...donnees.compte,
        permissions: { create: donnees.permissionIds.map((permissionId) => ({ permissionId })) },
        perimetreServices: { create: donnees.servicesNoms.map((nomService) => ({ nomService })) },
      },
    });

    await this.audit.journaliser({
      action: 'compte.creer',
      utilisateurId: admin.id,
      entite: 'utilisateur',
      entiteId: cree.id,
      details: { identifiant: cree.identifiant, role: dto.role, juridictionId: donnees.compte.juridictionId, servicesNoms: donnees.servicesNoms, permissionsSupplementaires: dto.permissionsSupplementaires },
      req,
    });
    return this.trouver(cree.id);
  }

  async modifier(admin: UtilisateurConnecte, id: number, dto: CompteDto, req: Request) {
    const avant = await this.cible(admin, id);
    const donnees = await this.verifier(dto, id);

    await this.prisma.$transaction([
      this.prisma.utilisateur.update({ where: { id }, data: donnees.compte }),
      this.prisma.utilisateurPermission.deleteMany({ where: { utilisateurId: id } }),
      this.prisma.utilisateurPermission.createMany({ data: donnees.permissionIds.map((permissionId) => ({ utilisateurId: id, permissionId })) }),
      this.prisma.utilisateurPerimetreService.deleteMany({ where: { utilisateurId: id } }),
      this.prisma.utilisateurPerimetreService.createMany({ data: donnees.servicesNoms.map((nomService) => ({ utilisateurId: id, nomService })) }),
    ]);

    await this.audit.journaliser({
      action: 'compte.modifier',
      utilisateurId: admin.id,
      entite: 'utilisateur',
      entiteId: id,
      details: {
        identifiant: avant.identifiant,
        avant: { role: avant.role.code, juridictionId: avant.juridictionId, servicesNoms: avant.perimetreServices.map((s) => s.nomService), permissions: avant.permissions.map((p) => p.permission.code) },
        apres: { role: dto.role, juridictionId: donnees.compte.juridictionId, servicesNoms: donnees.servicesNoms, permissions: dto.permissionsSupplementaires },
      },
      req,
    });
    return this.trouver(id);
  }

  /** Nouveau mot de passe provisoire : à changer à la prochaine connexion ; les sessions ouvertes sont fermées. */
  async reinitialiser(admin: UtilisateurConnecte, id: number, motDePasse: string, req: Request) {
    const c = await this.cible(admin, id);
    const refus = verifierPolitique(motDePasse, c.identifiant);
    if (refus) throw new BadRequestException(refus);

    await this.prisma.utilisateur.update({
      where: { id },
      data: {
        motDePasse: await AuthService.hacher(motDePasse),
        doitChangerMotDePasse: true,
        versionSession: { increment: 1 },
        tentativesEchouees: 0,
        bloqueJusqua: null,
      },
    });
    await this.audit.journaliser({ action: 'compte.reinitialiser_mot_de_passe', utilisateurId: admin.id, entite: 'utilisateur', entiteId: id, details: { identifiant: c.identifiant }, req });
    return this.trouver(id);
  }

  /** Lève le blocage dû aux échecs de connexion, sans changer le mot de passe. */
  async debloquer(admin: UtilisateurConnecte, id: number, req: Request) {
    const c = await this.cible(admin, id);
    await this.prisma.utilisateur.update({ where: { id }, data: { tentativesEchouees: 0, bloqueJusqua: null } });
    await this.audit.journaliser({
      action: 'compte.debloquer',
      utilisateurId: admin.id,
      entite: 'utilisateur',
      entiteId: id,
      details: { identifiant: c.identifiant },
      req,
    });
    return this.trouver(id);
  }

  /** Désactivation (et non suppression) : l'historique et le journal restent liés au compte. */
  async activer(admin: UtilisateurConnecte, id: number, actif: boolean, req: Request) {
    const c = await this.cible(admin, id);
    await this.prisma.utilisateur.update({
      where: { id },
      data: { actif, ...(actif ? {} : { versionSession: { increment: 1 } }) },
    });
    await this.audit.journaliser({
      action: actif ? 'compte.activer' : 'compte.desactiver',
      utilisateurId: admin.id,
      entite: 'utilisateur',
      entiteId: id,
      details: { identifiant: c.identifiant },
      req,
    });
    return this.trouver(id);
  }

  // ───────────── Outils ─────────────

  private async trouver(id: number) {
    return (await this.lister()).find((c) => c.id === id)!;
  }

  /** Le compte administrateur et son propre compte ne se gèrent pas depuis cet écran. */
  private async cible(admin: UtilisateurConnecte, id: number) {
    const c = await this.prisma.utilisateur.findUnique({
      where: { id },
      include: { role: true, permissions: { include: { permission: true } }, perimetreServices: true },
    });
    if (!c) throw new NotFoundException('Compte introuvable.');
    if (c.role.code === 'admin' || c.id === admin.id) {
      throw new ForbiddenException('Le compte administrateur national ne peut pas être modifié ici (utilisez « Mon mot de passe »).');
    }
    return c;
  }

  private async verifier(dto: CompteDto, idCompte?: number) {
    const role = await this.prisma.role.findUniqueOrThrow({ where: { code: dto.role } });

    if (dto.juridictionId && !(await this.prisma.juridiction.findFirst({ where: { id: dto.juridictionId, actif: true } }))) {
      throw new NotFoundException('Juridiction introuvable.');
    }
    if (dto.fonctionnaireId) {
      const deja = await this.prisma.utilisateur.findFirst({ where: { fonctionnaireId: dto.fonctionnaireId, ...(idCompte ? { NOT: { id: idCompte } } : {}) } });
      if (deja) throw new ConflictException(`Cet agent est déjà lié au compte « ${deja.identifiant} ».`);
      if (!(await this.prisma.fonctionnaire.findFirst({ where: { id: dto.fonctionnaireId, deletedAt: null } }))) {
        throw new NotFoundException('Agent introuvable.');
      }
    }

    // Chambres / sections, par leur nom : seulement pour un "responsable" ; chaque nom doit exister
    // dans sa juridiction (ou dans au moins une juridiction s'il n'est rattaché à aucune)
    const servicesNoms: string[] = [];
    if (dto.role === 'responsable') {
      for (const nom of dto.servicesNoms ?? []) {
        const n = nom.trim();
        if (!n || servicesNoms.some((x) => memeNom(x, n))) continue;
        const existe = await this.prisma.service.findFirst({ where: { nom: n, actif: true, ...(dto.juridictionId ? { juridictionId: dto.juridictionId } : {}) } });
        if (!existe) {
          throw new BadRequestException(`Chambre / section inconnue${dto.juridictionId ? ' dans cette juridiction' : ''} : « ${n} ».`);
        }
        servicesNoms.push(existe.nom);
      }
    }

    const codes = [...new Set(dto.permissionsSupplementaires)];
    const interdits = codes.filter((c) => RESERVES_ADMIN.includes(c));
    if (interdits.length) throw new ForbiddenException(`Droits réservés à l'administrateur national : ${interdits.join(', ')}.`);
    const permissions = await this.prisma.permission.findMany({ where: { code: { in: codes } } });
    if (permissions.length !== codes.length) throw new BadRequestException('Droit inconnu dans la liste.');

    return {
      compte: {
        nomComplet: dto.nomComplet,
        roleId: role.id,
        juridictionId: dto.juridictionId ?? null,
        fonctionnaireId: dto.fonctionnaireId ?? null,
      },
      permissionIds: permissions.map((p) => p.id),
      servicesNoms,
    };
  }
}
