import { Injectable } from '@nestjs/common';
import type { UtilisateurConnecte } from '../auth/utilisateur-connecte.js';
import type { Prisma } from '../generated/prisma/client.js';
import { enCentimes, enDirhams } from '../indemnites/montants.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { comparer } from '../commun/tri.js';
import type { SituationDto, TRIS_SITUATION } from './situation.dto.js';

const SELECTION = {
  id: true,
  uid: true,
  numero: true,
  numeroTracabilite: true,
  statut: true,
  zone: true,
  dateOrdre: true,
  objet: true,
  modeReglement: true,
  totalSejour: true,
  totalAnnexes: true,
  totalNet: true,
  fonctionnaire: { select: { id: true, nom: true, prenom: true, ppr: true } },
  grade: { select: { libelle: true, corps: true } },
  juridiction: { select: { id: true, code: true, nom: true } },
  paysDestination: true,
  deplacements: {
    select: { destination: true, departLe: true, retourLe: true, nbTaux: true, nbJours: true, modeCalcul: true },
    orderBy: { numeroEtape: 'asc' },
  },
} satisfies Prisma.OrdreMissionSelect;

type OrdreSituation = Prisma.OrdreMissionGetPayload<{ select: typeof SELECTION }>;

/** Ligne "à plat" du registre (aussi utilisée pour l'export Excel) */
export interface LigneSituation {
  uid: string;
  numero: string;
  numeroTracabilite: string;
  statut: string;
  zone: string;
  dateOrdre: string;
  juridiction: string;
  agent: string;
  ppr: string;
  grade: string;
  corps: string;
  destinations: string;
  pays: string | null;
  debut: string;
  fin: string;
  modeCalcul: string;
  nbTaux: number;
  nbJours: number;
  sejour: string;
  annexes: string;
  net: string;
}

interface Cumul {
  nbMissions: number;
  nbJours: number;
  nbTaux: number;
  net: number; // centimes
  regle: number;
  enCours: number;
}

/** Valeur utilisée pour trier chaque colonne du registre */
const VALEUR_TRI: Record<(typeof TRIS_SITUATION)[number], (l: LigneSituation) => string | number> = {
  numero: (l) => l.numero,
  periode: (l) => l.debut,
  agent: (l) => l.agent,
  juridiction: (l) => l.juridiction,
  destination: (l) => l.destinations,
  jours: (l) => l.nbJours,
  sejour: (l) => Number(l.sejour),
  annexes: (l) => Number(l.annexes),
  net: (l) => Number(l.net),
};

const cumulVide = (): Cumul => ({ nbMissions: 0, nbJours: 0, nbTaux: 0, net: 0, regle: 0, enCours: 0 });
const versHeure = (d: Date) => d.toISOString().slice(0, 16);

@Injectable()
export class SituationService {
  constructor(private readonly prisma: PrismaService) {}

  private filtre(u: UtilisateurConnecte, f: SituationDto): Prisma.OrdreMissionWhereInput {
    const conditions: Prisma.OrdreMissionWhereInput[] = [
      { deletedAt: null, statut: f.statut ?? { not: 'brouillon' } },
    ];
    // Un "responsable" ne voit que sa juridiction, quel que soit le filtre demandé
    if (u.juridictionId) conditions.push({ juridictionId: u.juridictionId });
    // … et à ses chambres / sections, si l'administrateur les a précisées
    if (u.servicesNoms) conditions.push({ service: { nom: { in: u.servicesNoms } } });
    if (f.juridictionId) conditions.push({ juridictionId: f.juridictionId });
    // Chambre de l'agent au moment de la mission (gardée dans l'ordre), comparée par nom
    if (f.chambre) conditions.push({ service: { nom: f.chambre } });
    if (f.fonctionnaireId) conditions.push({ fonctionnaireId: f.fonctionnaireId });
    if (f.zone) conditions.push({ zone: f.zone });
    if (f.corps) conditions.push({ grade: { corps: f.corps } });

    if (f.annee) {
      conditions.push({ annee: f.annee });
      if (f.trimestre) {
        const debut = new Date(Date.UTC(f.annee, (f.trimestre - 1) * 3, 1));
        const fin = new Date(Date.UTC(f.annee, f.trimestre * 3, 1));
        conditions.push({ dateOrdre: { gte: debut, lt: fin } });
      }
    }
    if (f.du || f.au) {
      conditions.push({
        deplacements: {
          some: {
            departLe: {
              ...(f.du ? { gte: new Date(`${f.du}T00:00:00Z`) } : {}),
              ...(f.au ? { lt: new Date(new Date(`${f.au}T00:00:00Z`).getTime() + 86_400_000) } : {}),
            },
          },
        },
      });
    }
    if (f.q) {
      conditions.push({
        OR: [
          { numero: { contains: f.q } },
          { numeroTracabilite: { contains: f.q } },
          { objet: { contains: f.q } },
          { paysDestination: { contains: f.q } },
          { fonctionnaire: { nom: { contains: f.q } } },
          { fonctionnaire: { prenom: { contains: f.q } } },
          { fonctionnaire: { ppr: { contains: f.q } } },
          { fonctionnaire: { cin: { contains: f.q } } },
          { deplacements: { some: { destination: { contains: f.q } } } },
        ],
      });
    }
    return { AND: conditions };
  }

  /** Lit les ordres filtrés (quelques centaines par an : le calcul se fait en mémoire, simplement). */
  async lignes(u: UtilisateurConnecte, f: SituationDto): Promise<LigneSituation[]> {
    const ordres = await this.prisma.ordreMission.findMany({
      where: this.filtre(u, f),
      select: SELECTION,
      orderBy: [{ dateOrdre: 'desc' }, { id: 'desc' }],
      take: 50_000,
    });
    const lignes = ordres.map(versLigne);
    if (!f.tri) return lignes; // par défaut : ordres les plus récents d'abord
    const valeur = VALEUR_TRI[f.tri];
    return lignes.sort((a, b) => comparer(valeur(a), valeur(b), f.sens ?? 'asc'));
  }

  async situation(u: UtilisateurConnecte, f: SituationDto) {
    const lignes = await this.lignes(u, f);

    const total = cumulVide();
    let sejour = 0;
    let annexes = 0;
    const agents = new Map<string, Cumul & { agent: string; ppr: string; grade: string; corps: string; juridiction: string }>();
    const juridictions = new Map<string, Cumul & { agents: Set<string> }>();
    const mois = new Map<string, Cumul>();
    const statuts = new Map<string, Cumul>();
    const zones = new Map<string, Cumul>();
    const corps = new Map<string, Cumul>();

    for (const l of lignes) {
      const net = enCentimes(l.net);
      sejour += enCentimes(l.sejour);
      annexes += enCentimes(l.annexes);

      const ajouter = (c: Cumul) => {
        c.nbMissions++;
        c.nbJours += l.nbJours;
        c.nbTaux += l.nbTaux;
        c.net += net;
        if (l.statut === 'regle') c.regle += net;
        else c.enCours += net;
      };
      const obtenir = <T extends Cumul>(m: Map<string, T>, cle: string, init: () => T) => {
        if (!m.has(cle)) m.set(cle, init());
        return m.get(cle)!;
      };

      ajouter(total);
      ajouter(obtenir(agents, l.ppr, () => ({ ...cumulVide(), agent: l.agent, ppr: l.ppr, grade: l.grade, corps: l.corps, juridiction: l.juridiction })));
      const j = obtenir(juridictions, l.juridiction, () => ({ ...cumulVide(), agents: new Set<string>() }));
      ajouter(j);
      j.agents.add(l.ppr);
      ajouter(obtenir(mois, l.dateOrdre.slice(0, 7), cumulVide));
      ajouter(obtenir(statuts, l.statut, cumulVide));
      ajouter(obtenir(zones, l.zone, cumulVide));
      ajouter(obtenir(corps, l.corps, cumulVide));
    }

    // Exercice choisi : les 12 mois apparaissent, même sans mission
    if (f.annee) {
      for (let m = 1; m <= 12; m++) {
        const cle = `${f.annee}-${String(m).padStart(2, '0')}`;
        if (!mois.has(cle)) mois.set(cle, cumulVide());
      }
    }

    const sortie = (c: Cumul) => ({
      nbMissions: c.nbMissions,
      nbJours: c.nbJours,
      nbTaux: c.nbTaux,
      totalNet: enDirhams(c.net),
      montantRegle: enDirhams(c.regle),
      montantEnCours: enDirhams(c.enCours),
    });

    const debut = (f.page - 1) * f.taille;
    return {
      resume: {
        ...sortie(total),
        nbAgents: agents.size,
        totalSejour: enDirhams(sejour),
        totalAnnexes: enDirhams(annexes),
        parStatut: Object.fromEntries([...statuts].map(([k, c]) => [k, sortie(c)])),
        parZone: Object.fromEntries([...zones].map(([k, c]) => [k, sortie(c)])),
        parCorps: Object.fromEntries([...corps].map(([k, c]) => [k, sortie(c)])),
      },
      parAgent: [...agents.values()]
        .sort((a, b) => b.net - a.net)
        .map((a) => ({ agent: a.agent, ppr: a.ppr, grade: a.grade, corps: a.corps, juridiction: a.juridiction, ...sortie(a) })),
      parJuridiction: [...juridictions]
        .sort((a, b) => b[1].net - a[1].net)
        .map(([code, c]) => ({ juridiction: code, nbAgents: c.agents.size, ...sortie(c) })),
      parMois: [...mois].sort(([a], [b]) => a.localeCompare(b)).map(([m, c]) => ({ mois: m, ...sortie(c) })),
      registre: { total: lignes.length, page: f.page, taille: f.taille, elements: lignes.slice(debut, debut + f.taille) },
    };
  }
}

function versLigne(o: OrdreSituation): LigneSituation {
  const d = o.deplacements;
  return {
    uid: o.uid,
    numero: o.numero ?? '',
    numeroTracabilite: o.numeroTracabilite ?? '',
    statut: o.statut,
    zone: o.zone,
    dateOrdre: o.dateOrdre.toISOString().slice(0, 10),
    juridiction: o.juridiction.code,
    agent: `${o.fonctionnaire.nom} ${o.fonctionnaire.prenom}`,
    ppr: o.fonctionnaire.ppr,
    grade: o.grade.libelle,
    corps: o.grade.corps,
    destinations: [...new Set(d.map((x) => x.destination))].join(' → '),
    pays: o.paysDestination,
    debut: d[0] ? versHeure(d[0].departLe) : '',
    fin: d.length ? versHeure(d[d.length - 1].retourLe) : '',
    modeCalcul: d[0]?.modeCalcul ?? 'par_taux',
    nbTaux: d.reduce((s, x) => s + x.nbTaux, 0),
    nbJours: d.reduce((s, x) => s + x.nbJours, 0),
    sejour: o.totalSejour.toFixed(2),
    annexes: o.totalAnnexes.toFixed(2),
    net: o.totalNet.toFixed(2),
  };
}
