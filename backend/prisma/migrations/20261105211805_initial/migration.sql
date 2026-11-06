-- CreateTable
CREATE TABLE `roles` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` ENUM('admin', 'responsable_admin', 'responsable') NOT NULL,
    `libelle` VARCHAR(120) NOT NULL,

    UNIQUE INDEX `roles_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `permissions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(60) NOT NULL,
    `libelle` VARCHAR(160) NOT NULL,

    UNIQUE INDEX `permissions_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `role_permission` (
    `role_id` INTEGER NOT NULL,
    `permission_id` INTEGER NOT NULL,

    PRIMARY KEY (`role_id`, `permission_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `utilisateur_permission` (
    `utilisateur_id` INTEGER NOT NULL,
    `permission_id` INTEGER NOT NULL,

    PRIMARY KEY (`utilisateur_id`, `permission_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `juridictions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(30) NOT NULL,
    `nom` VARCHAR(160) NOT NULL,
    `ville` VARCHAR(80) NOT NULL,
    `type` ENUM('siege', 'crc') NOT NULL,
    `actif` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `juridictions_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `services` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `juridiction_id` INTEGER NOT NULL,
    `nom` VARCHAR(160) NOT NULL,
    `actif` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `services_juridiction_id_nom_key`(`juridiction_id`, `nom`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `grades` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(40) NOT NULL,
    `libelle` VARCHAR(160) NOT NULL,
    `corps` ENUM('fonctionnaire', 'magistrat') NOT NULL,
    `ordre_affichage` INTEGER NOT NULL DEFAULT 0,
    `actif` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `grades_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `baremes` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `grade_id` INTEGER NOT NULL,
    `zone` ENUM('interieur', 'etranger') NOT NULL,
    `mode` ENUM('par_taux', 'par_jour') NOT NULL,
    `montant` DECIMAL(10, 2) NOT NULL,
    `date_debut` DATE NOT NULL,
    `date_fin` DATE NULL,
    `reference_texte` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `baremes_grade_id_zone_date_debut_key`(`grade_id`, `zone`, `date_debut`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fonctionnaires` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `ppr` VARCHAR(20) NOT NULL,
    `cin` VARCHAR(20) NOT NULL,
    `nom` VARCHAR(80) NOT NULL,
    `prenom` VARCHAR(80) NOT NULL,
    `grade_id` INTEGER NOT NULL,
    `juridiction_id` INTEGER NOT NULL,
    `service_id` INTEGER NULL,
    `residence` VARCHAR(80) NULL,
    `situation_familiale` ENUM('celibataire', 'marie', 'divorce', 'veuf') NULL,
    `rib` VARCHAR(24) NULL,
    `actif` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `fonctionnaires_ppr_key`(`ppr`),
    UNIQUE INDEX `fonctionnaires_cin_key`(`cin`),
    INDEX `fonctionnaires_nom_prenom_idx`(`nom`, `prenom`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `utilisateurs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `identifiant` VARCHAR(60) NOT NULL,
    `nom_complet` VARCHAR(160) NOT NULL,
    `mot_de_passe` VARCHAR(255) NOT NULL,
    `role_id` INTEGER NOT NULL,
    `juridiction_id` INTEGER NULL,
    `fonctionnaire_id` INTEGER NULL,
    `actif` BOOLEAN NOT NULL DEFAULT true,
    `tentatives_echouees` INTEGER NOT NULL DEFAULT 0,
    `bloque_jusqua` DATETIME(3) NULL,
    `derniere_connexion_le` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `utilisateurs_identifiant_key`(`identifiant`),
    UNIQUE INDEX `utilisateurs_fonctionnaire_id_key`(`fonctionnaire_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pays` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code_iso` CHAR(2) NOT NULL,
    `nom` VARCHAR(100) NOT NULL,

    UNIQUE INDEX `pays_code_iso_key`(`code_iso`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `compteurs_numero` (
    `juridiction_id` INTEGER NOT NULL,
    `annee` SMALLINT NOT NULL,
    `dernier_numero` INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY (`juridiction_id`, `annee`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ordres_mission` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `uid` CHAR(26) NOT NULL,
    `numero` VARCHAR(60) NULL,
    `numero_tracabilite` VARCHAR(30) NULL,
    `annee` SMALLINT NOT NULL,
    `juridiction_id` INTEGER NOT NULL,
    `fonctionnaire_id` INTEGER NOT NULL,
    `grade_id` INTEGER NOT NULL,
    `date_ordre` DATE NOT NULL,
    `zone` ENUM('interieur', 'etranger') NOT NULL,
    `pays_id` INTEGER NULL,
    `objet` TEXT NOT NULL,
    `mode_reglement` ENUM('virement', 'cheque') NOT NULL,
    `statut` ENUM('brouillon', 'enregistre', 'vise', 'regle') NOT NULL DEFAULT 'brouillon',
    `total_sejour` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `total_transport` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `total_annexes` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `total_net` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `cree_par` INTEGER NOT NULL,
    `enregistre_par` INTEGER NULL,
    `enregistre_le` DATETIME(3) NULL,
    `vise_par` INTEGER NULL,
    `vise_le` DATETIME(3) NULL,
    `regle_par` INTEGER NULL,
    `regle_le` DATETIME(3) NULL,
    `supprime_par` INTEGER NULL,
    `deleted_at` DATETIME(3) NULL,
    `motif_suppression` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ordres_mission_uid_key`(`uid`),
    UNIQUE INDEX `ordres_mission_numero_key`(`numero`),
    UNIQUE INDEX `ordres_mission_numero_tracabilite_key`(`numero_tracabilite`),
    INDEX `ordres_mission_juridiction_id_annee_idx`(`juridiction_id`, `annee`),
    INDEX `ordres_mission_statut_date_ordre_idx`(`statut`, `date_ordre`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `deplacements` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `ordre_mission_id` INTEGER NOT NULL,
    `numero_etape` SMALLINT NOT NULL,
    `lieu_depart` VARCHAR(120) NOT NULL,
    `destination` VARCHAR(120) NOT NULL,
    `depart_le` DATETIME(3) NOT NULL,
    `retour_le` DATETIME(3) NOT NULL,
    `moyen_transport` ENUM('voiture_service', 'vehicule_personnel', 'train', 'avion', 'autocar', 'autre') NOT NULL,
    `immatriculation` VARCHAR(30) NULL,
    `objet` VARCHAR(255) NULL,
    `nb_taux` SMALLINT NOT NULL DEFAULT 0,
    `nb_jours` SMALLINT NOT NULL DEFAULT 0,
    `mode_calcul` ENUM('par_taux', 'par_jour') NOT NULL,
    `montant_unitaire` DECIMAL(10, 2) NOT NULL,
    `montant_sejour` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `montant_transport` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `montant_annexes` DECIMAL(12, 2) NOT NULL DEFAULT 0,

    INDEX `deplacements_depart_le_idx`(`depart_le`),
    UNIQUE INDEX `deplacements_ordre_mission_id_numero_etape_key`(`ordre_mission_id`, `numero_etape`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `journal_audit` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `utilisateur_id` INTEGER NULL,
    `action` VARCHAR(60) NOT NULL,
    `entite` VARCHAR(60) NULL,
    `entite_id` INTEGER NULL,
    `details` JSON NULL,
    `ip` VARCHAR(45) NULL,
    `user_agent` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `journal_audit_entite_entite_id_idx`(`entite`, `entite_id`),
    INDEX `journal_audit_created_at_idx`(`created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `role_permission` ADD CONSTRAINT `role_permission_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `role_permission` ADD CONSTRAINT `role_permission_permission_id_fkey` FOREIGN KEY (`permission_id`) REFERENCES `permissions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `utilisateur_permission` ADD CONSTRAINT `utilisateur_permission_utilisateur_id_fkey` FOREIGN KEY (`utilisateur_id`) REFERENCES `utilisateurs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `utilisateur_permission` ADD CONSTRAINT `utilisateur_permission_permission_id_fkey` FOREIGN KEY (`permission_id`) REFERENCES `permissions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `services` ADD CONSTRAINT `services_juridiction_id_fkey` FOREIGN KEY (`juridiction_id`) REFERENCES `juridictions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `baremes` ADD CONSTRAINT `baremes_grade_id_fkey` FOREIGN KEY (`grade_id`) REFERENCES `grades`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fonctionnaires` ADD CONSTRAINT `fonctionnaires_grade_id_fkey` FOREIGN KEY (`grade_id`) REFERENCES `grades`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fonctionnaires` ADD CONSTRAINT `fonctionnaires_juridiction_id_fkey` FOREIGN KEY (`juridiction_id`) REFERENCES `juridictions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fonctionnaires` ADD CONSTRAINT `fonctionnaires_service_id_fkey` FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `utilisateurs` ADD CONSTRAINT `utilisateurs_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `utilisateurs` ADD CONSTRAINT `utilisateurs_juridiction_id_fkey` FOREIGN KEY (`juridiction_id`) REFERENCES `juridictions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `utilisateurs` ADD CONSTRAINT `utilisateurs_fonctionnaire_id_fkey` FOREIGN KEY (`fonctionnaire_id`) REFERENCES `fonctionnaires`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `compteurs_numero` ADD CONSTRAINT `compteurs_numero_juridiction_id_fkey` FOREIGN KEY (`juridiction_id`) REFERENCES `juridictions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ordres_mission` ADD CONSTRAINT `ordres_mission_juridiction_id_fkey` FOREIGN KEY (`juridiction_id`) REFERENCES `juridictions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ordres_mission` ADD CONSTRAINT `ordres_mission_fonctionnaire_id_fkey` FOREIGN KEY (`fonctionnaire_id`) REFERENCES `fonctionnaires`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ordres_mission` ADD CONSTRAINT `ordres_mission_grade_id_fkey` FOREIGN KEY (`grade_id`) REFERENCES `grades`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ordres_mission` ADD CONSTRAINT `ordres_mission_pays_id_fkey` FOREIGN KEY (`pays_id`) REFERENCES `pays`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ordres_mission` ADD CONSTRAINT `ordres_mission_cree_par_fkey` FOREIGN KEY (`cree_par`) REFERENCES `utilisateurs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ordres_mission` ADD CONSTRAINT `ordres_mission_enregistre_par_fkey` FOREIGN KEY (`enregistre_par`) REFERENCES `utilisateurs`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ordres_mission` ADD CONSTRAINT `ordres_mission_vise_par_fkey` FOREIGN KEY (`vise_par`) REFERENCES `utilisateurs`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ordres_mission` ADD CONSTRAINT `ordres_mission_regle_par_fkey` FOREIGN KEY (`regle_par`) REFERENCES `utilisateurs`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ordres_mission` ADD CONSTRAINT `ordres_mission_supprime_par_fkey` FOREIGN KEY (`supprime_par`) REFERENCES `utilisateurs`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `deplacements` ADD CONSTRAINT `deplacements_ordre_mission_id_fkey` FOREIGN KEY (`ordre_mission_id`) REFERENCES `ordres_mission`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `journal_audit` ADD CONSTRAINT `journal_audit_utilisateur_id_fkey` FOREIGN KEY (`utilisateur_id`) REFERENCES `utilisateurs`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
