-- « Fait à … » de l'ordre de mission : ville du compte qui crée l'ordre (et non celle de l'agent en mission).
-- Ville du compte : facultative si le compte a une juridiction (sa ville est alors utilisée).
ALTER TABLE `utilisateurs` ADD COLUMN `ville` VARCHAR(80) NULL;

-- Ville copiée dans l'ordre à sa création. Les ordres existants reprennent la ville de la juridiction de leur créateur ;
-- vide si ce compte n'a pas encore de ville.
ALTER TABLE `ordres_mission` ADD COLUMN `lieu_emission` VARCHAR(120) NULL;
UPDATE `ordres_mission` o
  JOIN `utilisateurs` u ON u.`id` = o.`cree_par`
  JOIN `juridictions` j ON j.`id` = u.`juridiction_id`
  SET o.`lieu_emission` = j.`ville`;
