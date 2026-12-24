/**
 * Données de départ : rôles, permissions, juridictions, grades, barème, pays et compte admin.
 * Peut être relancé sans risque (met à jour sans dupliquer) : npm run db:seed -w backend
 */
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import argon2 from 'argon2';
import { PrismaClient } from '../src/generated/prisma/client.js';
import type { Corps, RoleCode } from '../src/generated/prisma/enums.js';

const prisma = new PrismaClient({ adapter: new PrismaMariaDb(process.env.DATABASE_URL!) });

const PERMISSIONS: Record<string, string> = {
  'fonctionnaires.voir': 'Consulter les fonctionnaires et magistrats',
  'fonctionnaires.creer': 'Ajouter un fonctionnaire / magistrat',
  'fonctionnaires.modifier': 'Modifier un fonctionnaire / magistrat',
  'fonctionnaires.modifier_grade': "Modifier le grade d'un agent",
  'fonctionnaires.supprimer': 'Supprimer un fonctionnaire / magistrat',
  'ordres.voir': 'Consulter les ordres de mission',
  'ordres.creer': 'Créer et enregistrer un ordre de mission',
  'ordres.supprimer': 'Supprimer un ordre de mission (avec motif)',
  'ordres.viser': 'Viser un ordre de mission',
  'ordres.regler': 'Marquer un ordre comme réglé (régisseur)',
  'ordres.imprimer': 'Imprimer les documents officiels',
  'situation.voir': 'Consulter la situation des déplacements',
  'situation.exporter': 'Exporter la situation (Excel)',
  'baremes.modifier': 'Modifier le barème des indemnités',
  'credits.gerer': 'Gérer les crédits annuels et la clôture',
  'utilisateurs.gerer': 'Gérer les comptes utilisateurs',
  'journal.voir': "Consulter le journal d'audit",
};

/** Droits par défaut. L'admin a tout. Des droits en plus peuvent être donnés compte par compte. */
const ROLES: Record<RoleCode, { libelle: string; permissions: string[] }> = {
  admin: { libelle: 'Administrateur national', permissions: Object.keys(PERMISSIONS) },
  responsable_admin: {
    libelle: 'Responsable administratif (accès général)',
    permissions: [
      'fonctionnaires.voir', 'fonctionnaires.creer', 'fonctionnaires.modifier',
      'fonctionnaires.modifier_grade', 'fonctionnaires.supprimer',
      'ordres.voir', 'ordres.creer', 'ordres.supprimer', 'ordres.viser', 'ordres.imprimer',
      'situation.voir', 'situation.exporter',
    ],
  },
  // Limité à sa juridiction ; utilisé aussi pour les comptes d'agents (accès restreint)
  responsable: {
    libelle: 'Responsable régional / accès limité',
    permissions: ['fonctionnaires.voir', 'ordres.voir', 'ordres.imprimer', 'situation.voir'],
  },
};

/** À vérifier avec la Cour (intitulés officiels). */
const JURIDICTIONS: [string, string, string, 'siege' | 'crc'][] = [
  ['CC-SIEGE', 'Cour des Comptes - Siège Central', 'Rabat', 'siege'],
  ['CRC-RABAT', 'Cour Régionale des Comptes de Rabat-Salé-Kénitra', 'Rabat', 'crc'],
  ['CRC-CASA', 'Cour Régionale des Comptes de Casablanca-Settat', 'Casablanca', 'crc'],
  ['CRC-FES', 'Cour Régionale des Comptes de Fès-Meknès', 'Fès', 'crc'],
  ['CRC-MARRAKECH', 'Cour Régionale des Comptes de Marrakech-Safi', 'Marrakech', 'crc'],
  ['CRC-TANGER', 'Cour Régionale des Comptes de Tanger-Tétouan-Al Hoceïma', 'Tanger', 'crc'],
  ['CRC-OUJDA', "Cour Régionale des Comptes de l'Oriental", 'Oujda', 'crc'],
  ['CRC-AGADIR', 'Cour Régionale des Comptes de Souss-Massa', 'Agadir', 'crc'],
  ['CRC-BENIMELLAL', 'Cour Régionale des Comptes de Béni Mellal-Khénifra', 'Béni Mellal', 'crc'],
  ['CRC-ERRACHIDIA', 'Cour Régionale des Comptes de Drâa-Tafilalet', 'Errachidia', 'crc'],
  ['CRC-GUELMIM', 'Cour Régionale des Comptes de Guelmim-Oued Noun', 'Guelmim', 'crc'],
  ['CRC-LAAYOUNE', 'Cour Régionale des Comptes de Laâyoune-Sakia El Hamra', 'Laâyoune', 'crc'],
  ['CRC-DAKHLA', 'Cour Régionale des Comptes de Dakhla-Oued Ed-Dahab', 'Dakhla', 'crc'],
];

/** [code, libellé, corps, intérieur (DH par taux ou par jour), étranger (DH par jour)] */
const GRADES: [string, string, Corps, number, number][] = [
  ['ECHELLE_6', 'Fonctionnaire - Échelle 6', 'fonctionnaire', 40, 900],
  ['ECHELLE_8', 'Fonctionnaire - Échelle 8', 'fonctionnaire', 60, 900],
  ['ECHELLE_9', 'Fonctionnaire - Échelle 9', 'fonctionnaire', 60, 900],
  ['ECHELLE_10', 'Fonctionnaire - Échelle 10', 'fonctionnaire', 60, 900],
  ['ECHELLE_11', 'Fonctionnaire - Échelle 11', 'fonctionnaire', 80, 1200],
  ['HORS_ECHELLE', 'Fonctionnaire - Hors échelle', 'fonctionnaire', 100, 1200],
  ['DIRECTEUR', 'Directeur', 'fonctionnaire', 100, 1500],
  ['MAG_2E_GRADE', 'Magistrat - 2ème grade', 'magistrat', 400, 1300],
  ['MAG_1ER_GRADE', 'Magistrat - 1er grade', 'magistrat', 400, 1300],
  ['MAG_GRADE_PRINCIPAL', 'Magistrat - Grade principal', 'magistrat', 500, 1600],
  ['MAG_GRADE_EXCEPTIONNEL', 'Magistrat - Grade exceptionnel', 'magistrat', 500, 1600],
];

/** Date d'effet du barème initial : à remplacer par la date du texte officiel quand elle sera connue. */
const DATE_EFFET = new Date('2020-01-01T00:00:00Z');

const PAYS: [string, string][] = [
  ['FR', 'France'], ['ES', 'Espagne'], ['BE', 'Belgique'], ['CH', 'Suisse'], ['DE', 'Allemagne'],
  ['IT', 'Italie'], ['PT', 'Portugal'], ['GB', 'Royaume-Uni'], ['US', 'États-Unis'], ['CA', 'Canada'],
  ['SN', 'Sénégal'], ['CI', "Côte d'Ivoire"], ['TN', 'Tunisie'], ['DZ', 'Algérie'], ['EG', 'Égypte'],
  ['SA', 'Arabie saoudite'], ['AE', 'Émirats arabes unis'], ['QA', 'Qatar'], ['TR', 'Turquie'], ['CN', 'Chine'],
];

async function main() {
  for (const [code, libelle] of Object.entries(PERMISSIONS)) {
    await prisma.permission.upsert({ where: { code }, update: { libelle }, create: { code, libelle } });
  }

  for (const [code, def] of Object.entries(ROLES) as [RoleCode, (typeof ROLES)[RoleCode]][]) {
    const role = await prisma.role.upsert({
      where: { code },
      update: { libelle: def.libelle },
      create: { code, libelle: def.libelle },
    });
    const perms = await prisma.permission.findMany({ where: { code: { in: def.permissions } } });
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({
      data: perms.map((p) => ({ roleId: role.id, permissionId: p.id })),
    });
  }

  for (const [code, nom, ville, type] of JURIDICTIONS) {
    await prisma.juridiction.upsert({ where: { code }, update: { nom, ville, type }, create: { code, nom, ville, type } });
  }

  for (const [i, [code, libelle, corps, interieur, etranger]] of GRADES.entries()) {
    const grade = await prisma.grade.upsert({
      where: { code },
      update: { libelle, corps, ordreAffichage: i + 1 },
      create: { code, libelle, corps, ordreAffichage: i + 1 },
    });

    const baremes = [
      { zone: 'interieur' as const, mode: corps === 'magistrat' ? ('par_jour' as const) : ('par_taux' as const), montant: interieur },
      { zone: 'etranger' as const, mode: 'par_jour' as const, montant: etranger },
    ];
    for (const b of baremes) {
      await prisma.bareme.upsert({
        where: { gradeId_zone_dateDebut: { gradeId: grade.id, zone: b.zone, dateDebut: DATE_EFFET } },
        update: { mode: b.mode, montant: b.montant },
        create: { gradeId: grade.id, zone: b.zone, mode: b.mode, montant: b.montant, dateDebut: DATE_EFFET },
      });
    }
  }

  for (const [codeIso, nom] of PAYS) {
    await prisma.pays.upsert({ where: { codeIso }, update: { nom }, create: { codeIso, nom } });
  }

  // Compte administrateur national unique
  const roleAdmin = await prisma.role.findUniqueOrThrow({ where: { code: 'admin' } });
  if (!(await prisma.utilisateur.findFirst({ where: { roleId: roleAdmin.id } }))) {
    const motDePasse = process.env.ADMIN_INITIAL_PASSWORD || randomBytes(12).toString('base64url');
    await prisma.utilisateur.create({
      data: {
        identifiant: 'admin.national',
        nomComplet: 'Administrateur National',
        motDePasse: await argon2.hash(motDePasse, { type: argon2.argon2id }),
        roleId: roleAdmin.id,
        // Changement obligatoire à la première connexion (sauf base de tests automatiques)
        doitChangerMotDePasse: process.env.NODE_ENV !== 'test',
        juridictionId: (await prisma.juridiction.findUniqueOrThrow({ where: { code: 'CC-SIEGE' } })).id,
      },
    });
    if (!process.env.ADMIN_INITIAL_PASSWORD) {
      console.warn(`\nCompte admin.national créé. Mot de passe initial (à changer) : ${motDePasse}\n`);
    } else {
      console.warn('\nCompte admin.national créé avec ADMIN_INITIAL_PASSWORD.\n');
    }
  }

  console.log('Données de départ chargées.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
