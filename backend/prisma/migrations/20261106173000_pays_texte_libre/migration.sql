-- Le pays de destination devient un texte libre.
-- Ordre sûr : 1) nouvelle colonne, 2) copie des noms existants, 3) suppression de l'ancien lien.
ALTER TABLE `ordres_mission` ADD COLUMN `pays_destination` VARCHAR(100) NULL;

UPDATE `ordres_mission` o
JOIN `pays` p ON p.`id` = o.`pays_id`
SET o.`pays_destination` = p.`nom`;

ALTER TABLE `ordres_mission` DROP FOREIGN KEY `ordres_mission_pays_id_fkey`;
DROP INDEX `ordres_mission_pays_id_fkey` ON `ordres_mission`;
ALTER TABLE `ordres_mission` DROP COLUMN `pays_id`;
