-- Nouveau mode de règlement : espèces (les valeurs existantes sont conservées).
ALTER TABLE `ordres_mission` MODIFY `mode_reglement` ENUM('especes', 'virement', 'cheque') NOT NULL;
