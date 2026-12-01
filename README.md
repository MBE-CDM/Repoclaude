# Maison Quotidien — Boutique de vêtements (MVP)

Boutique en ligne de vêtements du quotidien (homme / femme) pour le Maroc et l'international.
Next.js 14 (App Router) · TypeScript · Tailwind CSS · shadcn/ui · PostgreSQL · Prisma · Auth.js · CMI.

> Avancement : **Étape 1 — Initialisation** terminée. Le README complet (déploiement Vercel, etc.) arrive à l'étape 7.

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
