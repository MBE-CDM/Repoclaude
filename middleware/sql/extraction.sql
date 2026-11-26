-- FIMP-01 – CI-IMP-A : extraction des impayés arrêtés à J-1 (photo complète, aucun différentiel).
-- Binds : :dateExtraction (DATEXT, SSAAMMJJ), :codesSociete (liste), :moisHistorisation (DATSTH, AAAAMM).
-- Les noms physiques des tables et colonnes des référentiels sont à confirmer (PO-06) :
-- seuls les ALIAS en sortie constituent le contrat lu par le Middleware.
-- LEFT JOIN : une ligne d'impayé sans référentiel n'est jamais perdue ; elle est transmise et journalisée (E003).
SELECT
  i.CODSOC, i.NUMCNT, i.DATECH, i.NUMECH, i.CODDEV, i.MNTIMP, i.MNTREG, i.RSTRGL, i.DATIMP, i.TYPECH, i.ATYPEC, i.DATEXT,
  c.NUM_DOSSIER      AS DOSSIER,
  c.CODE_PRODUIT     AS CODE_PRODUIT,
  c.CODE_AGENT       AS CODE_AGENT,
  c.AGENCE           AS AGENCE_ORIGINE,
  c.DATE_SIGNATURE   AS DATE_SIGNATURE,
  c.RIB_PRELEVEMENT  AS RIB_PRELEVEMENT,
  t.NATURE_PERSONNE  AS NATURE_PERSONNE,
  t.NOM              AS NOM,
  t.PRENOM           AS PRENOM,
  t.RAISON_SOCIALE   AS RAISON_SOCIALE,
  t.CIN              AS CIN,
  t.RC               AS RC,
  t.CENTRE_RC        AS CENTRE_RC,
  t.EMAIL            AS EMAIL,
  t.TELEPHONE        AS TELEPHONE,
  t.RIB_PRINCIPAL    AS RIB_PRINCIPAL
FROM STAPCNT i
LEFT JOIN REF_CONTRAT c ON c.NUMCNT = i.NUMCNT
LEFT JOIN REF_TIERS   t ON t.ID_TIERS = c.ID_TIERS
WHERE i.DATEXT = :dateExtraction
  AND i.CODSOC IN (:codesSociete)
  -- AND i.DATSTH = :moisHistorisation   -- à activer si la table conserve plusieurs historisations
ORDER BY i.NUMCNT, i.DATECH, i.NUMECH, i.TYPECH
