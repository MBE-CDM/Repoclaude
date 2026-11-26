-- Infocentre chargé pour la date d'arrêté si au moins une ligne existe (à remplacer par la table de statut de chargement si elle existe, PO-06).
SELECT COUNT(*) AS nb FROM STAPCNT WHERE DATEXT = :dateExtraction AND CODSOC IN (:codesSociete)
