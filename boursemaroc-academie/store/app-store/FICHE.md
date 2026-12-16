# Fiche App Store Connect : à copier-coller

Chaque champ respecte les limites d'Apple (nombre de caractères indiqué).

## Informations de l'app

| Champ | Valeur |
| --- | --- |
| Nom (30 max) | BourseMaroc Académie |
| Sous-titre (30 max) | Apprendre la Bourse au Maroc |
| Bundle ID | ma.boursemaroc.academie |
| Langue principale | Français |
| Catégorie principale | Éducation |
| Catégorie secondaire | Finance |
| Prix | Gratuit |

## Texte promotionnel (170 max)

Apprenez la Bourse de Casablanca pas à pas : leçons courtes, quiz, glossaire et simulateur avec 100 000 MAD fictifs. En français ou en darija.

## Description (4000 max)

BourseMaroc Académie vous apprend à comprendre la Bourse de Casablanca, même si vous partez de zéro.

DES LEÇONS COURTES ET CLAIRES
• Les bases : action, obligation, OPCVM, dividende
• L'écosystème marocain : Bourse de Casablanca, AMMC, Maroclear, sociétés de bourse, Bank Al-Maghrib
• Des schémas, des exemples concrets et les sources officielles citées
• Lisibles hors ligne, dans le train ou sans réseau

UN QUIZ PAR MODULE
Validez chaque module avec 80 % de bonnes réponses. Chaque réponse est expliquée.

UN SIMULATEUR SANS RISQUE
Entraînez-vous avec 100 000 MAD fictifs sur des sociétés inventées : ordres au marché et à cours limité, frais simulés, répartition par secteur. Aucun argent réel, aucune société réelle.

PROGRESSEZ CHAQUE JOUR
Points d'expérience, niveaux, série de jours, badges et rappel quotidien facultatif.

EN FRANÇAIS OU EN DARIJA
Le parcours complet existe aussi en darija, pour ceux qui le préfèrent.

GLOSSAIRE
Les termes essentiels de la Bourse, expliqués simplement.

IMPORTANT
Contenu éducatif uniquement, ne constitue pas un conseil en investissement. BourseMaroc Académie n'est pas une société de bourse et ne permet aucune transaction réelle. Investir comporte un risque de perte en capital.

## Mots-clés (100 max, séparés par des virgules, sans espace)

bourse,casablanca,masi,investir,action,opcvm,épargne,finance,apprendre,quiz,simulateur,dividende

## URL

| Champ | Valeur |
| --- | --- |
| URL d'assistance | https://<votre-domaine>/legal/conditions (ou une page contact) |
| URL de politique de confidentialité | https://<votre-domaine>/legal/confidentialite |

Les deux pages doivent être **en ligne** avant la soumission (version web de l'app sur Vercel, ou votre site).

## Captures d'écran

Dossier `captures-6.9/` : 7 captures 1320 × 2868 (iPhone 6,9 pouces), dans l'ordre d'affichage.
Apple réutilise automatiquement ce format pour les autres tailles d'iPhone.
L'app est aussi disponible sur iPad : dossier `captures-ipad-13/`, 7 captures 2064 × 2752
(iPad 13 pouces), à déposer dans la rubrique iPad de la fiche.

## Classement par âge

Répondez « Aucun » à toutes les rubriques (violence, jeux d'argent, etc.). Le simulateur n'utilise
aucun argent réel et ne permet aucun gain : ce n'est pas un jeu d'argent simulé au sens d'Apple
(pas de casino, pas de paris). Âge obtenu : 4+. Indiquez dans les conditions que l'app vise les 18 ans et plus.

## Confidentialité de l'app (App Privacy)

Version de démonstration (sans compte, sans Supabase) : **« Aucune donnée collectée »**.

Dès que la connexion et la synchronisation sont activées :
- Coordonnées : adresse e-mail (fonctionnalité de l'app, liée à l'identité, pas de suivi)
- Identifiants : identifiant utilisateur (fonctionnalité de l'app)
- Utilisation : interactions avec le produit, soit la progression (fonctionnalité de l'app)
- Achats : historique d'achats (fonctionnalité de l'app), si l'abonnement est actif
- Suivi publicitaire : **non**

## Informations pour la vérification (App Review)

Connexion requise : **non**. Notes :

> BourseMaroc Académie est une application éducative sur la Bourse de Casablanca. Elle ne permet
> aucune transaction réelle et ne fournit aucun conseil en investissement : un avertissement est
> affiché sur chaque écran de contenu. Le simulateur utilise de l'argent virtuel (100 000 MAD
> fictifs) et des sociétés entièrement inventées, dont les cours sont générés dans l'application.
> Tout le contenu est accessible sans compte : à l'ouverture, cochez l'avertissement puis touchez
> « Commencer ». Les modules 3 à 8 sont annoncés et arrivent dans les prochaines mises à jour.

## Chiffrement (export compliance)

`ITSAppUsesNonExemptEncryption` est déjà à `false` dans app.json : l'app n'utilise que le
chiffrement standard d'iOS (HTTPS). Apple ne posera plus la question à chaque build.
