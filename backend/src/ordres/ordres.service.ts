import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuditService } from '../audit/audit.service.js';
import { AuthService } from '../auth/auth.service.js';
import { CreditsService, ISOLATION_CREDIT } from '../credits/credits.service.js';
import type { UtilisateurConnecte } from '../auth/utilisateur-connecte.js';
import type { Prisma, StatutOrdre } from '../generated/prisma/client.js';
import { calculerOrdre, type ResultatOrdre } from '../indemnites/calcul-ordre.js';
import { ErreurCalcul } from '../indemnites/calculateur-taux.js';
import { montantEnLettres } from '../indemnites/montant-en-lettres.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Sens } from '../commun/tri.js';
import { perimetreAgents, perimetreOrdres } from '../commun/perimetre.js';
import type { EtapeCalculDto, ListeOrdresDto, OrdreDto, SimulationDto, TRIS_ORDRES } from './ordre.dto.js';

type Tx = Prisma.TransactionClient;

/** "2026-04-11T05:00" ↔ DATETIME. Heures marocaines "murales" stockées telles quelles (voir main.ts). */
const versBase = (s: string) => new Date(`${s}:00.000Z`);
const depuisBase = (d: Date) => d.toISOString().slice(0, 16);
const dateVersBase = (s: string) => new Date(`${s}T00:00:00.000Z`);

const INCLUSION = {
  fonctionnaire: {
    select: { id: true, nom: true, prenom: true, ppr: true, rib: true, residence: true, service: { select: { nom: true } } },
  },
  grade: { select: { id: true, libelle: true, corps: true } },
  juridiction: { select: { id: true, code: true, nom: true, ville: true } },
  deplacements: { orderBy: { numeroEtape: 'asc' } },
  creePar: { select: { nomComplet: true } },
  enregistrePar: { select: { nomComplet: true } },
  visePar: { select: { nomComplet: true } },
  reglePar: { select: { nomComplet: true } },
} satisfies Prisma.OrdreMissionInclude;

type OrdreComplet = Prisma.OrdreMissionGetPayload<{ include: typeof INCLUSION }>;

@Injectable()
export class OrdresService {
  private readonly logger = new Logger(OrdresService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly credits: CreditsService,
    private readonly auth: AuthService,
  ) {}

  // ───────────── Lecture ─────────────

  private perimetre(u: UtilisateurConnecte): Prisma.OrdreMissionWhereInput {
    return perimetreOrdres(u);
  }

  async lister(u: UtilisateurConnecte, f: ListeOrdresDto) {
    const where: Prisma.OrdreMissionWhereInput = {
      AND: [
        this.perimetre(u),
        f.q
          ? {
              OR: [
                { numero: { contains: f.q } },
                { numeroTracabilite: { contains: f.q } },
                { objet: { contains: f.q } },
                { paysDestination: { contains: f.q } },
                { fonctionnaire: { nom: { contains: f.q } } },
                { fonctionnaire: { prenom: { contains: f.q } } },
                { fonctionnaire: { ppr: { contains: f.q } } },
                { deplacements: { some: { destination: { contains: f.q } } } },
              ],
            }
          : {},
        f.zone ? { zone: f.zone } : {},
        f.statut ? { statut: f.statut } : {},
        f.juridictionId ? { juridictionId: f.juridictionId } : {},
        f.du || f.au
          ? {
              deplacements: {
                some: {
                  departLe: {
                    ...(f.du ? { gte: dateVersBase(f.du) } : {}),
                    ...(f.au ? { lt: new Date(dateVersBase(f.au).getTime() + 86_400_000) } : {}),
                  },
                },
              },
            }
          : {},
      ],
    };

    const [total, elements, sommes] = await this.prisma.$transaction([
      this.prisma.ordreMission.count({ where }),
      this.prisma.ordreMission.findMany({
        where,
        include: INCLUSION,
        orderBy: triOrdres(f.tri ?? 'numero', f.sens ?? 'desc'),
        skip: (f.page - 1) * f.taille,
        take: f.taille,
      }),
      this.prisma.ordreMission.aggregate({ where, _sum: { totalNet: true } }),
    ]);

    return {
      total,
      page: f.page,
      taille: f.taille,
      montantTotal: sommes._sum.totalNet?.toFixed(2) ?? '0.00',
      elements: elements.map((o) => this.serialiser(o)),
    };
  }

  /**
   * Ordres qui attendent une action de l'utilisateur, dans son périmètre :
   * brouillons à enregistrer, ordres à viser, ordres à régler.
   * null = l'utilisateur n'a pas le droit de faire cette action (rien à lui signaler).
   */
  async enAttente(u: UtilisateurConnecte) {
    const compter = (statut: StatutOrdre, permission: string) =>
      u.permissions.includes(permission)
        ? this.prisma.ordreMission.count({ where: { ...this.perimetre(u), statut } })
        : null;
    const [brouillons, aViser, aRegler] = await Promise.all([
      compter('brouillon', 'ordres.creer'),
      compter('enregistre', 'ordres.viser'),
      compter('vise', 'ordres.regler'),
    ]);
    return { brouillons, aViser, aRegler };
  }

  async detail(u: UtilisateurConnecte, uid: string) {
    return this.serialiser(await this.charger(u, uid));
  }

  private async charger(u: UtilisateurConnecte, uid: string, tx: Tx = this.prisma): Promise<OrdreComplet> {
    const o = await tx.ordreMission.findFirst({ where: { uid, ...this.perimetre(u) }, include: INCLUSION });
    // 404 (et non 403) : on ne révèle pas l'existence d'un ordre hors périmètre
    if (!o) throw new NotFoundException('Ordre de mission introuvable.');
    return o;
  }

  // ───────────── Calcul ─────────────

  /** Agent + barème en vigueur à la date du premier départ. */
  private async contexte(u: UtilisateurConnecte, fonctionnaireId: number, zone: OrdreDto['zone'], etapes: EtapeCalculDto[]) {
    const agent = await this.prisma.fonctionnaire.findFirst({
      where: { id: fonctionnaireId, ...perimetreAgents(u) },
      include: { grade: true },
    });
    if (!agent) throw new NotFoundException('Fonctionnaire / magistrat introuvable.');

    const premierJour = dateVersBase((etapes[0]?.departLe ?? '').slice(0, 10) || new Date().toISOString().slice(0, 10));
    if (Number.isNaN(premierJour.getTime())) throw new BadRequestException('Date de départ invalide.');

    const bareme = await this.prisma.bareme.findFirst({
      where: {
        gradeId: agent.gradeId,
        zone,
        dateDebut: { lte: premierJour },
        OR: [{ dateFin: null }, { dateFin: { gte: premierJour } }],
      },
      orderBy: { dateDebut: 'desc' },
    });
    if (!bareme) {
      throw new BadRequestException(`Aucun barème en vigueur pour le grade « ${agent.grade.libelle} » à cette date.`);
    }

    return { agent, bareme: { mode: bareme.mode, montant: bareme.montant.toString() } };
  }

  private calculer(zone: OrdreDto['zone'], bareme: { mode: 'par_taux' | 'par_jour'; montant: string }, etapes: EtapeCalculDto[]) {
    try {
      return calculerOrdre(zone, bareme, etapes);
    } catch (e) {
      if (e instanceof ErreurCalcul) throw new BadRequestException(e.message);
      throw e;
    }
  }

  /** Calcul sans enregistrement (aperçu en direct dans le formulaire). */
  async simuler(u: UtilisateurConnecte, dto: SimulationDto) {
    const { agent, bareme } = await this.contexte(u, dto.fonctionnaireId, dto.zone, dto.etapes);
    return { grade: agent.grade.libelle, ...this.calculer(dto.zone, bareme, dto.etapes) };
  }

  // ───────────── Écriture ─────────────

  async creer(u: UtilisateurConnecte, dto: OrdreDto, enregistrer: boolean, req: Request) {
    const { agent, bareme } = await this.contexte(u, dto.fonctionnaireId, dto.zone, dto.etapes);
    const calcul = this.calculer(dto.zone, bareme, dto.etapes);
    this.verifierPays(dto);
    this.verifierDateOrdre(dto.dateOrdre, dto.etapes);
    await this.credits.refuserSiCloture(Number(dto.dateOrdre.slice(0, 4)));
    const lieuEmission = await this.villeDuCompte(u.id);

    const uid = await this.prisma.$transaction(async (tx) => {
      const o = await tx.ordreMission.create({
        data: {
          annee: Number(dto.dateOrdre.slice(0, 4)),
          juridictionId: agent.juridictionId,
          serviceId: agent.serviceId,
          fonctionnaireId: agent.id,
          gradeId: agent.gradeId,
          dateOrdre: dateVersBase(dto.dateOrdre),
          zone: dto.zone,
          paysDestination: dto.zone === 'etranger' ? dto.paysDestination : null,
          objet: dto.objet,
          modeReglement: dto.modeReglement,
          creeParId: u.id,
          lieuEmission,
          uid: nouvelUid(),
          ...this.totaux(calcul),
          deplacements: { create: this.etapesVersBase(dto, calcul) },
        },
      });
      // Le verrouillage refait le contrôle de chevauchement
      if (enregistrer) await this.verrouiller(tx, o.id, u);
      else await this.verifierChevauchement(tx, o.id);
      return o.uid;
    }, ISOLATION_CREDIT);

    const resultat = await this.detail(u, uid);
    await this.audit.journaliser({
      action: enregistrer ? 'om.creer_et_enregistrer' : 'om.creer_brouillon',
      utilisateurId: u.id,
      entite: 'ordre_mission',
      entiteId: resultat.id,
      details: { numero: resultat.numero, agent: agent.ppr, totalNet: resultat.totalNet },
      req,
    });
    return resultat;
  }

  /** Seul un brouillon peut être modifié. */
  async modifier(u: UtilisateurConnecte, uid: string, dto: OrdreDto, enregistrer: boolean, req: Request) {
    const existant = await this.charger(u, uid);
    if (existant.statut !== 'brouillon') {
      throw new ConflictException('Ordre verrouillé : pour le corriger, supprimez-le avec un motif puis créez-en un nouveau.');
    }
    const { agent, bareme } = await this.contexte(u, dto.fonctionnaireId, dto.zone, dto.etapes);
    const calcul = this.calculer(dto.zone, bareme, dto.etapes);
    this.verifierPays(dto);
    this.verifierDateOrdre(dto.dateOrdre, dto.etapes);
    await this.credits.refuserSiCloture(Number(dto.dateOrdre.slice(0, 4)));

    await this.prisma.$transaction(async (tx) => {
      const maj = await tx.ordreMission.updateMany({
        where: { id: existant.id, statut: 'brouillon', deletedAt: null },
        data: {
          annee: Number(dto.dateOrdre.slice(0, 4)),
          juridictionId: agent.juridictionId,
          serviceId: agent.serviceId,
          fonctionnaireId: agent.id,
          gradeId: agent.gradeId,
          dateOrdre: dateVersBase(dto.dateOrdre),
          zone: dto.zone,
          paysDestination: dto.zone === 'etranger' ? dto.paysDestination : null,
          objet: dto.objet,
          modeReglement: dto.modeReglement,
          ...this.totaux(calcul),
        },
      });
      if (maj.count === 0) throw new ConflictException("L'ordre a été modifié entre-temps. Rechargez la page.");

      await tx.deplacement.deleteMany({ where: { ordreMissionId: existant.id } });
      await tx.deplacement.createMany({
        data: this.etapesVersBase(dto, calcul).map((e) => ({ ...e, ordreMissionId: existant.id })),
      });
      // Le verrouillage refait le contrôle de chevauchement
      if (enregistrer) await this.verrouiller(tx, existant.id, u);
      else await this.verifierChevauchement(tx, existant.id);
    }, ISOLATION_CREDIT);

    const resultat = await this.detail(u, uid);
    await this.audit.journaliser({
      action: enregistrer ? 'om.modifier_et_enregistrer' : 'om.modifier_brouillon',
      utilisateurId: u.id,
      entite: 'ordre_mission',
      entiteId: existant.id,
      details: { numero: resultat.numero, totalNet: resultat.totalNet },
      req,
    });
    return resultat;
  }

  /** Brouillon → enregistré (verrouillé, numéros attribués). Le montant est recalculé avec le barème du moment. */
  async enregistrer(u: UtilisateurConnecte, uid: string, req: Request) {
    const o = await this.charger(u, uid);
    if (o.statut !== 'brouillon') throw new ConflictException('Cet ordre est déjà enregistré.');

    const etapes = o.deplacements.map((d) => ({
      departLe: depuisBase(d.departLe),
      retourLe: depuisBase(d.retourLe),
      montantAnnexes: d.montantAnnexes.toFixed(2),
    }));
    this.verifierDateOrdre(o.dateOrdre.toISOString().slice(0, 10), etapes);
    const { bareme } = await this.contexte(u, o.fonctionnaireId, o.zone, etapes);
    const calcul = this.calculer(o.zone, bareme, etapes);

    await this.prisma.$transaction(async (tx) => {
      await tx.ordreMission.update({ where: { id: o.id }, data: this.totaux(calcul) });
      for (const [i, d] of o.deplacements.entries()) {
        await tx.deplacement.update({ where: { id: d.id }, data: this.resultatEtape(calcul, i) });
      }
      await this.verrouiller(tx, o.id, u);
    }, ISOLATION_CREDIT);

    const resultat = await this.detail(u, uid);
    await this.audit.journaliser({
      action: 'om.enregistrer',
      utilisateurId: u.id,
      entite: 'ordre_mission',
      entiteId: o.id,
      details: { numero: resultat.numero, totalNet: resultat.totalNet },
      req,
    });
    return resultat;
  }

  async viser(u: UtilisateurConnecte, uid: string, req: Request) {
    return this.changerStatut(u, uid, 'enregistre', 'vise', { viseParId: u.id, viseLe: new Date() }, 'om.viser', req);
  }

  /** Réservé au régisseur (permission ordres.regler). */
  async regler(u: UtilisateurConnecte, uid: string, req: Request) {
    return this.changerStatut(u, uid, 'vise', 'regle', { regleParId: u.id, regleLe: new Date() }, 'om.regler', req);
  }

  /**
   * Vise ou règle plusieurs ordres, l'un après l'autre, avec exactement les contrôles et la trace d'une action individuelle.
   * Un ordre refusé (déjà traité par quelqu'un d'autre, hors périmètre…) n'empêche pas les autres : il est signalé avec sa raison.
   */
  async traiterLot(u: UtilisateurConnecte, uids: string[], geste: 'viser' | 'regler', req: Request) {
    const numeros = new Map(
      (await this.prisma.ordreMission.findMany({ where: { uid: { in: uids }, ...this.perimetre(u) }, select: { uid: true, numero: true } }))
        .map((o) => [o.uid, o.numero]),
    );
    const faits: { uid: string; numero: string | null }[] = [];
    const refuses: { uid: string; numero: string | null; raison: string }[] = [];
    for (const uid of uids) {
      const numero = numeros.get(uid) ?? null;
      try {
        await this[geste](u, uid, req);
        faits.push({ uid, numero });
      } catch (e) {
        // Erreur imprévue : détail dans les journaux du serveur seulement, les autres ordres continuent
        if (!(e instanceof HttpException)) this.logger.error(`Lot « ${geste} », ordre ${uid}`, e as Error);
        refuses.push({ uid, numero, raison: e instanceof HttpException ? e.message : 'Erreur inattendue. Réessayez.' });
      }
    }
    return { faits, refuses };
  }

  private async changerStatut(
    u: UtilisateurConnecte,
    uid: string,
    de: StatutOrdre,
    vers: StatutOrdre,
    donnees: Prisma.OrdreMissionUncheckedUpdateManyInput,
    action: string,
    req: Request,
  ) {
    const o = await this.charger(u, uid);
    const maj = await this.prisma.ordreMission.updateMany({
      where: { id: o.id, statut: de, deletedAt: null },
      data: { statut: vers, ...donnees },
    });
    if (maj.count === 0) {
      const attendu = { enregistre: 'enregistré', vise: 'visé' }[de as 'enregistre' | 'vise'];
      throw new ConflictException(`Action impossible : l'ordre doit d'abord être ${attendu}.`);
    }
    await this.audit.journaliser({
      action,
      utilisateurId: u.id,
      entite: 'ordre_mission',
      entiteId: o.id,
      details: { numero: o.numero },
      req,
    });
    return this.detail(u, uid);
  }

  /** Suppression logique avec motif. Un ordre réglé (payé) ne se supprime que par supprimerRegle(). */
  async supprimer(u: UtilisateurConnecte, uid: string, motif: string, req: Request) {
    const o = await this.charger(u, uid);
    if (o.statut === 'regle') {
      throw new ForbiddenException('Un ordre réglé ne peut être supprimé que par l’administrateur national, avec son mot de passe.');
    }
    await this.marquerSupprime(u, o, motif, 'om.supprimer', req);
  }

  /** Ordre réglé : réservé à l'administrateur national, qui confirme avec son mot de passe. Le montant est rendu au crédit annuel. */
  async supprimerRegle(u: UtilisateurConnecte, uid: string, motif: string, motDePasse: string, req: Request) {
    if (u.role !== 'admin') throw new ForbiddenException('Seul l’administrateur national peut supprimer un ordre réglé.');
    const o = await this.charger(u, uid);
    if (o.statut !== 'regle') throw new ConflictException('Cet ordre n’est pas réglé : utilisez la suppression habituelle.');
    if (!(await this.auth.motDePasseCorrect(u.id, motDePasse))) {
      await this.audit.journaliser({
        action: 'om.suppression_refusee', utilisateurId: u.id, entite: 'ordre_mission', entiteId: o.id, details: { numero: o.numero }, req,
      });
      // 400 et non 401 : la session reste valable
      throw new BadRequestException('Mot de passe incorrect.');
    }
    await this.marquerSupprime(u, o, motif, 'om.supprimer_regle', req);
  }

  private async marquerSupprime(u: UtilisateurConnecte, o: OrdreComplet, motif: string, action: string, req: Request) {
    const maj = await this.prisma.ordreMission.updateMany({
      // Statut revérifié au moment d'écrire : l'ordre a pu être réglé entre-temps
      where: { id: o.id, statut: o.statut, deletedAt: null },
      data: { deletedAt: new Date(), supprimeParId: u.id, motifSuppression: motif },
    });
    if (maj.count === 0) throw new ConflictException("L'ordre a été modifié entre-temps. Rechargez la page.");
    await this.audit.journaliser({
      action,
      utilisateurId: u.id,
      entite: 'ordre_mission',
      entiteId: o.id,
      details: { numero: o.numero, numeroTracabilite: o.numeroTracabilite, statut: o.statut, motif },
      req,
    });
  }

  /** Trace chaque impression d'un document officiel. Un brouillon (sans numéro) ne s'imprime pas. */
  async journaliserImpression(u: UtilisateurConnecte, uid: string, document: string, req: Request) {
    const o = await this.charger(u, uid);
    if (o.statut === 'brouillon') {
      throw new ConflictException("Un brouillon ne peut pas être imprimé : enregistrez-le d'abord.");
    }
    await this.audit.journaliser({
      action: 'om.imprimer',
      utilisateurId: u.id,
      entite: 'ordre_mission',
      entiteId: o.id,
      details: { numero: o.numero, document },
      req,
    });
  }

  // ───────────── Outils ─────────────

  /**
   * Un agent ne peut pas avoir deux ordres (brouillons compris) qui couvrent les mêmes heures :
   * évite les doublons de saisie et le double paiement.
   * La fiche de l'agent est verrouillée pendant la transaction : deux saisies simultanées ne passent pas toutes les deux.
   */
  private async verifierChevauchement(tx: Tx, id: number) {
    const o = await tx.ordreMission.findUniqueOrThrow({ where: { id }, include: { deplacements: true } });
    await tx.$queryRaw`SELECT id FROM fonctionnaires WHERE id = ${o.fonctionnaireId} FOR UPDATE`;

    for (const d of o.deplacements) {
      const conflit = await tx.deplacement.findFirst({
        where: {
          ordreMissionId: { not: id },
          departLe: { lt: d.retourLe },
          retourLe: { gt: d.departLe },
          ordreMission: { fonctionnaireId: o.fonctionnaireId, deletedAt: null },
        },
        include: { ordreMission: { select: { numero: true, dateOrdre: true } } },
      });
      if (conflit) {
        const autre = conflit.ordreMission.numero
          ? `l'ordre n° ${conflit.ordreMission.numero}`
          : `un brouillon du ${conflit.ordreMission.dateOrdre.toISOString().slice(0, 10).split('-').reverse().join('/')}`;
        const periode = `${depuisBase(conflit.departLe).replace('T', ' ')} → ${depuisBase(conflit.retourLe).replace('T', ' ')}`;
        throw new ConflictException(
          `Chevauchement avec ${autre} (${periode}) : cet agent est déjà en mission sur cette période.`,
        );
      }
    }
  }

  /** Verrouillage : contrôle du chevauchement (de nouveau : des brouillons ont pu être saisis entre-temps), contrôle du crédit annuel, puis attribution des deux numéros. */
  private async verrouiller(tx: Tx, id: number, u: UtilisateurConnecte) {
    await this.verifierChevauchement(tx, id);
    const o = await tx.ordreMission.findUniqueOrThrow({ where: { id }, include: { juridiction: true } });
    await this.credits.exiger(tx, o.annee, o.zone, o.totalNet.toFixed(2));

    // Compteur par juridiction et par année ; la ligne reste verrouillée jusqu'à la fin de la transaction.
    await tx.$executeRaw`
      INSERT INTO compteurs_numero (juridiction_id, annee, dernier_numero) VALUES (${o.juridictionId}, ${o.annee}, 1)
      ON DUPLICATE KEY UPDATE dernier_numero = dernier_numero + 1`;
    const { dernierNumero } = await tx.compteurNumero.findUniqueOrThrow({
      where: { juridictionId_annee: { juridictionId: o.juridictionId, annee: o.annee } },
    });

    await tx.ordreMission.update({
      where: { id },
      data: {
        statut: 'enregistre',
        numero: `${dernierNumero}/${o.annee}-${o.juridiction.code}`,
        numeroTracabilite: `OM-${o.annee}-${String(id).padStart(6, '0')}`,
        enregistreParId: u.id,
        enregistreLe: new Date(),
      },
    });
  }

  /** Un ordre de mission est signé au plus tard le jour du premier départ */
  private verifierDateOrdre(dateOrdre: string, etapes: { departLe: string }[]) {
    const premierDepart = etapes.map((e) => e.departLe.slice(0, 10)).sort()[0];
    if (premierDepart && dateOrdre > premierDepart) {
      const fr = (d: string) => d.split('-').reverse().join('/');
      throw new BadRequestException(
        `La date de l’ordre de mission (${fr(dateOrdre)}) doit être le jour du départ ou avant : le premier départ est le ${fr(premierDepart)}.`,
      );
    }
  }

  private verifierPays(dto: OrdreDto) {
    if (dto.zone === 'etranger' && !dto.paysDestination) {
      throw new BadRequestException('Indiquez le pays de destination.');
    }
  }

  /**
   * Ville de « Fait à … » : celle du compte qui crée l'ordre, jamais celle de l'agent en mission.
   * Agent lié au compte, sinon juridiction du compte, sinon siège (compte ouvert à toutes les juridictions).
   */
  private async villeDuCompte(id: number): Promise<string | null> {
    const c = await this.prisma.utilisateur.findUniqueOrThrow({
      where: { id },
      select: {
        juridiction: { select: { ville: true } },
        fonctionnaire: { select: { residence: true, juridiction: { select: { ville: true } } } },
      },
    });
    const ville = c.fonctionnaire?.residence ?? c.fonctionnaire?.juridiction.ville ?? c.juridiction?.ville;
    if (ville) return ville;
    return (await this.prisma.juridiction.findFirst({ where: { type: 'siege' }, orderBy: { id: 'asc' }, select: { ville: true } }))?.ville ?? null;
  }

  private totaux(c: ResultatOrdre) {
    return { totalSejour: c.totalSejour, totalAnnexes: c.totalAnnexes, totalTransport: '0', totalNet: c.totalNet };
  }

  private resultatEtape(c: ResultatOrdre, i: number) {
    const e = c.etapes[i];
    return {
      nbTaux: e.nbTaux,
      nbJours: e.nbJours,
      modeCalcul: c.modeCalcul,
      montantUnitaire: c.montantUnitaire,
      montantSejour: e.montantSejour,
      montantAnnexes: e.montantAnnexes,
    };
  }

  private etapesVersBase(dto: OrdreDto, c: ResultatOrdre) {
    return dto.etapes.map((e, i) => ({
      numeroEtape: i + 1,
      lieuDepart: e.lieuDepart,
      destination: e.destination,
      lieuRetour: e.lieuRetour || e.lieuDepart,
      departLe: versBase(e.departLe),
      retourLe: versBase(e.retourLe),
      moyenTransport: e.moyenTransport,
      immatriculation: e.immatriculation ?? null,
      objet: e.objet ?? null,
      ...this.resultatEtape(c, i),
    }));
  }

  private serialiser(o: OrdreComplet) {
    return {
      id: o.id,
      uid: o.uid,
      numero: o.numero,
      numeroTracabilite: o.numeroTracabilite,
      annee: o.annee,
      statut: o.statut,
      zone: o.zone,
      dateOrdre: o.dateOrdre.toISOString().slice(0, 10),
      lieuEmission: o.lieuEmission ?? o.juridiction.ville,
      objet: o.objet,
      modeReglement: o.modeReglement,
      totalSejour: o.totalSejour.toFixed(2),
      totalAnnexes: o.totalAnnexes.toFixed(2),
      totalNet: o.totalNet.toFixed(2),
      totalNetEnLettres: montantEnLettres(o.totalNet.toFixed(2)),
      fonctionnaire: { ...o.fonctionnaire, service: o.fonctionnaire.service?.nom ?? null },
      grade: o.grade,
      juridiction: o.juridiction,
      pays: o.paysDestination,
      historique: {
        creePar: o.creePar.nomComplet,
        creeLe: o.createdAt.toISOString(),
        enregistrePar: o.enregistrePar?.nomComplet ?? null,
        enregistreLe: o.enregistreLe?.toISOString() ?? null,
        visePar: o.visePar?.nomComplet ?? null,
        viseLe: o.viseLe?.toISOString() ?? null,
        reglePar: o.reglePar?.nomComplet ?? null,
        regleLe: o.regleLe?.toISOString() ?? null,
      },
      deplacements: o.deplacements.map((d) => ({
        numeroEtape: d.numeroEtape,
        lieuDepart: d.lieuDepart,
        destination: d.destination,
        lieuRetour: d.lieuRetour,
        departLe: depuisBase(d.departLe),
        retourLe: depuisBase(d.retourLe),
        moyenTransport: d.moyenTransport,
        immatriculation: d.immatriculation,
        objet: d.objet,
        nbTaux: d.nbTaux,
        nbJours: d.nbJours,
        modeCalcul: d.modeCalcul,
        montantUnitaire: d.montantUnitaire.toFixed(2),
        montantSejour: d.montantSejour.toFixed(2),
        montantAnnexes: d.montantAnnexes.toFixed(2),
      })),
    };
  }
}

/** Ordre de la liste selon la colonne choisie (le numéro suit l'ordre de création) */
function triOrdres(tri: (typeof TRIS_ORDRES)[number], s: Sens): Prisma.OrdreMissionOrderByWithRelationInput[] {
  switch (tri) {
    case 'agent':
      return [{ fonctionnaire: { nom: s } }, { fonctionnaire: { prenom: s } }, { id: 'desc' }];
    case 'date':
      return [{ dateOrdre: s }, { id: s }];
    case 'montant':
      return [{ totalNet: s }, { id: 'desc' }];
    default:
      return [{ id: s }];
  }
}

/** Identifiant aléatoire de 26 caractères (non devinable) pour les URL. */
function nouvelUid(): string {
  const alphabet = '0123456789abcdefghjkmnpqrstvwxyz';
  const octets = crypto.getRandomValues(new Uint8Array(26));
  return Array.from(octets, (o) => alphabet[o % 32]).join('');
}
