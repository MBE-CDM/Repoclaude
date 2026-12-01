# Maison Quotidien — Boutique de vêtements (MVP)

Boutique en ligne de vêtements du quotidien (homme / femme) pour le Maroc et l'international.
Next.js 14 (App Router) · TypeScript · Tailwind CSS · shadcn/ui · PostgreSQL · Prisma · Auth.js · CMI.

> Avancement : **Étapes 1 (initialisation) et 2 (authentification) terminées.** Le README complet (déploiement Vercel, etc.) arrive à l'étape 7.

## Démarrage rapide

Prérequis : Node.js ≥ 18.18, PostgreSQL ≥ 14.

```bash
cp .env.example .env        # puis renseigner DATABASE_URL et AUTH_SECRET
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
