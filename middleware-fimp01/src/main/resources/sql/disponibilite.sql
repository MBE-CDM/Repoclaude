-- L'Infocentre est considéré comme chargé pour la date d'arrêté si des impayés existent à cette date OU à une date
-- postérieure (chargement de J-1 terminé, ou rejeu d'une date passée).
-- Conséquences :
--   * rejeu d'une date passée sans impayé → E002 (extraction vide), et non E001 ;
--   * jour courant sans aucune ligne → E001 (indiscernable d'un chargement non terminé, aucun envoi dans les deux cas).
-- TODO PO-06 : remplacer par la table de statut du chargement nocturne si elle existe (lève toute ambiguïté).
SELECT COUNT(*) FROM ${table-impayes} WHERE DATEXT >= :dateArrete AND CODSOC IN (:codesSociete)
