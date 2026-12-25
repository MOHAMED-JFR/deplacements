import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Request } from 'express';
import { AuditService } from '../audit/audit.service.js';
import { AuthService } from '../auth/auth.service.js';
import type { UtilisateurConnecte } from '../auth/utilisateur-connecte.js';
import { Prisma } from '../generated/prisma/client.js';
import { enCentimes, enDirhams } from '../indemnites/montants.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { MouvementDto, OuvertureDto } from './credits.dto.js';

type Tx = Prisma.TransactionClient;
type Zone = 'interieur' | 'etranger';
const ZONES: Zone[] = ['interieur', 'etranger'];
const NOM_ZONE: Record<Zone, string> = { interieur: 'intérieures', etranger: 'étrangères' };

/**
 * Isolation à utiliser pour toute transaction qui contrôle ou modifie un crédit : après l'attente du verrou de l'exercice,
 * les totaux relus tiennent compte des ordres enregistrés entre-temps (sinon MySQL garderait l'image du début de la transaction).
 */
export const ISOLATION_CREDIT = { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted } as const;

/** Montants avec signe : "-1234.50" */
const versCentimes = (m: string) => (m.startsWith('-') ? -enCentimes(m.slice(1)) : enCentimes(m));
const versDirhams = (c: number) => (c < 0 ? `-${enDirhams(-c)}` : enDirhams(c));
/** "1 234,50 DH" pour les messages */
const lisible = (c: number) => `${(c / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DH`;

/**
 * Crédits annuels des indemnités, pour toute la Cour : un crédit intérieur et un crédit étranger par exercice.
 *
 * - Un ordre consomme le crédit de l'année de sa date, à l'enregistrement (montant net, frais annexes compris).
 *   Un brouillon ne consomme rien ; un ordre supprimé libère son montant.
 * - Le disponible n'est jamais stocké : il est recalculé à partir des mouvements de crédit et des ordres.
 * - Tant qu'aucun exercice n'est ouvert, rien n'est limité. Ensuite, l'exercice d'une année à partir du premier ouvert
 *   doit être ouvert avant d'y enregistrer un ordre.
 */
@Injectable()
export class CreditsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
  ) {}

  // ───────────── Lecture ─────────────

  /** Crédit, engagé, réglé et disponible de chaque régime, en centimes */
  private async soldes(annee: number, tx: Tx = this.prisma) {
    const [credits, ordres] = await Promise.all([
      tx.creditMouvement.groupBy({ by: ['zone'], where: { annee }, _sum: { montant: true } }),
      tx.ordreMission.groupBy({
        by: ['zone', 'statut'],
        where: { annee, deletedAt: null, statut: { not: 'brouillon' } },
        _sum: { totalNet: true },
      }),
    ]);
    const solde = (zone: Zone) => {
      const credit = versCentimes(credits.find((c) => c.zone === zone)?._sum.montant?.toFixed(2) ?? '0');
      let engage = 0;
      let regle = 0;
      for (const o of ordres.filter((x) => x.zone === zone)) {
        const net = enCentimes(o._sum.totalNet?.toFixed(2) ?? '0');
        if (o.statut === 'regle') regle += net;
        else engage += net;
      }
      return { credit, engage, regle, disponible: credit - engage - regle };
    };
    return { interieur: solde('interieur'), etranger: solde('etranger') };
  }

  private async soldesLisibles(annee: number) {
    const s = await this.soldes(annee);
    const sortie = (z: Zone) => ({
      credit: versDirhams(s[z].credit),
      engage: versDirhams(s[z].engage),
      regle: versDirhams(s[z].regle),
      disponible: versDirhams(s[z].disponible),
    });
    return { interieur: sortie('interieur'), etranger: sortie('etranger') };
  }

  /** L'exercice est-il soumis à un crédit ? (à partir du premier exercice ouvert) */
  private async controle(annee: number, tx: Tx = this.prisma): Promise<boolean> {
    return (await tx.exercice.findFirst({ where: { annee: { lte: annee } }, select: { annee: true } })) !== null;
  }

  /** Tous les exercices avec leurs mouvements, du plus récent au plus ancien (administrateur) */
  async lister() {
    const exercices = await this.prisma.exercice.findMany({
      orderBy: { annee: 'desc' },
      include: {
        cloturePar: { select: { nomComplet: true } },
        mouvements: { orderBy: { id: 'desc' }, include: { creePar: { select: { nomComplet: true } } } },
      },
    });
    return Promise.all(
      exercices.map(async (e) => ({
        annee: e.annee,
        nom: e.nom,
        clotureLe: e.clotureLe?.toISOString() ?? null,
        cloturePar: e.cloturePar?.nomComplet ?? null,
        nonRegles: await this.prisma.ordreMission.count({ where: { annee: e.annee, deletedAt: null, statut: { in: ['enregistre', 'vise'] } } }),
        soldes: await this.soldesLisibles(e.annee),
        mouvements: e.mouvements.map((m) => ({
          id: m.id, zone: m.zone, montant: m.montant.toFixed(2), motif: m.motif, par: m.creePar.nomComplet, le: m.createdAt.toISOString(),
        })),
      })),
    );
  }

  /** Crédits d'un exercice pour la page Situation ; null si aucun crédit, ou pour un compte limité (chiffres de toute la Cour) */
  async situation(u: UtilisateurConnecte, annee: number) {
    if (u.juridictionId || u.servicesNoms) return { exercice: null };
    const e = await this.prisma.exercice.findUnique({ where: { annee } });
    return { exercice: e && { annee, nom: e.nom, clotureLe: e.clotureLe?.toISOString() ?? null, soldes: await this.soldesLisibles(annee) } };
  }

  /** Crédit restant pour le formulaire d'un ordre */
  async disponible(annee: number, zone: Zone) {
    const e = await this.prisma.exercice.findUnique({ where: { annee } });
    if (!e) return { etat: (await this.controle(annee)) ? 'non_ouvert' : 'sans_limite', disponible: null };
    return { etat: e.clotureLe ? 'cloture' : 'ouvert', disponible: versDirhams((await this.soldes(annee))[zone].disponible) };
  }

  // ───────────── Contrôle des ordres ─────────────

  /** Aucun nouvel ordre (même brouillon) sur un exercice clôturé */
  async refuserSiCloture(annee: number) {
    const e = await this.prisma.exercice.findUnique({ where: { annee }, select: { clotureLe: true } });
    if (e?.clotureLe) throw new ConflictException(`L’exercice ${annee} est clôturé : aucun ordre ne peut plus y être créé.`);
  }

  /**
   * Refuse l'enregistrement d'un ordre qui dépasse le crédit disponible. À appeler dans la transaction d'enregistrement
   * (isolation ISOLATION_CREDIT) : l'exercice reste verrouillé jusqu'à la fin, deux ordres simultanés passent l'un après l'autre.
   */
  async exiger(tx: Tx, annee: number, zone: Zone, montantNet: string) {
    if (!(await this.controle(annee, tx))) return;
    const e = await this.verrouiller(tx, annee);
    if (!e) {
      throw new ConflictException(`Aucun crédit n’est ouvert pour l’exercice ${annee}. L’administrateur doit d’abord l’ouvrir ; l’ordre peut rester en brouillon.`);
    }
    if (e.cloture) throw new ConflictException(`L’exercice ${annee} est clôturé : aucun ordre ne peut plus y être enregistré.`);

    const { disponible } = (await this.soldes(annee, tx))[zone];
    const demande = enCentimes(montantNet);
    if (demande > disponible) {
      throw new ConflictException(
        `Crédit insuffisant pour les indemnités ${NOM_ZONE[zone]} ${annee} : cet ordre demande ${lisible(demande)}, il reste ${lisible(Math.max(0, disponible))} ` +
          `(manque ${lisible(demande - Math.max(0, disponible))}). L’ordre peut rester en brouillon.`,
      );
    }
  }

  /** Verrouille l'exercice jusqu'à la fin de la transaction ; null s'il n'existe pas */
  private async verrouiller(tx: Tx, annee: number): Promise<{ cloture: boolean } | null> {
    const [e] = await tx.$queryRaw<{ cloture_le: Date | null }[]>`SELECT cloture_le FROM exercices WHERE annee = ${annee} FOR UPDATE`;
    return e ? { cloture: e.cloture_le !== null } : null;
  }

  // ───────────── Gestion (administrateur) ─────────────

  async ouvrir(u: UtilisateurConnecte, dto: OuvertureDto, req: Request) {
    const motif = dto.reference ? `Ouverture de l’exercice — ${dto.reference}` : 'Ouverture de l’exercice';
    await this.prisma.$transaction(async (tx) => {
      if (await tx.exercice.findUnique({ where: { annee: dto.annee } })) throw new ConflictException(`L’exercice ${dto.annee} est déjà ouvert.`);
      const s = await this.soldes(dto.annee, tx);
      for (const z of ZONES) {
        const deja = s[z].engage + s[z].regle;
        if (enCentimes(dto[z]) < deja) {
          throw new BadRequestException(`Le crédit des indemnités ${NOM_ZONE[z]} doit couvrir les ordres déjà enregistrés en ${dto.annee} : ${lisible(deja)} au moins.`);
        }
      }
      await tx.exercice.create({ data: { annee: dto.annee, creeParId: u.id } });
      await tx.creditMouvement.createMany({ data: ZONES.map((zone) => ({ annee: dto.annee, zone, montant: dto[zone], motif, creeParId: u.id })) });
    }, ISOLATION_CREDIT);
    await this.tracer('exercice.ouvrir', u, dto.annee, { interieur: dto.interieur, etranger: dto.etranger, referenceTexte: dto.reference ?? null }, req);
    return this.lister();
  }

  /** Nom affiché d'un exercice, même clôturé. L'année et les montants ne changent pas. */
  async renommer(u: UtilisateurConnecte, annee: number, nom: string | null, req: Request) {
    const e = await this.prisma.exercice.findUnique({ where: { annee }, select: { nom: true } });
    if (!e) throw new NotFoundException(`L’exercice ${annee} n’est pas ouvert.`);
    if (e.nom !== nom) {
      await this.prisma.exercice.update({ where: { annee }, data: { nom } });
      await this.tracer('exercice.renommer', u, annee, { ancienNom: e.nom, nouveauNom: nom }, req);
    }
    return this.lister();
  }

  /** Clôture, réouverture et modification d'un crédit : l'administrateur confirme avec son mot de passe */
  private async verifierMotDePasse(u: UtilisateurConnecte, annee: number, motDePasse: string, operation: string, req: Request) {
    if (await this.auth.motDePasseCorrect(u.id, motDePasse)) return;
    await this.tracer('credit.refuse', u, annee, { operation }, req);
    // 400 et non 401 : la session reste valable
    throw new BadRequestException('Mot de passe incorrect.');
  }

  /** Augmentation ou diminution en cours d'année, avec un motif. Une diminution ne peut pas dépasser le disponible. */
  async mouvement(u: UtilisateurConnecte, annee: number, dto: MouvementDto, req: Request) {
    const montant = versCentimes(dto.montant);
    if (montant === 0) throw new BadRequestException('Le montant ne peut pas être nul.');
    await this.verifierMotDePasse(u, annee, dto.motDePasse, 'Augmentation ou diminution d’un crédit', req);
    await this.prisma.$transaction(async (tx) => {
      await this.exigerOuvert(tx, annee);
      const { disponible } = (await this.soldes(annee, tx))[dto.zone];
      if (disponible + montant < 0) {
        throw new BadRequestException(`Diminution impossible : il ne reste que ${lisible(Math.max(0, disponible))} disponibles.`);
      }
      await tx.creditMouvement.create({ data: { annee, zone: dto.zone, montant: dto.montant, motif: dto.motif, creeParId: u.id } });
    }, ISOLATION_CREDIT);
    await this.tracer('credit.modifier', u, annee, { zone: dto.zone, montant: dto.montant, motif: dto.motif }, req);
    return this.lister();
  }

  /**
   * Clôture : plus aucun nouvel ordre ni mouvement de crédit sur l'exercice. Le solde n'est pas reporté.
   * Les ordres déjà enregistrés gardent leur circuit habituel (visa, règlement, suppression) : règle à préciser avec la Cour.
   */
  async cloturer(u: UtilisateurConnecte, annee: number, motDePasse: string, req: Request) {
    await this.verifierMotDePasse(u, annee, motDePasse, 'Clôture', req);
    await this.prisma.$transaction(async (tx) => {
      await this.exigerOuvert(tx, annee);
      await tx.exercice.update({ where: { annee }, data: { clotureLe: new Date(), clotureParId: u.id } });
    }, ISOLATION_CREDIT);
    const s = await this.soldesLisibles(annee);
    await this.tracer('exercice.cloturer', u, annee, { disponible: { interieur: s.interieur.disponible, etranger: s.etranger.disponible } }, req);
    return this.lister();
  }

  /** Annule une clôture faite par erreur */
  async rouvrir(u: UtilisateurConnecte, annee: number, motif: string, motDePasse: string, req: Request) {
    await this.verifierMotDePasse(u, annee, motDePasse, 'Réouverture', req);
    const maj = await this.prisma.exercice.updateMany({ where: { annee, clotureLe: { not: null } }, data: { clotureLe: null, clotureParId: null } });
    if (maj.count === 0) throw new ConflictException(`L’exercice ${annee} n’est pas clôturé.`);
    await this.tracer('exercice.rouvrir', u, annee, { motif }, req);
    return this.lister();
  }

  private async exigerOuvert(tx: Tx, annee: number) {
    const e = await this.verrouiller(tx, annee);
    if (!e) throw new NotFoundException(`L’exercice ${annee} n’est pas ouvert.`);
    if (e.cloture) throw new ConflictException(`L’exercice ${annee} est clôturé.`);
  }

  private tracer(action: string, u: UtilisateurConnecte, annee: number, details: Record<string, unknown>, req: Request) {
    return this.audit.journaliser({ action, utilisateurId: u.id, entite: 'exercice', entiteId: annee, details: { annee, ...details }, req });
  }
}
