-- Périmètre des comptes "responsable" par chambre / section / groupe.
-- Aucune ligne pour un compte = toute sa juridiction (comportement inchangé pour les comptes existants).
CREATE TABLE `utilisateur_service` (
    `utilisateur_id` INTEGER NOT NULL,
    `service_id` INTEGER NOT NULL,

    INDEX `utilisateur_service_service_id_fkey`(`service_id`),
    PRIMARY KEY (`utilisateur_id`, `service_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `utilisateur_service` ADD CONSTRAINT `utilisateur_service_utilisateur_id_fkey` FOREIGN KEY (`utilisateur_id`) REFERENCES `utilisateurs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `utilisateur_service` ADD CONSTRAINT `utilisateur_service_service_id_fkey` FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Chambre / section de l'agent au moment de la mission (copie, comme la juridiction et le grade).
-- Les ordres existants reprennent la chambre / section actuelle de leur agent.
ALTER TABLE `ordres_mission` ADD COLUMN `service_id` INTEGER NULL;
UPDATE `ordres_mission` o JOIN `fonctionnaires` f ON f.`id` = o.`fonctionnaire_id` SET o.`service_id` = f.`service_id`;
CREATE INDEX `ordres_mission_service_id_fkey` ON `ordres_mission`(`service_id`);
ALTER TABLE `ordres_mission` ADD CONSTRAINT `ordres_mission_service_id_fkey` FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
