-- La ville de « Fait à … » ne se saisit plus sur le compte : elle vient de l'agent lié au compte,
-- sinon de la juridiction du compte, sinon du siège.
ALTER TABLE `utilisateurs` DROP COLUMN `ville`;

-- Ordres dont la ville était restée vide (compte sans juridiction)
UPDATE `ordres_mission` o
  JOIN `utilisateurs` u ON u.`id` = o.`cree_par`
  LEFT JOIN `fonctionnaires` f ON f.`id` = u.`fonctionnaire_id`
  LEFT JOIN `juridictions` jf ON jf.`id` = f.`juridiction_id`
  LEFT JOIN `juridictions` ju ON ju.`id` = u.`juridiction_id`
  SET o.`lieu_emission` = COALESCE(
    f.`residence`, jf.`ville`, ju.`ville`,
    (SELECT s.`ville` FROM `juridictions` s WHERE s.`type` = 'siege' ORDER BY s.`id` LIMIT 1)
  )
  WHERE o.`lieu_emission` IS NULL;
