-- Crédits annuels des indemnités (intérieures / étrangères), pour toute la Cour.
-- Un exercice par année ouverte ; ses crédits sont la somme de mouvements jamais modifiés (ouverture, augmentations, diminutions).
CREATE TABLE `exercices` (
    `annee` SMALLINT NOT NULL,
    `cloture_le` DATETIME(3) NULL,
    `cloture_par` INTEGER NULL,
    `cree_par` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`annee`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `credits_mouvements` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `annee` SMALLINT NOT NULL,
    `zone` ENUM('interieur', 'etranger') NOT NULL,
    `montant` DECIMAL(14, 2) NOT NULL,
    `motif` VARCHAR(255) NOT NULL,
    `cree_par` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `credits_mouvements_annee_zone_idx`(`annee`, `zone`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `exercices` ADD CONSTRAINT `exercices_cloture_par_fkey` FOREIGN KEY (`cloture_par`) REFERENCES `utilisateurs`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `exercices` ADD CONSTRAINT `exercices_cree_par_fkey` FOREIGN KEY (`cree_par`) REFERENCES `utilisateurs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `credits_mouvements` ADD CONSTRAINT `credits_mouvements_annee_fkey` FOREIGN KEY (`annee`) REFERENCES `exercices`(`annee`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `credits_mouvements` ADD CONSTRAINT `credits_mouvements_cree_par_fkey` FOREIGN KEY (`cree_par`) REFERENCES `utilisateurs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Total engagé par année et par régime
CREATE INDEX `ordres_mission_annee_zone_statut_idx` ON `ordres_mission`(`annee`, `zone`, `statut`);

-- Nouveau droit, réservé à l'administrateur national (qui a tous les droits)
INSERT IGNORE INTO `permissions` (`code`, `libelle`) VALUES ('credits.gerer', 'Gérer les crédits annuels et la clôture');
