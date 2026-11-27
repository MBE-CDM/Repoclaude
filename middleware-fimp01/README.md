# Middleware FIMP-01 – Intégration des impayés (Infocentre → Hub de paiement)

Le middleware EQDOM alimente chaque jour le module Impayé du Hub de paiement avec la photo des impayés arrêtés à J-1. Cette photo vient de l'Infocentre (fiche *Fiche_Unitaire_FIMP-01_Integration_Impayes_v0.1*).

C'est un **middleware passe-plat**. Il se limite à :
- l'extraction SQL ;
- le mapping et les transcodifications de la fiche ;
- les conversions techniques ;
- le contrôle de structure et de présence (oui / non) ;
- l'ACK / NACK ;
- la livraison ;
- les retours, la journalisation, les métriques et les alertes.

**Aucune règle de gestion métier** n'y figure : ni format CIN, email ou RIB, ni cohérence des montants ou des dates, ni doublon métier, ni filtrage. Ces contrôles appartiennent au Hub. Une ligne non conforme est transmise telle quelle et journalisée.

Stack : Java 17, Spring Boot 3.4, Spring Batch 5 (chunks, curseur JDBC en streaming), OpenCSV, sshj, Spring AMQP, Micrometer, Logback JSON.

## Trois patterns d'échange vers le Hub

Le tronc commun (extraction → mapping → contrôles → fichier photo canonique → réconciliation) est identique pour les trois patterns. Le pattern se choisit par configuration : `fimp01.pattern`, ou la variable `FIMP01_PATTERN`.

| | Pattern 1 – `RABBITMQ_JSON` | Pattern 2 – `REST_JSON` | Pattern 3 – `BATCH_CSV` |
|---|---|---|---|
| Mode | **Asynchrone** | **Synchrone** | **Asynchrone** |
| Transport | AMQP 0-9-1, confirmations éditeur et `mandatory` | HTTPS, OAuth2 client credentials, bearer ou clé d'API | SFTP (clé SSH) ou Axway CFT (`CFTUTL SEND`) |
| Contenu | `DEBUT_PHOTO`, puis `LOT` ×n, puis `FIN_PHOTO` (JSON) | `PUT` photo, puis `POST` lots, puis `POST` clôture (JSON) | `impayes_YYYYMMDD.csv` (27 colonnes) |
| ACK | Toutes les publications confirmées et routées | Réponses 2xx | `.csv` renommé présent, avec la bonne taille ; ou CFT code retour 0 |
| NACK → E006 | nack, message non routé, timeout | 5xx, 429, réseau (avec retry) ; autre 4xx (sans retry) | erreur SFTP ou CFT (avec retry) |
| Bilan Hub (E007) | Message `BILAN_PHOTO` sur `fimp01.impayes.retours`, collecté plus tard | Dans la réponse des lots et de la clôture, **immédiat** | `import_impayes_errors_*` et `import_impayes_archive_*`, collectés plus tard |
| Garde « photo partielle » | Le Hub n'applique qu'à `FIN_PHOTO` | Le Hub n'applique qu'à la clôture | `.tmp` hors du masque `impayes_*.csv` |

Les contrats JSON des patterns 1 et 2 sont une **proposition** à confirmer avec l'équipe Hub. Ils sont décrits dans [docs/contrats-hub-rabbitmq-rest.md](docs/contrats-hub-rabbitmq-rest.md).

## Architecture

```
ma.eqdom.middleware.fimp01
├── config/       Fimp01Properties (toute la configuration), Fimp01Config (sources de données, choix du pattern, contrôles de démarrage)
├── extraction/   RequeteSql (.sql versionnés, paramètres liés), AttenteChargementTasklet (E001), ExtractionReader (curseur, retry, E001)
├── mapping/      ColonneHub (constante unique des 27 colonnes), MapperImpaye (table déclarative), Conversions, ExpressionsExtraction, Transcodeur
├── controle/     ControlePresence (O / C selon PHYSIQUE / MORAL), DetecteurDoublon, Anomalie (E003 / E004)
├── fichier/      PhotoCsvWriter (OpenCSV, streaming), LecteurPhoto (lecture par nom de colonne), VerificateurFichier, NommageFichier
├── livraison/    Livraison (port), MessagesJson, Tentatives (retry → E006)
│   ├── amqp/     LivraisonRabbit           (pattern 1)
│   ├── rest/     LivraisonRest             (pattern 2)
│   └── fichier/  LivraisonBatchCsv + TransportSftp | TransportCft   (pattern 3)
├── retours/      RetoursService (E007, réconciliation après intégration, alerte au-delà du seuil)
├── job/          Fimp01JobConfig (Spring Batch), ImpayeProcessor, PhotoItemWriter, FinalisationTasklet, LivraisonService, Repertoires, EtatPhoto
├── supervision/  CodeErreur (E001…E007), Fimp01Exception, AlerteService (journal + webhook), Metriques (Micrometer), Masquage
└── exploitation/ Fimp01Service, LigneDeCommande (CLI ordonnanceur), ExploitationController (profil « service »)
```

### Séquence (fiche § 4, étendue aux trois patterns)

```
Ordonnanceur   Middleware FIMP01                                    Infocentre          Hub de paiement
    │ lancement J ─►│
    │               │ step attenteChargement ── disponibilité J-1 ──►│  (retry jusqu'à l'heure limite, sinon E001 : aucun envoi)
    │               │ step extractionPhoto  ── SELECT … DATEXT=J-1 ─►│  (curseur, chunks de 1000, retry 1/3/9 min, sinon E001)
    │               │   mapping 27 colonnes + transco, contrôles oui/non (E003/E004 journalisées, ligne transmise)
    │               │   écriture impayes_YYYYMMDD.csv.tmp (local)
    │               │ step finalisation
    │               │   0 ligne → E002, rien n'est envoyé
    │               │   contrôle structure + réconciliation (lignes, Σ restant dû) → sinon E005
    │               │   .tmp → .csv local + archive ; livraison selon le pattern ─────────────────────────────►│
    │               │     P1 : DEBUT/LOT…/FIN confirmés      P2 : PUT/POST lots/clôture → bilan     P3 : .tmp → renommage .csv (SFTP) / CFT SEND
    │               │   NACK après 3 tentatives → E006, photo conservée (--redeposer)
    │ --retours ───►│ collecte du bilan (P1 file, P3 fichiers retour ; P2 déjà reçu) ◄──────────────────────│
    │               │   livrées = intégrées + rejetées ; rejets journalisés (E007) ; alerte si taux > seuil
```

### Choix de conception

- **Un fichier photo canonique pour les trois patterns.** La photo est écrite en streaming, puis contrôlée et réconciliée *avant* tout envoi. P1 et P2 la relisent en streaming pour construire leurs lots. Rien de partiel ni de non réconcilié n'atteint le Hub, et le redépôt est identique pour les trois patterns.
- **Streaming de bout en bout** (curseur JDBC `fetchSize`, chunks, OpenCSV bufferisé). 500 000 lignes passent en 22 s avec un pic de 192 Mo, sous `-Xmx512m` (`VolumetrieIT`).
- **Tri en base** (`ORDER BY NUMCNT, NUMECH, TYPECH`). Il garantit un rejeu identique octet pour octet, et rend les doublons d'`id_impaye` adjacents : ils sont détectés à mémoire constante.
- **Métadonnées Spring Batch dans une H2 embarquée**, séparée de l'Infocentre. Le compte Infocentre reste en lecture seule (`readOnly`), et rien n'est écrit chez la source.

## Lancement, rejeu, redépôt

```bash
mvn package                                     # tests compris (Docker requis pour Testcontainers)
export INFOCENTRE_URL=jdbc:oracle:thin:@//… INFOCENTRE_USER=… INFOCENTRE_PASSWORD=…   # + secrets du pattern choisi
java -jar target/middleware-fimp01-0.1.0.jar --spring.profiles.active=recette                       # photo J-1
java -jar target/middleware-fimp01-0.1.0.jar --spring.profiles.active=recette --date-arrete=2025-01-24   # rejeu (RT08)
java -jar target/middleware-fimp01-0.1.0.jar --spring.profiles.active=recette --redeposer=20250124      # redépôt à l'identique (RT07)
java -jar target/middleware-fimp01-0.1.0.jar --spring.profiles.active=recette --retours=20250124        # collecte du bilan Hub (E007)
java -jar target/middleware-fimp01-0.1.0.jar --purger                                                    # rétention 90 jours
```

**Code de sortie pour l'ordonnanceur :** `0` OK · `10` E001 · `11` E002 · `12` E005 · `13` E006 · `14` E007 (lignes rejetées par le Hub).

**Profil `service`** (`--spring.profiles.active=prod,service`) : expose `POST /exploitation/fimp01/{lancer|redeposer/{date}|retours/{date}}`, `GET /exploitation/fimp01/photos/{date}` et actuator (`/actuator/prometheus`).

**Image :** `docker build -t middleware-fimp01 .`. Les secrets sont injectés à l'exécution, et `/var/lib/fimp01` doit être monté sur un volume chiffré.

## Paramètres principaux (`application.yml`, `application-{dev,int,recette,preprod,prod}.yml`)

| Clé | Rôle | Défaut |
|---|---|---|
| `fimp01.pattern` | `RABBITMQ_JSON` \| `REST_JSON` \| `BATCH_CSV` | `BATCH_CSV` |
| `fimp01.extraction.date-arrete` | Date forcée (rejeu) ; vide = J-1 dans `fuseau-horaire` | vide |
| `fimp01.extraction.codes-societe` | **Liste** des codes société | `[EQD]` |
| `fimp01.extraction.attente-chargement.heure-limite` / `.intervalle` | Attente du chargement Infocentre | *TODO PO-06* / `10m` |
| `fimp01.extraction.retry` | Tentatives et délais SQL | `3`, `[1m,3m,9m]` |
| `fimp01.extraction.requete` / `requete-disponibilite` | Fichiers SQL | `classpath:sql/…` |
| `fimp01.infocentre.*` | URL, compte de service en lecture seule, noms physiques des tables | *TODO PO-06* |
| `fimp01.fichier.separateur` / `encodage` / `fin-de-ligne` | Format CSV | `;` / `UTF-8` (*PO-07*) / `CRLF` |
| `fimp01.fichier.colonne-supplementaire` | 28e colonne, **retirée** (PO-01) ; rétablissable sans code | vide |
| `fimp01.conversion.indicatif-telephone` | `0XXXXXXXXX` → `+212XXXXXXXXX` | `+212` |
| `fimp01.transco.*` | Tables du § 7 | voir le fichier (*PO-08*) |
| `fimp01.batch-csv.transport` / `.sftp.*` / `.cft.*` / `.retry` | Pattern 3 | `SFTP` |
| `fimp01.rabbitmq.*` + `spring.rabbitmq.*` | Pattern 1 : exchange, routing key, taille des lots, file de retours | `hub.paiement.impayes` / `impayes.photo` / `500` |
| `fimp01.rest.*` | Pattern 2 : URL, chemins, taille des lots, timeout, authentification | OAuth2 |
| `fimp01.archive.retention-jours` | Purge | `90` |
| `fimp01.supervision.webhook-alerte` / `seuil-rejet` | Alertes | vide / `0.05` |

## Catalogue des erreurs (enum `CodeErreur`)

| Code | Niveau | Cause | Traitement | Rejeu | Sortie |
|---|---|---|---|---|---|
| FIMP01-E001 | Extraction | Infocentre non chargé, indisponible ou erreur SQL | Attente jusqu'à l'heure limite ; retry 1/3/9 min ; arrêt sans envoi, alerte | Relance sur la même date | 10 |
| FIMP01-E002 | Extraction | 0 ligne | Aucun envoi, alerte | Relance après analyse | 11 |
| FIMP01-E003 | Ligne | Obligatoire absent, conversion impossible, doublon d'id_impaye | Ligne transmise, journalisée | Correction à la source | – |
| FIMP01-E004 | Ligne | Valeur hors table de transco | Ligne transmise sans valeur, journalisée | Après mise à jour de la table | – |
| FIMP01-E005 | Fichier | Génération en échec, structure non conforme, réconciliation en écart | 1 régénération automatique, puis alerte | Relance | 12 |
| FIMP01-E006 | Transport | SFTP, CFT, broker ou API indisponible ou refusant (NACK) | 3 tentatives, alerte, photo conservée | `--redeposer` | 13 |
| FIMP01-E007 | Hub | Lignes rejetées par le Hub, ou écart livrées ≠ intégrées + rejetées | Rejets journalisés, alerte au-delà du seuil | Correction à la source | 14 |

## Matrice de traçabilité

| Règle de la fiche | Implémentation | Tests |
|---|---|---|
| RT01 Extraction J-1, liste de codes société, photo complète | `extraction.sql`, `RequeteSql`, `Fimp01Service.dateArrete` | `RequeteSqlTest`, `BatchCsvSftpIT.at01_…_at07` (sociétés EQD et EQ2 incluses, OTH et autre date exclues) |
| RT01 LEFT JOIN (ligne sans référentiel conservée) | `extraction.sql` | `BatchCsvSftpIT.res03_…` (contrat 4004), `MapperImpayeTest.ligneSansReferentiel…` |
| RT02 1 ligne → 1 ligne | `ImpayeProcessor` (aucun filtre) | `BatchCsvSftpIT.res03_…` (doublon transmis deux fois) |
| RT03 Mapping § 6 | `MapperImpaye` (table déclarative) | `MapperImpayeTest`, `GoldenFileTest.csvOctetPourOctet` |
| RT04 Conversions montants et dates | `Conversions` | `ConversionsTest` |
| RT05 Contrôle de présence, ligne transmise | `ControlePresence` | `MapperImpayeTest.personne*`, `…ligneSansReferentiel…` |
| RT06 Fichier vide → aucun envoi (E002) | `FinalisationTasklet` | `BatchCsvSftpIT.res02_…` |
| RT07 Nom, entête, dépôt atomique, redépôt | `NommageFichier`, `EnteteHub`, `TransportSftp`, `Fimp01Service.redeposer` | `GoldenFileTest`, `BatchCsvSftpIT.at01…` (seul le `.tmp` est écrit), `res04_…`, `BatchCsvCftIT`, `RabbitJsonIT.messageNonRoute…` |
| RT08 Rejeu idempotent | Tri SQL, mapping pur, `--date-arrete` | `BatchCsvSftpIT.res05_…` (octet pour octet) |
| E001 | `AttenteChargementTasklet`, `ExtractionReader` | `BatchCsvSftpIT.res01_…`, `ExtractionErreurIT` (retry 1 min, 3 min) |
| E002 | `FinalisationTasklet` | `BatchCsvSftpIT.res02_…` |
| E003 / E004 | `MapperImpaye.Calcul`, `ControlePresence`, `DetecteurDoublon` | `MapperImpayeTest`, `BatchCsvSftpIT.res03_…` |
| E005 | `FinalisationTasklet` (structure, réconciliation), `PhotoItemWriter` | `VerificateurFichier` couvert par tous les IT ; régénération dans `Fimp01Service.lancer` |
| E006 | `Tentatives` + les 3 livraisons | `res04_…` (SFTP), `BatchCsvCftIT.cftEnEchec…`, `RabbitJsonIT.messageNonRoute…`, `RestJsonIT.refus4xx…` |
| E007 | `RetoursService` | `at06_…` (fichiers retour), `RabbitJsonIT` (BILAN_PHOTO), `RestJsonIT` (bilan synchrone) |
| Réconciliation avant dépôt / après retour | `FinalisationTasklet` / `RetoursService` | IT nominaux (`sommeRestantDu`), `at06_…` |
| Données sensibles masquées (§ 10, E2E-04) | `ImpayeProcessor`, `RetoursService` (identifiants techniques uniquement), `Masquage` | `BatchCsvSftpIT.at01…` (sortie de logs capturée) |
| Volumétrie (E2E-03) | Curseur, chunks, streaming | `VolumetrieIT` (500 000 lignes) |
| Patterns 1 / 2 / 3 | `LivraisonRabbit` / `LivraisonRest` / `LivraisonBatchCsv` | `RabbitJsonIT` / `RestJsonIT` / `BatchCsvSftpIT`, `BatchCsvCftIT` |

**Couverture des colonnes.** Chaque colonne (`ColonneHub`, 27) a sa règle dans `MapperImpaye` et est vérifiée par `GoldenFileTest.csvOctetPourOctet`. Les colonnes conditionnelles sont vérifiées par `MapperImpayeTest.personneMorale…` et `…Physique…`. La transcodification de `type_impaye` et `type_produit`, y compris DDT, est vérifiée par `MapperImpayeTest.transco…` et `decheance…`. Les expressions `statut_impaye` et `nb_jours_impaye` sont couvertes par `ConversionsTest.expressionsExtraction` et `MapperImpayeTest.expressionsFournies…`.

## Décisions projet appliquées

1. **Contrats RabbitMQ et REST :** la proposition du middleware est retenue (voir `docs/`). Elle reste à confirmer côté Hub.
2. **Colonne 28 (PO-01) :** retirée. Le fichier compte 27 colonnes. Le CI du Hub en annonce 28 : la colonne peut être rétablie par `fimp01.fichier.colonne-supplementaire`.
3. **Téléphone :** converti au format international (`0600000000` → `+212600000000`). C'est la seule mise en forme appliquée ; les autres formats sont transmis tels quels.
4. **id_impaye en double :** les deux lignes sont transmises et une E003 est journalisée. Le Hub décide.
5. Le prototype TypeScript est remplacé par ce projet Java.

## Points ouverts (paramétrés, non tranchés dans le code)

| Point | État dans le code |
|---|---|
| PO-01 Colonne 28 | Retirée ; `colonne-supplementaire` disponible |
| PO-02 Clé de doublon Hub ; NUMECH sur 7 chiffres | `numero_echeance` sur 4 chiffres **minimum**, sans troncature |
| PO-03 Exemple du CI Hub incohérent | Golden file construit avec `Doe` / `John` en source, car le mapping est « direct » sans changement de casse |
| PO-04 Montant initial = MNTIMP | Règle de la colonne `MONTANT_INITIAL_ECHEANCE` (une ligne à changer) |
| PO-05 Statut et nb_jours portés par une vue | Les alias `STATUT_IMPAYE` et `NB_JOURS_IMPAYE` sont prioritaires s'ils sont présents |
| PO-06 Tables, compte de service, heure limite, statut de chargement | `fimp01.infocentre.table-*`, `heure-limite`, `disponibilite.sql`. Par défaut, « au moins une ligne à J-1 » : une table de statut de chargement est **recommandée**, sans quoi une extraction vide remonte en E001 plutôt qu'en E002 |
| PO-07 Répertoires SFTP et encodage | `repertoire-depot`, `repertoire-retours`, `encodage` |
| PO-08 Valeurs de type_produit ; devises ≠ MAD | `fimp01.transco.type-produit` ; aucune règle sur CODDEV (ce serait une règle métier) |
| PO-09 Entêtes complets des fichiers retour, valeur de `{source}` | Lecture par nom de colonne ; colonnes inconnues ignorées |
| Infocentre (SGBD) | Pilotes Oracle, DB2 et PostgreSQL embarqués ; tests sur PostgreSQL |

## Tests

```bash
mvn test        # 43 tests : unitaires, golden files, intégration des 3 patterns (Testcontainers PostgreSQL et RabbitMQ, SFTP MINA, WireMock, faux CFT), volumétrie 500 000 lignes
```

Voir aussi le [runbook d'exploitation](docs/RUNBOOK.md).
