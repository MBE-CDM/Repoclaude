# Paiement par carte au Maroc — mise en service

Ce guide explique comment passer du **paiement simulé** (actuel) à de **vrais paiements par carte**
sur MBE StylishDress, dans le contexte marocain.

> Les montants, délais et listes de documents ci-dessous sont **indicatifs** : ils varient selon la
> banque et le statut de l'entreprise. Faites-les confirmer par votre banque.

---

## 1. Ce qui est déjà prêt sur le site

| Élément | État |
|---|---|
| Formulaire carte sur la page de commande (numéro, expiration, CVV, titulaire) | ✅ |
| Contrôles immédiats : numéro (clé de Luhn), date d'expiration, CVV, détection Visa / Mastercard | ✅ |
| Envoi des données de carte **directement au CMI**, jamais à notre serveur (champs sans `name`, ajoutés au dernier moment au formulaire destiné à la banque) | ✅ |
| Étape 3D Secure (code SMS de la banque) | ✅ (gérée par le CMI en réel, simulée en test) |
| Signature SHA-512 des échanges, notification serveur à serveur (callback) idempotente | ✅ |
| Pré-autorisation puis capture seulement si le stock est confirmé (sinon aucun débit) | ✅ |
| Page d'échec avec « Réessayer » (nouvelle carte possible) | ✅ |
| Paiement à la livraison (espèces) | ✅ |
| Simulateur complet pour tester sans banque | ✅ (actif aujourd'hui) |

**Tester aujourd'hui** (site en mode test, aucun débit) :

- carte `4111 1111 1111 1111`, date future, CVV `123` → étape 3D Secure → code `123456` → **payé** ;
- code 3D Secure `000000` → **échec d'authentification** ;
- carte `4000 0000 0000 0002` → **refusée par la banque**.

---

## 2. Quelle solution choisir au Maroc ?

| Solution | Pour qui | Points clés |
|---|---|---|
| **CMI** (via votre banque : Attijariwafa bank, Bank of Africa, Banque Populaire, CIH, Société Générale, Crédit du Maroc…) | Société (SARL, SARLAU…) ou auto-entrepreneur selon la banque | Solution de référence, cartes marocaines et internationales, 3D Secure. **Déjà intégrée au site.** |
| Agrégateurs / prestataires de paiement agréés (ex. Payzone, YouCan Pay…) | Petits commerçants, démarrage rapide | Ouverture souvent plus simple, frais parfois plus élevés. Nécessite un nouveau connecteur (le module `payment/` est prévu pour : une interface commune). |
| Paiement à la livraison | Tout le monde | Encore très majoritaire en e-commerce au Maroc. **Déjà actif.** |

**Recommandation :** garder le **paiement à la livraison** au lancement et ouvrir en parallèle un
**contrat CMI** auprès de votre banque. Le site est déjà prêt pour le CMI : il suffira de renseigner les identifiants.

---

## 3. Démarches pour obtenir le CMI

1. **Compte bancaire professionnel** au nom de l'entreprise (ou de l'auto-entrepreneur, si votre banque l'accepte).
2. **Demande d'adhésion « e-commerce CMI »** auprès de votre agence. Documents généralement demandés :
   - registre de commerce (modèle J) ou carte d'auto-entrepreneur ;
   - ICE, identifiant fiscal (IF), taxe professionnelle ;
   - statuts et CIN du gérant ;
   - RIB du compte professionnel ;
   - adresse du site et description de l'activité.
3. **Site conforme**, que le CMI vérifie avant d'ouvrir le compte (déjà en place sur le site) :
   - CGV, mentions légales, politique de confidentialité, politique de retour et de remboursement ;
   - prix en dirhams TTC, coordonnées (téléphone, email, adresse) ;
   - logos des cartes acceptées et mention 3D Secure.
4. **Nom de domaine propre** (ex. `mbestylishdress.ma` ou `.com`) : une adresse en `vercel.app` est
   souvent refusée. Le domaine se branche dans Vercel → *Settings* → *Domains*.
5. **Protection des données (loi 09-08)** : déclarer le traitement des données clients auprès de la **CNDP**.
6. **Droit de la consommation (loi 31-08)** : droit de rétractation, déjà prévu par la politique de retour.

Le CMI vous remet ensuite :

- un **identifiant marchand** (`clientid`) ;
- une **clé de magasin** (`storekey`, secrète) ;
- un accès à l'**environnement de test** et à son back-office ;
- des **cartes de test**.

---

## 4. Choix du modèle de paiement CMI

Le site sait faire les deux. On passe de l'un à l'autre avec une seule variable, sans toucher au code :

| `CMI_STORE_TYPE` | Ce que voit le client | Exigences |
|---|---|---|
| `3D_PAY` (par défaut) | Le **formulaire carte sur notre page** (celui que vous voyez), puis le 3D Secure de la banque | Le CMI doit **activer ce modèle** sur votre compte. Il demande en général le questionnaire de sécurité **PCI DSS SAQ A-EP**. |
| `3D_PAY_HOSTING` | Le client est redirigé vers la **page de paiement du CMI** pour saisir sa carte | Le plus simple à obtenir. PCI DSS minimal (SAQ A). |

👉 Demandez le modèle **3D_PAY** au CMI. S'il ne l'accorde pas tout de suite, mettez
`CMI_STORE_TYPE=3D_PAY_HOSTING` : le site affichera automatiquement « Vous allez être redirigé vers la
page sécurisée du CMI », sans autre modification.

Points à faire **confirmer par le support technique du CMI** pendant la recette :

- les paramètres pris en compte dans le calcul du `HASH` en 3D_PAY (le site signe tous les champs, sauf les champs carte saisis par le client) ;
- les valeurs de `cardType` (1 = Visa, 2 = Mastercard) ;
- le mode de transaction (`PreAuth` puis capture via la réponse `ACTION=POSTAUTH`).

---

## 5. Brancher le CMI sur le site (Vercel)

Dans Vercel → projet **mbe-stylishdress** → *Settings* → *Environment Variables* (environnement *Production*) :

| Variable | Valeur |
|---|---|
| `CMI_CLIENT_ID` | identifiant marchand fourni par le CMI |
| `CMI_STORE_KEY` | clé de magasin (cocher **Sensitive**) |
| `CMI_TEST_MODE` | `true` pendant la recette, `false` en réel |
| `CMI_SIMULATOR` | **supprimer** cette variable (sinon le simulateur reste actif) |
| `CMI_STORE_TYPE` | `3D_PAY` ou `3D_PAY_HOSTING` |
| `SITE_URL` | l'adresse définitive du site (ex. `https://www.mbestylishdress.ma`) |

À communiquer au CMI : l'URL de notification (**callback**)
`https://<votre-domaine>/api/paiement/cmi/callback`.

Puis redéployer le site.

### Recette (environnement de test CMI)

1. `CMI_TEST_MODE=true`, simulateur supprimé.
2. Passer des commandes avec les **cartes de test du CMI** : paiement accepté, refusé, 3D Secure échoué, abandon.
3. Vérifier dans le back-office de la boutique que les commandes passent en **Payée**, avec un numéro de transaction.
4. Vérifier les mêmes transactions dans le back-office CMI.
5. Le CMI valide la recette.

### Passage en réel

1. `CMI_TEST_MODE=false`, puis redéployer.
2. Faire un **vrai achat à petit montant** avec votre propre carte, puis l'annuler ou le rembourser depuis le back-office CMI.
3. Ouvrir la boutique (désactiver le mode maintenance).

---

## 6. Coûts et délais (ordre de grandeur, à négocier)

- **Commission** par transaction : souvent de l'ordre de 1,5 à 3 %, selon la banque et la carte (marocaine ou internationale).
- **Frais d'adhésion ou d'abonnement** : variables selon la banque, parfois offerts.
- **Délai d'ouverture** : généralement quelques semaines (dossier, vérification du site, recette).
- **Versement** des encaissements sur votre compte : sous quelques jours ouvrés.

---

## 7. Paiement à la livraison : bonnes pratiques

- **Confirmer chaque commande** par téléphone ou WhatsApp avant l'expédition, pour réduire les refus à la livraison.
- Travailler avec un **transporteur qui encaisse** (Amana ou des sociétés de livraison spécialisées dans le paiement à la livraison) et qui vous reverse les montants.
- Dans le back-office, une commande payée à la livraison passe en **Payée** au statut **Livrée**.

---

## 8. Check-list de lancement

- [ ] Compte bancaire professionnel et contrat CMI signés
- [ ] Nom de domaine branché sur Vercel, `SITE_URL` mis à jour
- [ ] Déclaration CNDP effectuée
- [ ] Variables CMI ajoutées, `CMI_SIMULATOR` supprimée
- [ ] Recette CMI validée (paiement accepté, refusé, 3D Secure échoué)
- [ ] `CMI_TEST_MODE=false`, achat réel de contrôle effectué
- [ ] Envoi des emails configuré (confirmations de commande)
- [ ] Vrais produits et photos en ligne, mode maintenance désactivé
