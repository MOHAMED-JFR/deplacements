-- Sécurité des comptes :
--  - version_session : augmente à chaque changement de mot de passe ou désactivation (déconnecte partout)
--  - doit_changer_mot_de_passe : changement obligatoire à la prochaine connexion (compte nouveau ou réinitialisé)
ALTER TABLE `utilisateurs`
    ADD COLUMN `version_session` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `doit_changer_mot_de_passe` BOOLEAN NOT NULL DEFAULT false;
