-- Lieu de retour de chaque déplacement.
-- Les déplacements existants sont des allers-retours : le retour se fait au lieu de départ.
ALTER TABLE `deplacements` ADD COLUMN `lieu_retour` VARCHAR(120) NULL;
UPDATE `deplacements` SET `lieu_retour` = `lieu_depart`;
ALTER TABLE `deplacements` MODIFY `lieu_retour` VARCHAR(120) NOT NULL;
