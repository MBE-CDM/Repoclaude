# Architecture

```
App Expo (iOS · Android · web)
 ├─ Expo Router (src/app)          écrans et navigation par fichiers
 ├─ Zustand + AsyncStorage         réglages, progression, portefeuille, catalogue : tout persiste localement
 ├─ src/logic                      logique pure et testée : simulateur, marché fictif, gamification
 ├─ src/lib                        services : Supabase, auth, achats, notifications, certificat, hors ligne
 └─ src/data                       contenu embarqué (modules 1-2, glossaire, sociétés fictives)

Supabase
 ├─ Postgres + RLS                 profils, contenu, progression, abonnements, certificats
 ├─ Auth                           lien magique, Apple, Google
 └─ Edge Functions                 generate-certificate · cmi-checkout · cmi-callback · revenuecat-webhook

Paiements
 ├─ iOS / Android                  achats intégrés App Store / Google Play via RevenueCat → webhook
 └─ Web                            CMI (3D Secure, formulaire signé SHA-512) → cmi-callback
```

## Principes

**Hors ligne d'abord.** Le catalogue démarre sur le contenu embarqué, puis se met à jour depuis
Supabase ; la dernière version reçue est conservée sur l'appareil. Les vidéos d'un module peuvent
être téléchargées (`src/lib/offline.ts`). Progression et simulateur fonctionnent sans réseau et se
synchronisent à la connexion (`src/lib/sync.ts`).

**Contenu sans redéploiement.** Modules, leçons et quiz vivent dans les tables `modules`,
`lessons`, `quiz_questions`. Le tableau de bord `/admin` les édite (format texte simple, voir
`src/lib/admin.ts`) ; l'application les relit au lancement.

**Freemium côté serveur.** Les règles RLS ne renvoient les leçons et quiz des modules payants
qu'aux abonnés actifs (`is_premium()`). Le verrou de l'interface n'est qu'un confort.

**Aucune recommandation sur un titre réel.** Le simulateur n'utilise que 8 sociétés inventées.
Leurs cours sont générés de façon déterministe (marche aléatoire à graine fixe, `src/logic/market.ts`) :
tous les utilisateurs voient les mêmes cours, sans flux de marché réel ni licence de données.

**Certificat vérifiable.** `generate-certificate` vérifie côté serveur que tous les quiz sont
réussis, puis enregistre un code unique. Le PDF (expo-print) porte un QR code vers `/verifier/<code>`,
qui n'expose que le nom et la date via `verify_certificate()`.

## Modèle de données (résumé)

| Table | Contenu | Accès |
| --- | --- | --- |
| profiles | nom, rôle, langue, XP, série, consentements | soi-même, admin |
| modules / lessons / quiz_questions | contenu FR + darija | lecture publique (premium pour modules payants), écriture admin |
| glossary_terms | glossaire | lecture publique |
| lesson_progress / quiz_best | progression | soi-même |
| plans / subscriptions | offres et abonnements | lecture ; écriture par les fonctions serveur seulement |
| certificates | certificats émis | soi-même ; vérification publique limitée |
| push_tokens | jetons de notification | soi-même |

Le rôle `admin` ne peut pas être pris par un utilisateur : un déclencheur bloque toute modification
de `profiles.role` hors administrateur.

## Accessibilité et design

Libellés d'accessibilité sur les boutons, rôles (onglets, radio, barre de progression), contrastes
AA, cibles de 44 px minimum, mode sombre, animations Reanimated désactivées si « Réduire les
animations » est actif. Palette : bleu marine `#0F2A4A`, boutons bleu foncé `#163C80`, blanc,
rouge `#D62839` en accent ; polices Inter et Space Grotesk.
