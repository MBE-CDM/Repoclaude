# Maison Quotidien — Boutique de vêtements (MVP)

Boutique en ligne de vêtements du quotidien (homme / femme) pour le Maroc et l'international.
Next.js 14 (App Router) · TypeScript · Tailwind CSS · shadcn/ui · PostgreSQL · Prisma · Auth.js · CMI.

> Avancement : **Étapes 1 à 5 terminées** (initialisation, authentification, back-office, vitrine, commande et paiement CMI). Direction artistique « Lin & Encre » (voir `/design`). Le README complet (déploiement Vercel, etc.) arrive à l'étape 7.

## Démarrage rapide

Prérequis : Node.js ≥ 18.18, PostgreSQL ≥ 14.

```bash
cp .env.example .env
openssl rand -base64 32
```

Coller la valeur générée dans `AUTH_SECRET` du fichier `.env`, et vérifier `DATABASE_URL`. Puis :

```bash
npm install && npx prisma migrate dev && npx prisma db seed && npm run dev
```

Ouvrir http://localhost:3000.

## Comptes de démonstration (seed)

| Rôle    | Email                 | Mot de passe |
| ------- | --------------------- | ------------ |
| ADMIN   | admin@boutique.ma     | Admin123!    |
| MANAGER | manager@boutique.ma   | Client123!   |
| CLIENT  | yasmine@example.com   | Client123!   |
| CLIENT  | julien@example.com    | Client123!   |

Codes promo de test : `BIENVENUE10` (-10 %), `ETE50` (-50 MAD dès 400 MAD).

## Authentification et rôles

| URL                                        | Accès                                   |
| ------------------------------------------ | --------------------------------------- |
| `/connexion`, `/inscription`               | Public (redirige vers `/compte` si connecté) |
| `/mot-de-passe-oublie`, `/reinitialiser-mot-de-passe` | Public                       |
| `/compte/*`                                | Utilisateur connecté                    |
| `/admin/login`                             | Public, refuse les comptes CLIENT       |
| `/admin/*`                                 | ADMIN ou MANAGER                        |
| `/admin/utilisateurs`, `/admin/parametres` | ADMIN uniquement                        |
| Panier, checkout                           | Public (commande en invité possible)    |

- Permissions par rôle : `src/lib/auth/permissions.ts`. Contrôle à deux niveaux : middleware
  (`src/middleware.ts`) puis `requireStaff()` / `requireUser()` dans chaque page et Server Action.
- Mots de passe hachés en bcrypt (coût 12). Sessions JWT dans un cookie httpOnly, resynchronisées
  avec la base toutes les 5 min (un compte désactivé perd l'accès).
- Limitation des tentatives : 5 échecs / email et 20 / IP par 15 min ; mot de passe oublié limité
  à 3 demandes / email et 5 / IP par 15 min ; inscriptions 10 / IP par heure.
- CSRF : Server Actions (contrôle d'origine natif de Next.js), jeton CSRF d'Auth.js, et
  `isSameOrigin()` pour les futures routes API.
- Mot de passe oublié : jeton aléatoire de 256 bits, stocké haché, valable 1 h, usage unique.
  Sans SMTP configuré, l'email s'affiche dans la console du serveur.
- Validation des entrées avec Zod (`src/features/auth/schemas.ts`), messages en français.

## Vitrine

| URL | Contenu |
| --- | --- |
| `/` | Accueil : hero, univers Femme / Homme, nouveautés, promotions, sélection |
| `/femme`, `/homme`, `/femme/robes`… | Catalogue : filtres (taille, couleur, prix, promo), tri, pagination |
| `/promotions`, `/nouveautes`, `/recherche?q=` | Sélections et recherche |
| `/produit/[slug]` | Fiche : galerie, couleur / taille (épuisées barrées), guide des tailles, données structurées |
| `/panier` | Quantités, code promo, récapitulatif TTC (calculé côté serveur) |

Panier persistant : cookie httpOnly pour les visiteurs, rattaché au compte une fois connecté (fusion automatique).
Les règles de prix sont centralisées dans `src/features/cart/pricing.ts` (`npx tsx tests/unit/pricing.check.ts`).

## Commande et paiement CMI

1. `/commande` : page unique (coordonnées, livraison, récapitulatif, « Payer X MAD »). Le serveur relit le panier,
   revérifie le stock et recalcule les totaux, crée la commande `EN_ATTENTE`, puis redirige vers la page CMI.
2. Le client paie sur la page hébergée CMI (3D Secure). **Aucune donnée de carte ne passe par notre serveur.**
3. Callback serveur `POST /api/paiement/cmi/callback` : vérification de la signature (SHA-512 « ver3 ») et du montant,
   passage `PAYEE`, décrément du stock, vidage du panier, usage du code promo, emails. **Idempotent** (rejouable).
   Transaction en pré-autorisation : si un article est épuisé entre-temps, la commande est annulée et le client n'est pas débité.
4. Retour navigateur → `/commande/confirmation` ou `/commande/echec` (bouton « Réessayer »), liens signés.

Variables : `CMI_CLIENT_ID`, `CMI_STORE_KEY`, `CMI_TEST_MODE` (sandbox), `SITE_URL` (URL publique pour les retours CMI).
En développement, `CMI_SIMULATOR="true"` remplace la page CMI par un simulateur local (succès / refus).
Code isolé dans `src/features/payment/` (interface `PaymentGateway`) pour ajouter une autre passerelle.

## Back-office (`/admin`)

| Section      | Contenu                                                                                           |
| ------------ | ------------------------------------------------------------------------------------------------- |
| Tableau de bord | CA du jour / du mois (fuseau `Africa/Casablanca`), commandes, ruptures, stock faible, 5 dernières commandes |
| Produits     | Recherche + filtres, création / édition, prix barré, images (envoi, import par lien, recadrage 4:5 WebP, réordonnancement), variantes et stock, suppression logique si déjà commandé |
| Catégories   | CRUD en fenêtre modale (genre, sous-catégories)                                                    |
| Promotions   | Codes promo (% ou montant, dates, minimum, utilisations max.)                                     |
| Commandes    | Filtres, fiche, changement de statut (remise en stock idempotente), note interne, export CSV (Excel FR) |
| Clients      | Liste, fiche, historique, activation (ADMIN)                                                      |
| Équipe       | Comptes ADMIN / MANAGER (ADMIN)                                                                   |
| Paramètres   | Mode maintenance, frais et seuil de livraison (ADMIN)                                             |

**Stockage des images** : `STORAGE_DRIVER=local` (dev, `public/uploads`) ou `s3` (production : S3, Cloudflare R2,
Scaleway… via `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_URL`).
L'import par lien est protégé contre le SSRF (adresses internes refusées, taille et délai limités).

## Tests de bout en bout

```bash
npm run build && npx next start -p 3100 > server.log 2>&1 &
node tests/e2e/auth.cjs server.log
node tests/e2e/admin.cjs chemin/vers/une-photo.jpg
node tests/e2e/shop.cjs
node tests/e2e/checkout.cjs server.log   # serveur lancé avec SITE_URL=http://localhost:3100 CMI_SIMULATOR=true
npx tsx tests/unit/cmi-hash.check.ts
npx prisma db seed   # les tests modifient les données : on recharge ensuite
```

## Conventions

- **Montants en centimes de MAD (entiers), TTC** — `19900` = 199,00 MAD. Formatage via `src/lib/money.ts`.
- Modèles Prisma en anglais, valeurs d'enum métier en français (`EN_ATTENTE`, `PAYEE`…).
- Images produits : table `ProductImage` (ordonnée par `position`) plutôt qu'un tableau, pour le réordonnancement.

## Scripts

| Commande             | Rôle                                   |
| -------------------- | -------------------------------------- |
| `npm run dev`        | Serveur de développement               |
| `npm run build`      | Build de production                    |
| `npm run lint`       | ESLint                                 |
| `npm run typecheck`  | Vérification TypeScript                |
| `npm run db:migrate` | Nouvelle migration Prisma              |
| `npm run db:seed`    | Recharge les données de démonstration  |
| `npm run db:reset`   | Réinitialise la base (migrations+seed) |
| `npm run db:studio`  | Interface Prisma Studio                |
