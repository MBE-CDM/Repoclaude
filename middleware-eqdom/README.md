# Middleware EQDOM – moteur de flux générique et console de test

Un **flux = une fiche unitaire**, décrite par un fichier de définition `flux/<CODE>.yml`. Le moteur est le même pour tous les flux :

```
connecteur d'entrée (CI-A)  →  contrôles du contrat  →  mapping + transcodifications  →  connecteur de sortie (CI-B)
```

Le middleware reste **passe-plat** : il fait les contrôles techniques, le mapping, les tables de correspondance du § 7, le rejet ou la transmission des non-conformes, les codes d'erreur de la fiche et la livraison. Il n'applique aucune règle de gestion métier.

## Patterns détectés à partir des contrats d'interface

Les trois patterns d'échange (et l'extraction SQL) servent de **connecteurs**, en entrée comme en sortie. Chaque fiche les combine :

| Flux | CI-A (entrée) | CI-B (sortie) | Cardinalité |
|---|---|---|---|
| **FIMP01** Intégration des impayés | Extraction SQL (Infocentre) | Batch CSV SFTP/CFT | N lignes → 1 photo |
| **FPAY01** Génération des prélèvements | RabbitMQ JSON (asynchrone) | Batch CSV SFTP + `.ok` + trailer | N messages → 1 lot |
| **FPAY05** Représentation des prélèvements | RabbitMQ JSON (asynchrone) | Batch CSV SFTP + `.ok` + trailer | N messages → 1 lot |
| **FPAY02** Sort des prélèvements | Batch CSV SFTP (lot + trailer) | API REST synchrone (A1) + compte rendu CSV | 1 lot → N appels |
| **FPAY06** Paiements reçus | API REST exposée (synchrone) | 3 API REST chaînées, reprise à l'étape | 1 appel → 3 API |

FPAY01 et FPAY05 ont le même pattern : seule la configuration change (file, nom de fichier, `REPRESENTATION`). C'est ce qui rend le moteur générique.

## Console de test

```bash
./scripts/console.sh            # ou : ./mvnw spring-boot:run -Dspring-boot.run.profiles=console
# puis ouvrir http://localhost:8090/console/
```

La console reprend la charte EQDOM. Les couleurs sont des tokens `--color-*` dans `console.css`, avec Montserrat et JetBrains Mono. Elle a un menu latéral et trois écrans d'exploitation :

- **Tableau de bord** (`#/tableau`) :
  - 5 indicateurs : messages traités, taux de succès, messages en DLQ, lots déposés, latence p95 ;
  - cartographie XLoan → Middleware → systèmes, avec l'état de chacun ;
  - alertes récentes ;
  - flux du jour.
- **Détail d'un flux** (`#/flux/FPAY01`) :
  - onglets Vue d'ensemble (chaîne de traitement en 5 étapes), Contrats d'interface, Mapping (avec la table du § 7), Lots, Planification, Historique ;
  - actions Suspendre et Clôturer le lot, chacune avec confirmation.

  Les outils de test (Tester, Connecteur, Fiche d'interface, Définition YAML) sont restés dans ce même écran.
- **Rejets / DLQ** (`#/rejets`) :
  - filtres, tableau avec sélection, export CSV ;
  - panneau de détail avec l'explication du catalogue d'erreurs et les données du message.

Les RIB, IBAN et téléphones sont masqués. Les données que l'API ne fournit pas encore (rejeu, ignorer, audit, latence, rôle…) sont listées dans [`TODO_API.md`](TODO_API.md).

Les outils de test du flux :

- **Tester :**
  - L'exemple de la fiche est pré-rempli ; tu peux le modifier ou saisir librement (JSON, lot CSV, lignes SQL).
  - Les options d'exécution sont la date de traitement, la séquence, le nom de lot et la date d'arrêté.
  - Pour les API, tu choisis les **réponses simulées** (200, 409, 422, 503…) et leur corps.
- **Résultat :**
  - les étapes ;
  - chaque unité avec son statut (ACCEPTE, REJETE, DOUBLON, TRAITE, A_REJOUER) et le **code d'erreur de la fiche** ;
  - la **trace du mapping champ par champ** ;
  - les sorties produites (fichier, sémaphore, appels API avec en-têtes, compte rendu, réponse à l'appelant) ;
  - la **comparaison avec la sortie attendue de la fiche**.
- **Fiche du flux :** contrat d'entrée, mapping, tables de correspondance, catalogue d'erreurs, points ouverts.
- **Définition YAML :** modifier, tester cette version sans l'enregistrer, puis enregistrer. Le flux est rechargé sans redémarrage.

Dans l'onglet Tester, les systèmes cibles sont **simulés** : rien n'est envoyé. Par défaut, elle n'écoute que sur `127.0.0.1`.

## Connecteurs : un listener par flux

La cible : **XLoan (CLS) publie ses messages MQ sur le connecteur du middleware**. Chaque flux a donc son connecteur, créé automatiquement à partir de sa définition (y compris pour une fiche importée). Le type de listener se déduit du connecteur d'entrée (CI-A) :

| Entrée (CI-A) | Listener | Flux | Comportement |
|---|---|---|---|
| RabbitMQ JSON | consommateur de la file de la fiche (exchange, routing key, DLX/DLQ déclarés) | FPAY-01, FPAY-05 | ACK manuel ; message conforme → **lot en cours persistant** ; doublon → ACK sans ligne ; non conforme → NACK → **DLQ** ; erreur technique → retry 1 s/3 s/9 s puis DLQ ; clôture au **cut-off** (cron) ou manuelle → fichier + trailer + `.ok` déposé (atomique, retry, redépôt) |
| Batch CSV | répertoire surveillé (lot + `.ok`) | FPAY-02 | lot déjà traité (nom ou SHA-256) ignoré ; une ligne → appels API (simulés tant que les API cibles ne sont pas livrées) ; **compte rendu** + `.ok` déposé pour l'émetteur |
| API REST | API exposée `POST /api/<chemin de la fiche>` | FPAY-06 | réponse synchrone de la fiche ; 409 si déjà intégré ; 503 si le connecteur est arrêté |
| SQL | aucun (job batch planifié) | FIMP-01 | lancé par l'ordonnanceur |

Dans la console, onglet **Connecteur** d'un flux : démarrer/arrêter le listener, compteurs (reçus, acceptés, rejetés, doublons, DLQ…), lot en cours et **Clôturer et déposer**, **injecter une entrée de test par le vrai canal** (publication RabbitMQ comme XLoan, dépôt d'un lot, appel de l'API), lecture de la DLQ, fichiers déposés (consultation, **Redéposer**) et journal.

Les données des connecteurs (lots en cours, clés de doublon, archives) sont dans `donnees-connecteurs/` et survivent au redémarrage. En local, les fichiers sont « déposés » dans `donnees-connecteurs/sftp-hub/` ; en recette, passer `MIDDLEWARE_DEPOT=SFTP` avec `HUB_SFTP_HOST`, `HUB_SFTP_USER` et `HUB_SFTP_CLE`.

Il faut un RabbitMQ pour les listeners FPAY-01/05 (Mac ou Windows, avec Docker Desktop) :

```bash
docker run -d --name rabbitmq -p 5672:5672 -p 15672:15672 rabbitmq:3.13-management
```

Administration : http://localhost:15672 (guest/guest). Autre broker : `RABBITMQ_HOST`, `RABBITMQ_PORT`, `RABBITMQ_USER`, `RABBITMQ_PASSWORD`. Le cut-off se règle dans `application-console.yml` (`middleware.connecteurs.flux.FPAY01.cutoff: "0 0 18 * * MON-FRI"`).

## Stocker et modifier les fichiers

- **Onglet Tester :** chaque fichier produit (lot, compte rendu) est modifiable. « Enregistrer dans le dépôt » l'écrit dans le dépôt local, avec son `.ok` ; « Télécharger » l'enregistre sur le poste.
- **Bouton « Fichiers » (en haut) :** liste les fichiers déposés par le middleware (`donnees-connecteurs/sftp-hub/`) et ceux qu'il a reçus (`donnees-connecteurs/sftp-middleware/`). On peut ouvrir, modifier, créer (avec ou sans `.ok`), télécharger ou supprimer un fichier. Déposer un lot modifié dans `/in/fpay-02/` avec son `.ok` le fait traiter par le connecteur FPAY-02 démarré.
- Ces dossiers se trouvent dans le dossier du projet (`middleware-eqdom/donnees-connecteurs/`). On peut aussi les ouvrir dans le Finder ou l'Explorateur Windows et modifier les fichiers avec n'importe quel éditeur.

## Ajouter une nouvelle fiche

1. Dans la console, clique sur **Importer une fiche (.docx)**.
2. Le middleware lit la fiche et en extrait :
   - **les contrats d'interface (§ 3)** : la ligne CI-…-A donne l'entrée, la ligne CI-…-B la sortie. Le connecteur se déduit du transport (RabbitMQ/AMQP, SFTP/CFT, JDBC/SQL, HTTPS/REST), ce qui donne le **pattern** et la cardinalité ;
   - **la table de mapping (§ 6)**, transformée en règles : direct, dates, centimes ou millièmes, 2 décimales, valeur par défaut, constante, vide, n premiers caractères, transcodification ;
   - **les tables de correspondance (§ 7)**, d'après les entêtes de colonnes ou d'après les valeurs de l'exemple ;
   - le contrat d'entrée, le catalogue d'erreurs, l'exemple d'entrée et de sortie, les données sensibles et les points ouverts.
3. La console affiche le pattern détecté et la liste de **ce qu'il faut vérifier** : règles marquées TODO, tables à compléter, conditions d'obligation.
4. **Teste le brouillon**, corrige le YAML si besoin, puis **enregistre**. Le flux rejoint la liste (fichier `flux-importes/<CODE>.yml`).

Résultats sur les fiches livrées :
- **FPAY-01 et FPAY-05 :** le brouillon généré automatiquement reproduit **exactement** l'exemple de la fiche, sans aucune retouche.
- **FPAY-02, FPAY-06 et FIMP-01 :** le pattern est détecté correctement. Il reste à compléter ce que la fiche n'exprime pas de façon structurée : table des motifs à clé composée, extraction du `depositId`, alias SQL des référentiels, concaténations.

## Langage de définition (extrait)

```yaml
mapping:
  - { cible: echeance, source: Maturity.duedate, transformations: ["date(yyyy-MM-dd,dd/MM/yyyy)"], obligatoire: true }
  - { cible: montant, source: maturityAmount, transformations: ["decimal(2)"] }
  - { cible: typ_prd, source: contractType, transformations: ["transco(typeContrat)"] }   # absent de la table → code transco de la fiche
  - { cible: rejectedReason, modele: "{code_banque_recouv}|{code_retour_bq}", transformations: ["transco(motifs)"], condition: "libelle_sort == REJET" }
  - { cible: client_nom, source: NOM, condition: "$Client_type != MORAL", obligatoireSi: "$Client_type == PHYSIQUE" }
  - { cible: date_envoi, modele: "{@dateTraitement|format(dd/MM/yyyy)}" }
```

| Élément | Rôle |
|---|---|
| Références | `champ.sous.champ`, `liste[0].champ` (entrée), `$cible` (autre champ calculé), `@variable` (`dateTraitement`, `dateArrete`, `sequence`, `nomLot`, `numLigne`, `etape.API1.depositId`, `nbLignes`, `somme.montant`…) |
| Transformations | `date`, `format`, `horodatage`, `diviser`, `decimal`, `sansZerosTete`, `completerGauche`, `sousChaine`, `transco`, `siEgal`, `defaut`, `vide`, `majuscules`, `telephoneInternational`, `joursDepuis`. Les extensions propres à un flux sont nommées (ex. `statutImpaye` pour FIMP-01). Le catalogue est disponible sur `GET /console/api/fonctions` |
| Codes d'erreur | `codesErreur` associe chaque catégorie de contrôle (structure, obligatoire, format, transco, doublon, technique, trailer) au code de la fiche |
| Politique | `REJETER` : l'unité non conforme est rejetée (DLQ, ligne REJETE, 400/422). `TRANSMETTRE` : elle est transmise et journalisée (FIMP-01) |

## Structure

```
ma.eqdom.middleware
├── moteur/          RegistreFlux (classpath:flux/*.yml + flux importés), MoteurTest, Comparateur
│   ├── modele/      DefinitionFlux (le langage), ResultatTest
│   ├── eval/        Evaluateur (règles, évaluation paresseuse), Modele ({…|f()}), Fonctions (catalogue)
│   └── fiche/       DocumentFiche (lecture .docx sécurisée), ImportFiche (détection du pattern, brouillon)
├── connecteur/      GestionnaireConnecteurs, ConnecteurRabbitMq, ConnecteurRepertoire, ConnecteurApi, ConnecteurBatch,
│                    StockageFlux (lot persistant, doublons, archives), DepotFichier (LOCAL / SFTP atomique)
├── console/         ConsoleController (API), ConsoleAccueil ; static/console (interface : commun.js composants et formats,
│                    ecrans.js routage et écrans d'exploitation, console.js outils de test, console.css charte)
└── fimp01/          job de production FIMP-01 (Spring Batch, SFTP/CFT/RabbitMQ/REST) – voir docs/FIMP01-production.md
src/main/resources/flux/   FIMP01, FPAY01, FPAY02, FPAY05, FPAY06 (.yml)
```

## Tests

```bash
./mvnw test
```

La suite comprend :
- **les exemples des cinq fiches**, chacun identique à sa sortie attendue ;
- **l'import des cinq `.docx`** : détection du pattern, brouillons FPAY-01 et FPAY-05 identiques à leur fiche ;
- **l'API de la console** ;
- **les connecteurs** (RabbitMQ Testcontainers) : lot, DLQ, doublon, clôture et dépôt, persistance au redémarrage, redépôt, répertoire surveillé, API idempotente ;
- **le job FIMP-01**, avec Testcontainers PostgreSQL et RabbitMQ, SFTP embarqué, WireMock et la volumétrie à 500 000 lignes. Ces tests nécessitent Docker.

## Étape suivante

Les listeners sont en place. Il reste :
- le client REST sortant OAuth2/mTLS (aujourd'hui `mode-rest: SIMULATION`) pour FPAY-02/06 ;
- la collecte SFTP distante (aujourd'hui répertoire local ou monté) ;
- l'état de reprise par étape de l'API FPAY-06.

Ils réutiliseront les briques déjà en place pour FIMP-01 : SFTP, CFT, RabbitMQ, REST, retry, alertes et métriques.
