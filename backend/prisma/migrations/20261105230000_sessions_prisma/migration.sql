-- Les sessions sont désormais gérées par Prisma (src/session.ts).
-- L'ancienne table créée par express-mysql-session est remplacée :
-- seules des sessions de connexion y sont stockées (les utilisateurs devront se reconnecter une fois).
DROP TABLE IF EXISTS `sessions`;

CREATE TABLE `sessions` (
    `session_id` VARCHAR(128) NOT NULL,
    `expires` INTEGER UNSIGNED NOT NULL,
    `data` MEDIUMTEXT NULL,

    INDEX `sessions_expires_idx`(`expires`),
    PRIMARY KEY (`session_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
