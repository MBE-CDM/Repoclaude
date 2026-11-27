# Runbook d'exploitation – FIMP-01 Intégration des impayés

**Planification :** un job quotidien à J, après la fin du chargement nocturne de l'Infocentre. La commande est `java -jar middleware-fimp01.jar --spring.profiles.active=<env>`.

**Suivi :**
- logs JSON, à filtrer sur `traceId` et `dateArrete` ;
- état de chaque photo dans `/var/lib/fimp01/etat/YYYYMMDD.json` ;
- métriques `fimp01.*`.

**Bilan Hub :** il est collecté par une 2e exécution planifiée, `--retours=<date>`, environ 1 h après le dépôt (patterns 1 et 3). Pour le pattern 2, le bilan est déjà connu à la fin du job.

| Alerte / code de sortie | Signification | Action | Rejeu |
|---|---|---|---|
| **E001** (10) Infocentre non chargé / erreur SQL | Rien n'a été envoyé au Hub | Vérifier le chargement nocturne et la base (compte de service, réseau) | `--date-arrete=<J-1>` une fois l'Infocentre disponible |
| **E002** (11) Extraction vide | Rien n'a été envoyé : protection contre un DISPARU_PHOTO massif | Confirmer avec l'équipe Infocentre (date, codes société paramétrés) | Relance après analyse |
| **E003 / E004** (dans les logs, `fimp01.anomalies`) | Lignes transmises avec un champ absent ou un code hors table | Faire corriger à la source, ou compléter `fimp01.transco.*` | Rien à faire : prise en compte dans la photo suivante |
| **E005** (12) Génération ou réconciliation en écart | Rien n'a été envoyé (une régénération automatique a déjà eu lieu) | Vérifier l'espace disque de `/var/lib/fimp01` et les logs `Réconciliation` | `--date-arrete=<J-1>` |
| **E006** (13) Transport en échec (SFTP, CFT, RabbitMQ, API) | Photo générée et conservée dans `photos/`, non livrée après 3 tentatives | Vérifier la disponibilité du Hub, les clés et certificats, le partenaire CFT, le broker | `--redeposer=<YYYYMMDD>` (envoi à l'identique) |
| **E007** (14) Rejets du Hub / taux de rejet anormal | Photo intégrée, mais avec des lignes rejetées | Consulter `fimp01.rejets.hub` (`code_erreur`, `id_impaye`) et les fichiers dans `retours/` | Correction à la source, photo suivante |
| Aucun fichier à l'heure attendue | Le job n'a pas tourné, ou tourne encore | Vérifier l'ordonnanceur et le dernier `etat/*.json` | Relancer le job |

**Règles :**
- Ne jamais déposer manuellement un fichier modifié. Tout rejeu passe par `--date-arrete` ou `--redeposer`.
- Le Hub reconstruit la photo à partir du dernier envoi reçu pour la date.

**Purge :** `--purger` chaque semaine supprime photos, archives et retours au-delà de 90 jours. Le volume doit être chiffré.

**Changement de pattern :** modifier `FIMP01_PATTERN` (`RABBITMQ_JSON`, `REST_JSON` ou `BATCH_CSV`) et renseigner les paramètres et secrets correspondants. Le job refuse de démarrer si la configuration est incomplète.
