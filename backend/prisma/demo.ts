/**
 * DÉVELOPPEMENT UNIQUEMENT — agents fictifs + un compte "responsable" CRC Casablanca.
 * Ne jamais lancer en production.   npm run db:demo
 */
import 'dotenv/config';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import argon2 from 'argon2';
import { PrismaClient } from '../src/generated/prisma/client.js';

if (process.env.NODE_ENV === 'production') {
  throw new Error('Données de démonstration interdites en production.');
}

const prisma = new PrismaClient({ adapter: new PrismaMariaDb(process.env.DATABASE_URL!) });

const NOMS = ['EL AMRANI', 'BENJELLOUN', 'TAHIRI', 'NACIRI', 'CHRAIBI', 'BOUAZZA', 'IDRISSI', 'TAZI', 'LAMRANI', 'BENNANI', 'ALAOUI', 'FASSI', 'BERRADA', 'KETTANI', 'SQALLI', 'OUAZZANI', 'ZIANI', 'HAJJI', 'RAMI', 'SAIDI'];
const PRENOMS = ['Mohammed', 'Fatima-Zahra', 'Youssef', 'Khadija', 'Omar', 'Hassan', 'Leila', 'Mustapha', 'Salma', 'Karim', 'Nadia', 'Rachid', 'Imane', 'Tarik', 'Samira', 'Adil'];
const SERVICES = ['Première Chambre', 'Deuxième Chambre', 'Troisième Chambre', 'Section du contrôle de la gestion', 'Division des affaires administratives'];
const SITUATIONS = ['celibataire', 'marie', 'divorce', 'veuf'] as const;

async function main() {
  const grades = await prisma.grade.findMany({ orderBy: { ordreAffichage: 'asc' } });
  const juridictions = await prisma.juridiction.findMany({ orderBy: { id: 'asc' } });

  for (let i = 0; i < 60; i++) {
    const juridiction = juridictions[i % 5 === 0 ? 0 : (i % juridictions.length)];
    const nomService = SERVICES[i % SERVICES.length];
    const service = await prisma.service.upsert({
      where: { juridictionId_nom: { juridictionId: juridiction.id, nom: nomService } },
      update: {},
      create: { juridictionId: juridiction.id, nom: nomService },
    });
    const ppr = String(1400000 + i);

    await prisma.fonctionnaire.upsert({
      where: { ppr },
      update: {},
      create: {
        ppr,
        cin: `D${String(100000 + i * 37)}`,
        nom: NOMS[i % NOMS.length],
        prenom: PRENOMS[(i * 7) % PRENOMS.length],
        gradeId: grades[i % grades.length].id,
        juridictionId: juridiction.id,
        serviceId: service.id,
        residence: juridiction.ville,
        situationFamiliale: SITUATIONS[i % SITUATIONS.length],
        rib: `007810000${String(1234567890 + i).padStart(13, '0')}45`.slice(0, 24),
      },
    });
  }

  // Compte "responsable" limité à la CRC de Casablanca
  const motDePasse = process.env.DEMO_PASSWORD;
  if (motDePasse) {
    const role = await prisma.role.findUniqueOrThrow({ where: { code: 'responsable' } });
    const casa = await prisma.juridiction.findUniqueOrThrow({ where: { code: 'CRC-CASA' } });
    await prisma.utilisateur.upsert({
      where: { identifiant: 'responsable.casa' },
      update: {},
      create: {
        identifiant: 'responsable.casa',
        nomComplet: 'Responsable CRC Casablanca (démo)',
        motDePasse: await argon2.hash(motDePasse, { type: argon2.argon2id }),
        roleId: role.id,
        juridictionId: casa.id,
      },
    });
  }

  console.log('Données de démonstration chargées (60 agents).');
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
