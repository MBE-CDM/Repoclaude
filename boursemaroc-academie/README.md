# BourseMaroc Académie

Application éducative pour apprendre la Bourse de Casablanca, de zéro. Une seule base de code
(React Native + Expo) pour iOS, Android et le web.

> Contenu éducatif uniquement, ne constitue pas un conseil en investissement.

## Ce que contient l'application

| Écran | Rôle |
| --- | --- |
| Onboarding (3 étapes) | Présentation, avertissement réglementaire |
| Connexion | Apple, Google, lien magique par e-mail, ou « sans compte » |
| Apprendre | Parcours de 8 modules, reprise, série, XP, niveau |
| Module, Leçon, Quiz | Leçons courtes (texte, schémas, vidéo), quiz de validation à 80 % |
| Simulateur | 100 000 MAD fictifs, 8 sociétés inventées, ordres au marché et à cours limité |
| Glossaire | 18 termes, recherche sans accents, filtres |
| Profil | Badges, certificat PDF, langue FR / darija, thème, rappels, données |
| Abonnement | Modules 4 à 8 : achats intégrés (iOS / Android), CMI (web) |
| Admin | Modifier modules, leçons et quiz sans republier l'application |
| Vérifier | Page publique de vérification d'un certificat (QR code) |

**Langues.** Le français est la langue par défaut. Un parcours **darija complet** (leçons et quiz,
en alphabet latin) s'active dans Profil, pour ceux qui le souhaitent. Pas d'arabe classique.

**Contenu de démonstration.** Modules 1 (Les bases) et 2 (L'écosystème marocain) complets, en
français et en darija. Modules 3 à 8 annoncés, à rédiger depuis le tableau de bord.

## Démarrer

```bash
npm install
npm start            # puis i (iOS), a (Android) ou w (web)
npm test             # tests unitaires (simulateur, gamification, marché, éditeur)
npm run typecheck
npm run build:web    # export statique dans dist/
```

Sans fichier `.env`, l'application tourne en **mode démonstration** : tout fonctionne en local
(progression, simulateur, certificat de démonstration), sans compte ni paiement.

## Backend (Supabase)

1. Créez un projet sur supabase.com (région la plus proche du Maroc, voir docs/PUBLICATION.md
   pour l'autorisation CNDP de transfert).
2. Appliquez le schéma et les données de démonstration :
   ```bash
   npx supabase link --project-ref <ref>
   npx supabase db push                 # supabase/migrations/0001_init.sql
   psql "$DATABASE_URL" -f supabase/seed.sql
   ```
   `seed.sql` est généré depuis `src/data` : `node --experimental-strip-types scripts/generate-seed.mjs`.
3. Déployez les fonctions et leurs secrets :
   ```bash
   npx supabase functions deploy generate-certificate cmi-checkout delete-account
   npx supabase functions deploy cmi-callback revenuecat-webhook --no-verify-jwt
   npx supabase secrets set APP_URL=https://... CMI_CLIENT_ID=... CMI_STORE_KEY=... \
     CMI_GATEWAY_URL=https://payment.cmi.co.ma/fim/est3Dgate REVENUECAT_WEBHOOK_AUTH=...
   ```
4. Copiez `.env.example` en `.env` et renseignez l'URL et la clé **publique** (anon) du projet.
5. Donnez le rôle administrateur à votre compte :
   `update profiles set role = 'admin' where id = '<uuid>';`

Les secrets (clé service Supabase, clé magasin CMI, clés RevenueCat serveur) ne vont **jamais**
dans `.env` ni dans le dépôt : uniquement dans `supabase secrets` et EAS Secrets.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) : structure, données, sécurité, hors ligne
- [docs/PUBLICATION.md](docs/PUBLICATION.md) : EAS Build, Google Play Console, App Store Connect, web
- [docs/CONTENU_A_VALIDER.md](docs/CONTENU_A_VALIDER.md) : relectures expert (fiscalité, charia, darija)
