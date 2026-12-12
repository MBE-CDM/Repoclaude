# GustoSys

Caisse enregistreuse web pour un snack (pizzas, sandwichs, tacos). Elle tourne sur tablette et mobile pour les serveurs, et inclut un back-office de gestion : stock, charges, marges, tableau de bord et conformité.

> ## ⚠️ Avertissement : certification obligatoire
>
> GustoSys **prépare** les 4 conditions ISCA de l'article 286, I-3° bis du CGI :
> - **Inaltérabilité** : chaînage SHA-256 des tickets, des clôtures et du journal.
> - **Sécurisation** : journal d'audit des événements sensibles.
> - **Conservation** : clôtures journalières, mensuelles et annuelles avec cumuls perpétuels.
> - **Archivage** : export JSON + CSV signé.
>
> Il **n'est pas certifié**. **Pour une exploitation réelle, le logiciel doit être certifié (NF525 ou équivalent) ou couvert par une attestation individuelle de l'éditeur.** Sans ce justificatif, l'exploitant s'expose à une amende de 7 500 € par logiciel non conforme (art. 1770 duodecies du CGI). Ce code est fourni comme base technique : il ne remplace ni un audit ni une certification.

---

## Démarrage rapide

Prérequis : **Node.js ≥ 20** et npm.

```bash
cd gustoSys
npm install
npm run dev
```

`npm run dev` fait tout, en une seule commande :
1. Crée `.env` avec des secrets aléatoires s'il n'existe pas.
2. Applique les migrations Prisma.
3. Au premier lancement, charge le jeu de démonstration : 30 jours de ventes, environ 3 200 tickets.
4. Lance l'API (http://localhost:3001) et l'interface (**http://localhost:5173**).

### Comptes de démonstration

| Compte  | Rôle        | PIN    |
|---------|-------------|--------|
| Admin   | ADMIN       | `1234` |
| Karim   | MANAGER     | `2222` |
| Sarah   | SERVEUR     | `0000` |
| Lucas   | SERVEUR     | `1111` |

### Autres commandes

| Commande             | Effet |
|----------------------|-------|
| `npm test`           | Tous les tests Vitest (calculs partagés + API sur une base de test jetable) |
| `npm run typecheck`  | Vérification TypeScript de tous les paquets |
| `npm run build`      | Build de production de l'interface (PWA) ; l'API sert alors `apps/web/dist` |
| `npm run db:seed`    | Recharge les données de démonstration (**efface** la base locale) |
| `npm run db:reset`   | Réinitialise la base (migrations + seed) : **destructif** |

### Installer sur tablette (PWA)

1. Sur le réseau local, ouvrez `http://<ip-du-poste>:5173` depuis Chrome ou Safari.
2. Choisissez « Ajouter à l'écran d'accueil ».
3. L'application s'ouvre alors en plein écran, en paysage, directement sur la caisse.

Pour la production :
- lancez `npm run build`, puis `npm start -w @gustosys/api` ;
- servez en **HTTPS**, sans quoi le service worker et le mode hors ligne ne fonctionnent pas hors `localhost`.

---

## Rôles et droits

| Fonction                                   | ADMIN | MANAGER | SERVEUR |
|--------------------------------------------|:-----:|:-------:|:-------:|
| Caisse (vente, attente, rappel, réimpression) | ✔ | ✔ | ✔ |
| Remise, ouverture tiroir sans vente        | ✔ | ✔ | avec PIN d'un responsable |
| Annulation de ticket (motif obligatoire)   | ✔ | ✔ | avec PIN d'un responsable |
| Stock                                      | ✔ | ✔ | lecture seule |
| Clôture X / Z, charges, marges, statistiques, exports | ✔ | ✔ | — |
| Catalogue (produits, catégories, suppléments, fournisseurs) | ✔ | ✔ | — |
| Conformité (vérification des chaînes, journal, archives) | ✔ | ✔ | — |
| Utilisateurs, paramètres de l'établissement | ✔ | — | — |

Les droits sont définis une seule fois, dans `packages/shared/src/types.ts` (`PERMISSIONS`). L'API les vérifie systématiquement ; l'interface ne fait que masquer ce qui n'est pas autorisé.

---

## Modules

### 1. Caisse (`/caisse`)
- **Saisie** : catégories, produits, quantités et commentaires cuisine (puces rapides ou texte libre). Suppléments payants : fromage +1,00 €, viande +2,00 €, œuf +0,80 €. Choix de viande pour les tacos.
- **Mode de consommation** : sur place, à emporter ou livraison. La TVA est propre à chaque produit et à chaque mode ; la livraison suit le taux de l'emporter.
- **Formules** : Menu Tacos M + boisson 33 cl à 9,50 €, Menu Pizza + boisson + dessert à 15,90 €. Le prix de la formule est ventilé au prorata des prix unitaires pour calculer la TVA de chaque composant.
- **Remise** en % ou en € (MANAGER/ADMIN, ou un serveur avec validation par le PIN d'un responsable).
- **Paiement** :
  - espèces, avec calcul et décomposition du rendu ;
  - CB ;
  - titre-restaurant, plafonné à 25 €/jour par défaut (paramétrable), sans rendu de monnaie ;
  - paiement mixte.
- **Numéro de commande journalier**, tickets en attente et rappel.
- **Ticket 80 mm imprimable** avec les mentions obligatoires : raison sociale, adresse, SIRET, TVA intracommunautaire, date et heure, n° de ticket, détail HT/TVA/TTC par taux, mode de paiement et caissier.
- **Annulation** par un ticket négatif miroir, motif obligatoire. Rien n'est jamais supprimé, et le stock est recrédité.
- **Ouverture de caisse** avec un fond de caisse.

### 2. Clôture (`/cloture`)
- **Rapport X**, à n'importe quel moment de la journée.
- **Clôture Z** :
  - totaux par moyen de paiement, par taux de TVA et par serveur ;
  - nombre de tickets et d'annulations, panier moyen ;
  - comptage des espèces billet par billet, avec écart de caisse.
- La Z clôture aussi, automatiquement, les **mois et années échus**. Chaque clôture porte un grand total perpétuel.

### 3. Stock (`/stock`)
- **Ingrédients** : unité (kg, L, pièce), seuil, prix HT, fournisseur et DLC facultative.
- **Recettes** : le stock est décrémenté automatiquement à chaque vente. Une ligne peut être limitée à l'emporter, par exemple la boîte à pizza.
- **Alertes** :
  - orange quand le stock est au seuil ou en dessous ;
  - rouge en cas de rupture ; le produit est alors grisé en caisse ;
  - DLC à J-2.
  - Un badge dans l'en-tête et un tableau récapitulatif reprennent ces alertes.
- **Réceptions, inventaire et pertes** :
  - réceptions de livraison, qui mettent à jour le prix d'achat ;
  - inventaire, avec les écarts valorisés ;
  - pertes, avec un motif.
- **Liste de courses** imprimable. La quantité suggérée vaut `2 × seuil − stock`.

### 4. Charges (`/charges`)
- Charges fixes et variables.
- Champs : libellé, catégorie, montant HT, TVA, date et périodicité (ponctuelle, mensuelle, trimestrielle, annuelle, ou % du CA comme la commission des plateformes de livraison).
- Justificatif en pièce jointe : PDF ou image.
- Vues mensuelle et annuelle.

### 5. Marges (`/marges`)
- **Par produit** :
  - coût matière, prix HT, marge en € et taux de marge ;
  - **food cost** (rouge au-delà de 35 %, objectif sous 30 %) et **coefficient** (cible ≥ 3,3) ;
  - **prix conseillé** pour un food cost cible.
- **Global** :
  - CA HT, coût matière, marge brute, charges et résultat net ;
  - **seuil de rentabilité** et date estimée où il sera atteint dans le mois ;
  - classements ;
  - **matrice popularité × marge** : Stars, Chevaux de labour, Énigmes, Poids morts.

### 6. Tableau de bord (`/tableau-de-bord`)
- CA du jour comparé à J-7 à la même heure, panier moyen, tickets et couverts.
- Ventes par heure, par catégorie, par moyen de paiement et par serveur.
- Tendance sur 30 jours.
- Chaque graphique a une vue tableau.

### 7. Administration (`/admin`)
- **CRUD** : produits (avec recette, suppléments autorisés, formules et marge calculée en direct), catégories, suppléments et groupes de choix, fournisseurs, utilisateurs.
- **Utilisateurs** : le PIN est unique et stocké haché.
- **Paramètres de l'établissement** : mentions du ticket, plafond titre-restaurant, cibles de food cost.
- **Conformité** : vérification des chaînes, journal d'audit filtrable, création et vérification des archives signées.
- **Exports comptables** :
  - CSV au format Excel français (`;`, virgule décimale, UTF-8 avec BOM) : ventes, TVA par taux, charges, marges ;
  - rapport de synthèse PDF.

---

## Règles de calcul

Tout le calcul monétaire est en **entiers**, et il est partagé entre l'interface et l'API (`packages/shared`). Aucune virgule flottante n'intervient dans l'argent.

| Grandeur            | Unité de stockage                         |
|---------------------|-------------------------------------------|
| Montants            | centimes (`1250` = 12,50 €)               |
| Taux (TVA, %)       | points de base (`1000` = 10 %, `550` = 5,5 %) |
| Quantités de stock  | millièmes d'unité (`150` = 0,150 kg)      |

- **TVA** : les prix sont saisis TTC, et `HT = TTC / (1 + taux)`. L'arrondi se fait **à la ligne** (au demi-centime supérieur, en s'éloignant de zéro), puis on somme. La TVA d'une ligne vaut TTC − HT, ce qui garantit que HT + TVA = TTC au centime près. Tests : `packages/shared/tests/tva.test.ts`.
- **Remise et formules** : réparties au prorata par la méthode du plus fort reste, pour que la somme des parts soit exacte au centime.
- **Affichage** : `12,50 €`, dates `JJ/MM/AAAA`, heure de **Europe/Paris** quel que soit le fuseau du serveur. La journée commerciale est la date de Paris.

---

## Conformité anti-fraude : ce qui est en place

| Condition ISCA | Implémentation |
|----------------|----------------|
| **Inaltérabilité** | Chaque ticket, clôture et entrée de journal contient le SHA-256 de son contenu canonique et du hash précédent. Une extension Prisma interdit `update` et `delete` sur les tables fiscales. Une correction se fait toujours par un ticket négatif. |
| **Sécurisation** | Journal d'audit chaîné des événements suivants : connexions, échecs, remises, annulations, ouverture du tiroir, changements de prix, de paramètres et d'utilisateurs, mouvements de stock, réimpressions, exports, synchronisations hors ligne. |
| **Conservation** | Clôtures JOUR, MOIS et ANNEE chaînées, avec un grand total perpétuel. Les périodes échues sont clôturées automatiquement. |
| **Archivage** | L'export d'une période produit `archive_….json`, `archive_….csv` et `archive_….signature.json` (SHA-256 de chaque fichier + signature HMAC). La vérification se fait depuis l'interface. |

Vérification à tout moment : **Administration → Conformité → Vérifier maintenant**. La modification d'une seule ligne en base est détectée et localisée.

Ce qui manque pour une certification NF525 (liste non exhaustive) :
- signature asymétrique avec une clé protégée (HSM), au lieu d'un HMAC à secret partagé ;
- horodatage certifié ;
- conservation sur 6 ans sur un support externe ;
- gestion des duplicata, des notes et des factures B2B ;
- procédure de mise à jour tracée ;
- dossier technique et audit par un organisme accrédité (INFOCERT, LNE).

---

## Mode hors ligne

- Le catalogue et la session sont mis en cache sur la tablette (IndexedDB). Le service worker garde l'interface disponible.
- Sans réseau, une vente reçoit un **numéro provisoire** (`H-1`, `H-2`…). Elle est imprimée, puis mise en file d'attente ; l'en-tête affiche « n à envoyer ».
- Au retour du réseau, une synchronisation automatique a lieu toutes les 15 s, ou à la demande depuis le bouton de l'en-tête.
  - L'API attribue alors le numéro définitif, chaîne le ticket et décrémente le stock.
  - La synchronisation est idempotente (UUID client), donc un envoi répété n'enregistre jamais deux fois la même vente.
  - Le numéro provisoire est conservé et apparaît sur le ticket définitif.
- Hors ligne, il n'y a ni remise avec validation, ni annulation, ni clôture : ces opérations exigent le serveur.

---

## Architecture

```
gustoSys/
├── package.json              workspaces npm, script dev unique
├── vitest.config.ts          projets de tests « calculs » et « api »
├── packages/shared/          calculs purs partagés (TS source)
│   ├── src/money.ts          centimes, arrondis, formatage « 12,50 € »
│   ├── src/tva.ts            HT/TVA par ligne, ventilation des formules
│   ├── src/ticket.ts         calcul complet d'un ticket + remise
│   ├── src/paiement.ts       rendu monnaie, plafond titre-restaurant, mixte
│   ├── src/marge.ts          food cost, coefficient, prix conseillé, seuil, matrice
│   ├── src/stock.ts          besoins par recette, statuts d'alerte, liste de courses
│   ├── src/charges.ts        lissage mensuel des charges
│   ├── src/dates.ts          dates Europe/Paris
│   ├── src/hash.ts           JSON canonique, chaînage SHA-256, HMAC (Node uniquement)
│   └── tests/
├── apps/api/                 Express + Prisma + SQLite
│   ├── prisma/schema.prisma  modèle de données
│   ├── prisma/migrations/
│   ├── prisma/seed.ts        jeu de démonstration (30 jours)
│   ├── src/modules/<module>/ routes.ts + service.ts par module :
│   │                         auth, admin, stock, caisse, cloture, conformite,
│   │                         charges, marges, dashboard, exports
│   ├── src/middleware/auth.ts  JWT de session + jeton de validation responsable
│   ├── src/lib/              erreurs, audit chaîné, verrou, CSV, upload
│   └── tests/api.test.ts     tests d'intégration (base de test jetable)
└── apps/web/                 React 18 + Vite + Tailwind + PWA
    └── src/
        ├── components/       UI tactile (boutons ≥ 48 px), pavé PIN, graphiques
        ├── lib/              client API, session, hors ligne, thème
        └── modules/<module>/ caisse, cloture, stock, charges, marges,
                              dashboard, admin, auth
```

**Sécurité** :
- **PIN** : 4 chiffres, stockés en HMAC-SHA256 avec un *pepper* serveur (`PIN_PEPPER`) pour que l'unicité soit vérifiable ; verrouillage de 60 s après 5 échecs.
- **Session** : JWT de 12 h.
- **Validation responsable** : un jeton dédié de 5 minutes, limité à une permission.
- **Prix** : tous recalculés côté serveur ; un prix envoyé par le client est ignoré.

**Variables d'environnement** (`.env`, voir `.env.example`) :
- `DATABASE_URL`
- `JWT_SECRET`
- `PIN_PEPPER`
- `ARCHIVE_SECRET`
- `API_PORT`

Ne changez pas `PIN_PEPPER` après coup : les PIN existants deviendraient invalides.

---

## Tests

```bash
npm test
```

**Calculs** :
- TVA à la ligne et ventilation des formules ;
- remises ;
- rendu de monnaie et plafond titre-restaurant ;
- food cost, coefficient, prix conseillé et seuil de rentabilité ;
- décrément de stock et alertes ;
- dates Europe/Paris ;
- chaînage et vérification ;
- lissage des charges.

**API**, sur une base SQLite de test recréée à chaque lancement :
- droits par rôle ;
- vente, remise avec PIN responsable et annulation négative ;
- immutabilité (update/delete refusés) ;
- clôtures Z et mensuelles ;
- détection d'altération de la chaîne ;
- archive signée ;
- charges, marges, tableau de bord, exports.

---

## Choix et limites connues

- **TVA en livraison** : même taux qu'à emporter. La **boîte à pizza** n'est consommée qu'à emporter et en livraison.
- **Ingrédients ajoutés au seed** : Cordon bleu, Nuggets, Canette Ice Tea, Part de tarte au daim, Cookie et Œuf, pour que toutes les recettes soient complètes.
- **Résultat net** = marge brute − charges, **hors catégorie « Matière »**, pour ne pas compter deux fois les achats déjà inclus dans le coût matière.
- **Charges** : les charges annuelles et trimestrielles sont lissées par mois, et le premier et le dernier mois sont proratisés.
- **Coût matière** : calculé au prix d'achat courant de l'ingrédient. Le coût réel de chaque ticket est figé au moment de la vente.
- **Numérotation hors ligne** : le numéro provisoire diffère du numéro définitif. Les deux figurent sur le ticket synchronisé, mais le ticket papier imprimé hors ligne ne porte que le provisoire.
- **Impression** : l'impression passe par le navigateur (`@page 80mm`). Pour une imprimante thermique ESC/POS, avec ouverture automatique du tiroir, il faudra un pont local : QZ Tray, ou une imprimante réseau compatible ePOS.
- **Base** : SQLite convient à un point de vente. Pour plusieurs caisses en simultané, passez Prisma sur PostgreSQL (changement de `provider`).
