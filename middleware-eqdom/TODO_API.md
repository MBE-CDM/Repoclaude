# Données attendues par l'IHM et absentes de l'API

L'IHM (`src/main/resources/static/console/`) n'utilise que les endpoints existants sous `/console/api`.
Quand la maquette demande une donnée que l'API ne fournit pas, l'écran affiche « non disponible » ou un état vide.
Aucun endpoint n'a été inventé. Cette liste sert de cahier des charges côté middleware.

## Transverse

| Donnée / action | Écran | Aujourd'hui | Besoin |
|---|---|---|---|
| Environnement (RECETTE, PROD…) | Menu, Paramètres | Badge « POSTE LOCAL » fixe | Champ `environnement` dans `GET /version` |
| Utilisateur connecté et rôle | Menu, Paramètres | « Exploitant · rôle non géré » | Authentification + `GET /moi` (nom, rôle, droit `voirDonneesSensibles`) |
| Droit de voir RIB / IBAN / téléphone en clair | Rejets, Mapping | Toujours masqués (`ROLE_VOIT_DONNEES_SENSIBLES = false` dans `commun.js`) | Le rôle ci-dessus |
| Journal d'audit (qui, quoi, quand, motif) | Journal d'audit | État vide | `GET /audit?depuis=&flux=&action=` alimenté par toutes les actions sensibles |

## Écran 1 – Tableau de bord

| Donnée | Aujourd'hui | Besoin |
|---|---|---|
| Messages traités : évolution par rapport à la veille | Non disponible | Compteurs historisés par jour (`GET /statistiques?periode=`) |
| Sélecteur de période | Seule « Depuis le démarrage » est active | Même endpoint de statistiques |
| Taux de succès | Calculé à partir des compteurs en mémoire depuis le démarrage : (reçus − rejetés − erreurs techniques) / reçus | Taux historisé par période |
| Latence p95 | Non disponible | Mesure du temps entre réception et ACK / dépôt (Micrometer), exposée par flux |
| Nœuds actifs du middleware | Non disponible ; on affiche le nombre de listeners démarrés | Liste des instances (cluster) |
| Lots déposés x / y | Calculé sur les 20 derniers lots de chaque flux | Comptage par période |
| Flux FACC01, INFO01, NOTIF01, SCOR01, RECV01 | Absents (non définis) ; SAGE, API Notification, API Scoring et Recover sont « Non raccordé » | Fiches unitaires puis définitions `flux/*.yml` |

## Écran 2 – Détail d'un flux

| Donnée / action | Aujourd'hui | Besoin |
|---|---|---|
| Suspendre le flux | Arrête le listener (`POST /connecteurs/{code}/arreter`) | Si « suspendre » signifie autre chose métier (ex. bloquer aussi le dépôt), endpoint dédié |
| Acquittement du Hub par lot | Non disponible | Lecture du compte rendu / AR du Hub, statut par lot |
| Régénérer un lot déposé | Bouton inactif | `POST /connecteurs/{code}/lots/{nom}/regenerer` |
| Contrôle trailer par lot | Déduit du statut (`TRAILER_INCOHERENT` sinon OK) | Résultat explicite du contrôle dans `Lot` |
| Historique des versions du contrat | Seule la version en service | `GET /flux/{code}/versions` |
| Planification : démarrage automatique, prochaine exécution | Non disponible | Exposer `demarrage-auto` et la prochaine échéance du cut-off dans la vue du connecteur |
| Paramètres de retry exacts | Texte fixe « 1 s / 3 s / 9 s » | Exposer `middleware.connecteurs.retry` dans la vue du connecteur |

## Écran 3 – Rejets et DLQ

| Donnée / action | Aujourd'hui | Besoin |
|---|---|---|
| Liste des rejets | Construite à partir du journal en mémoire des connecteurs (30 derniers événements par flux, perdus au redémarrage) | Rejets persistés : `GET /rejets?flux=&code=&statut=&q=` |
| Contenu du message rejeté | Non conservé par le journal | Corps du message (masqué selon le rôle) dans chaque rejet |
| Lecture de la DLQ | Seulement `POST /connecteurs/{code}/dlq/vider`, qui **retire** les messages (20 au plus). L'IHM demande une confirmation explicite. | Lecture non destructive : `GET /connecteurs/{code}/dlq?max=` (browse) |
| Statut À traiter / Rejoué / Ignoré | Tout est « À traiter » | Statut persisté par rejet |
| Rejouer, Rejouer la sélection | Boutons inactifs | `POST /rejets/rejouer` (liste d'identifiants) → republication sur la file d'origine |
| Corriger puis rejouer | Bouton inactif | `POST /rejets/{id}/corriger` (corps modifié) puis rejeu |
| Ignorer (motif obligatoire) | Bouton inactif | `POST /rejets/{id}/ignorer` avec `motif`, tracé dans l'audit |
| eventId / traceId | Seul l'identifiant journalisé (eventId pour RabbitMQ) | `traceId` / `X-Correlation-Id` dans l'événement |
| Nombre d'essais | 1 pour un rejet fonctionnel, 4 pour une erreur technique (1 + 3 retries, d'après la configuration) | Nombre réel de tentatives par message |
