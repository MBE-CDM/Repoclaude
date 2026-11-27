-- Infocentre chargé pour la date d'arrêté : au moins une ligne présente.
-- TODO PO-06 : remplacer par la table de statut du chargement nocturne si elle existe.
SELECT COUNT(*) FROM ${table-impayes} WHERE DATEXT = :dateArrete AND CODSOC IN (:codesSociete)
