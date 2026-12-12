-- Le périmètre d'un responsable désigne désormais les chambres / sections par leur nom :
-- « Première Chambre » couvre la Première Chambre de chaque juridiction du périmètre
-- (de toutes les juridictions si le compte n'est rattaché à aucune).
CREATE TABLE `utilisateur_perimetre_service` (
    `utilisateur_id` INTEGER NOT NULL,
    `nom_service` VARCHAR(160) NOT NULL,

    PRIMARY KEY (`utilisateur_id`, `nom_service`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `utilisateur_perimetre_service` ADD CONSTRAINT `utilisateur_perimetre_service_utilisateur_id_fkey` FOREIGN KEY (`utilisateur_id`) REFERENCES `utilisateurs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Reprise des choix déjà faits (par identifiant de service) sous forme de noms
INSERT IGNORE INTO `utilisateur_perimetre_service` (`utilisateur_id`, `nom_service`)
  SELECT us.`utilisateur_id`, s.`nom` FROM `utilisateur_service` us JOIN `services` s ON s.`id` = us.`service_id`;

DROP TABLE `utilisateur_service`;
