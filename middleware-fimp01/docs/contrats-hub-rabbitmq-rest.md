# Contrats d'échange Hub – patterns 1 (RabbitMQ JSON) et 2 (API REST)

> Ces contrats sont une proposition du middleware, retenue par le projet. Ils sont à confirmer avec l'équipe Hub de paiement.
> Le pattern 3 (fichier CSV) suit, lui, le CI-IMP-B de la fiche.

## Format commun d'une ligne

- **Colonnes :** les 27 colonnes du CI-IMP-B, mêmes noms et même casse (`Client_type`), dans le même ordre.
- **Montants :** nombres décimaux exacts à 2 décimales (`1000.00`).
- **`nb_jours_impaye` :** entier.
- **Dates :** chaînes `yyyy-MM-dd`.
- **Champ vide :** `null`.

## En-tête de chaque message

```json
{ "flux": "FIMP01", "version": "1.0", "type": "LOT", "photoId": "FIMP01-20250124",
  "messageId": "FIMP01-20250124-000001", "traceId": "…", "dateArrete": "2025-01-24", "horodatage": "2025-01-25T06:00:00Z" }
```

- **`photoId`** identifie la photo, c'est-à-dire la date d'arrêté.
- **`messageId`** est stable d'une exécution à l'autre (`-DEBUT`, `-000001`…, `-FIN`). Le Hub peut dédoublonner les rejeux.

## Pattern 1 – RabbitMQ JSON (asynchrone)

| Élément | Valeur proposée |
|---|---|
| Exchange | `hub.paiement.impayes` (topic, durable) |
| Routing key | `impayes.photo` |
| Propriétés | `persistent`, `content-type: application/json`, `message-id`, `correlation-id = photoId`, `type`, en-têtes `flux`, `dateArrete`, `traceId` |
| Séquence | `DEBUT_PHOTO` → `LOT` ×n (500 lignes par défaut) → `FIN_PHOTO` |
| Garantie | Confirmations éditeur et `mandatory` : un message non routé ou non confirmé = NACK, puis retry, puis E006. `FIN_PHOTO` n'est publié qu'après confirmation de tous les lots |
| Application par le Hub | Uniquement à réception de `FIN_PHOTO` (`nbLots`, `nbLignes`, `sommeRestantDu` à contrôler) ; DISPARU_PHOTO calculé à ce moment |
| Retour | Le Hub publie `BILAN_PHOTO` dans la file `fimp01.impayes.retours` |

Message `BILAN_PHOTO` attendu du Hub :

```json
{ "entete": { "flux": "FIMP01", "type": "BILAN_PHOTO", "photoId": "FIMP01-20250124", "dateArrete": "2025-01-24" },
  "lignesIntegrees": 4, "lignesRejetees": 1,
  "rejets": [ { "ligne_numero": "2", "code_erreur": "FORMAT_EMAIL", "message_erreur": "…", "id_impaye_cbs": "1001-2-ECH", "numero_echeance": "ECH-2024-0002" } ] }
```

## Pattern 2 – API REST JSON (synchrone)

| Appel | Corps | Réponse attendue |
|---|---|---|
| `PUT /api/v1/impayes/photos/{dateArrete}` | `DEBUT_PHOTO` (`nbLignesAnnoncees`, `sommeRestantDuAnnoncee`) | `200` ou `201` ; ouverture idempotente |
| `POST /api/v1/impayes/photos/{dateArrete}/lots/{sequence}` | `LOT` | `200 { "acceptees": n, "rejets": [ … ] }` |
| `POST /api/v1/impayes/photos/{dateArrete}/cloture` | `FIN_PHOTO` | `200 { "statut": "INTEGREE", "lignesIntegrees": n, "lignesRejetees": m, "rejets": [ … ] }` |

- **En-têtes :**
  - `Authorization` : OAuth2 client credentials, bearer ou clé d'API ;
  - `Idempotency-Key` : le `messageId` ;
  - `X-Trace-Id` ;
  - `X-Flux: FIMP01`.
- **Codes retour :** `2xx` = ACK. `5xx`, `429` et les erreurs réseau sont retentés (3 fois, 1/3/9 min). Tout autre `4xx` est un refus immédiat, sans retry (E006).
- **Bilan :** il est connu à la fin de l'exécution. Il est réconcilié (livrées = intégrées + rejetées) et une E007 est levée s'il y a des rejets.
- **Chemins :** ils sont paramétrables (`fimp01.rest.chemins.*`).
