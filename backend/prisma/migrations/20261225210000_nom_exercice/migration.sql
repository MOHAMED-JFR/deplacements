-- Nom libre d'un exercice (ex : « Budget 2026 — Loi de finances ») ; vide = « Exercice 2026 ». L'année ne change jamais.
ALTER TABLE `exercices` ADD COLUMN `nom` VARCHAR(80) NULL;
