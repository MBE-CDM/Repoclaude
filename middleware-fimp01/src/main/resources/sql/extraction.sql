-- FIMP-01 – CI-IMP-A : photo complète des impayés arrêtés à J-1 (RT01).
-- Filtre : DATEXT = :dateArrete AND CODSOC IN (:codesSociete) – rien d'autre (tous contrats, toutes personnes).
-- LEFT JOIN : une ligne d'impayé sans référentiel reste dans la photo, colonnes vides (le Hub la rejettera).
-- Les ALIAS en sortie sont le contrat lu par le Middleware ; les colonnes des référentiels sont à confirmer (TODO PO-06).
-- Tri NUMCNT, NUMECH, TYPECH : rejeu identique octet pour octet et doublons d'id_impaye adjacents (détection en streaming).
-- Les expressions statut_impaye / nb_jours_impaye (PO-05) peuvent être ajoutées ici ou par une vue :
--   alias STATUT_IMPAYE et NB_JOURS_IMPAYE (prioritaires sur le calcul du Middleware).
SELECT
  i.CODSOC, i.NUMCNT, i.DATECH, i.NUMECH, i.CODDEV, i.MNTIMP, i.MNTREG, i.RSTRGL, i.DATIMP, i.TYPECH, i.ATYPEC, i.DATEXT,
  c.NUM_DOSSIER     AS DOSSIER,
  c.CODE_PRODUIT    AS CODE_PRODUIT,
  c.CODE_AGENT      AS CODE_AGENT,
  c.AGENCE_ORIGINE  AS AGENCE_ORIGINE,
  c.DATE_SIGNATURE  AS DATE_SIGNATURE,
  c.RIB_PRELEVEMENT AS RIB_PRELEVEMENT,
  t.NATURE_PERSONNE AS NATURE_PERSONNE,
  t.NOM             AS NOM,
  t.PRENOM          AS PRENOM,
  t.RAISON_SOCIALE  AS RAISON_SOCIALE,
  t.CIN             AS CIN,
  t.RC              AS RC,
  t.CENTRE_RC       AS CENTRE_RC,
  t.EMAIL           AS EMAIL,
  t.TELEPHONE       AS TELEPHONE,
  t.RIB_PRINCIPAL   AS RIB_PRINCIPAL
FROM ${table-impayes} i
LEFT JOIN ${table-contrat} c ON c.NUMCNT = i.NUMCNT
LEFT JOIN ${table-tiers}   t ON t.ID_TIERS = c.ID_TIERS
WHERE i.DATEXT = :dateArrete
  AND i.CODSOC IN (:codesSociete)
ORDER BY i.NUMCNT, i.NUMECH, i.TYPECH, i.DATECH
