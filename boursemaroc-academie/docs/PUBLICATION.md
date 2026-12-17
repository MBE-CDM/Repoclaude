# Publier BourseMaroc Académie

Ordre conseillé : backend → comptes développeur → builds de test → fiches des stores → soumission.
Comptez 1 à 3 semaines, surtout à cause des vérifications d'identité et de la revue Apple.

## 0. Avant tout

- [ ] Société ou auto-entrepreneur immatriculé (requis pour un compte développeur « organisation »,
      fortement conseillé pour une app financière : Google et Apple le demandent souvent).
- [ ] Déclaration du traitement à la **CNDP** (loi 09-08) et, si les données sont hébergées hors du
      Maroc, **autorisation de transfert**. Reportez le numéro de récépissé dans
      `src/app/legal/confidentialite.tsx`.
- [ ] Compléter les mentions entre crochets dans `src/app/legal/*.tsx`.
- [ ] Faire valider les contenus listés dans `docs/CONTENU_A_VALIDER.md`.
- [ ] Publier la politique de confidentialité à une URL publique (le site web de l'app :
      `https://<votre-domaine>/legal/confidentialite`). Les deux stores l'exigent.

## 1. Préparer EAS

```bash
npm install -g eas-cli
eas login
eas init                     # crée le projet et remplit extra.eas.projectId dans app.json
```

Variables publiques (sans secret) dans EAS, pour chaque profil :

```bash
eas env:create --environment production --name EXPO_PUBLIC_SUPABASE_URL --value https://xxx.supabase.co
eas env:create --environment production --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value <clé anon>
eas env:create --environment production --name EXPO_PUBLIC_REVENUECAT_IOS_KEY --value appl_...
eas env:create --environment production --name EXPO_PUBLIC_REVENUECAT_ANDROID_KEY --value goog_...
eas env:create --environment production --name EXPO_PUBLIC_CERTIFICATE_VERIFY_URL --value https://<domaine>/verifier
```

Icône et écran de démarrage : remplacez `assets/images/icon.png` (1024×1024, sans transparence pour
iOS) et `assets/images/android-icon-*.png`.

## 2. Abonnements (RevenueCat)

1. Créez les produits d'abonnement dans App Store Connect (groupe « Premium », mensuel + annuel) et
   dans Google Play Console (Monétiser › Abonnements), avec les **mêmes identifiants**
   (ex. `premium_mensuel`, `premium_annuel`).
2. Dans RevenueCat : un projet, une app iOS, une app Android, un droit d'accès `premium`, une offre
   « default » avec les deux paquets.
3. Webhook RevenueCat → `https://<ref>.functions.supabase.co/revenuecat-webhook`, en-tête
   Authorization = `Bearer <REVENUECAT_WEBHOOK_AUTH>`.
4. L'identifiant utilisateur RevenueCat est l'UUID Supabase (passé par `initPurchases`).
5. Dans l'app (la version 1 est publiée sans achats intégrés) :
   ```bash
   npx expo install react-native-purchases
   ```
   puis remplacez `src/lib/purchases.ts` par l'implémentation ci-dessous, et ajoutez les clés
   `EXPO_PUBLIC_REVENUECAT_IOS_KEY` / `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` dans EAS. L'offre Premium
   réapparaît automatiquement. Si le build iOS échoue sur les « pods », relancez avec `--clear-cache`.

<details><summary>src/lib/purchases.ts avec RevenueCat</summary>

```ts
import { Platform } from 'react-native';
import Purchases, { type PurchasesPackage } from 'react-native-purchases';
import { useSettings } from '@/store/settings';

/** Identifiant du droit d'accès configuré dans RevenueCat. */
export const ENTITLEMENT = 'premium';

export interface Plan {
  id: string;
  label: string;
  price: string;
  period: 'mensuel' | 'annuel';
  raw?: PurchasesPackage;
}

let configured = false;

function apiKey() {
  return Platform.OS === 'ios' ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY : process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
}

export function purchasesAvailable(): boolean {
  const k = apiKey();
  return !!k && !k.endsWith('REMPLACER');
}

export async function initPurchases(userId?: string) {
  if (configured || !purchasesAvailable()) return;
  Purchases.configure({ apiKey: apiKey()!, appUserID: userId });
  configured = true;
  await refreshEntitlement();
}

export async function refreshEntitlement() {
  if (!configured) return;
  const info = await Purchases.getCustomerInfo();
  useSettings.getState().set({ isPremium: !!info.entitlements.active[ENTITLEMENT] });
}

/** Offres Premium définies dans App Store Connect / Google Play Console et regroupées dans RevenueCat. */
export async function getPlans(): Promise<Plan[]> {
  if (!configured) return [];
  const offerings = await Purchases.getOfferings();
  return (offerings.current?.availablePackages ?? []).map((p) => ({
    id: p.identifier,
    label: p.packageType === 'ANNUAL' ? 'Annuel' : 'Mensuel',
    price: p.product.priceString,
    period: p.packageType === 'ANNUAL' ? 'annuel' : 'mensuel',
    raw: p,
  }));
}

export async function buy(plan: Plan): Promise<boolean> {
  if (!plan.raw) return false;
  try {
    const { customerInfo } = await Purchases.purchasePackage(plan.raw);
    const ok = !!customerInfo.entitlements.active[ENTITLEMENT];
    useSettings.getState().set({ isPremium: ok });
    return ok;
  } catch (e) {
    if ((e as { userCancelled?: boolean }).userCancelled) return false;
    throw e;
  }
}

export async function restore(): Promise<boolean> {
  if (!configured) return false;
  const info = await Purchases.restorePurchases();
  const ok = !!info.entitlements.active[ENTITLEMENT];
  useSettings.getState().set({ isPremium: ok });
  return ok;
}
```

</details>

> Règle des stores : sur iOS et Android, le contenu numérique se vend **uniquement** par les achats
> intégrés. Le paiement CMI n'est proposé que sur le web, et l'application mobile ne doit pas
> renvoyer vers lui.

## 3. Android : Google Play Console

1. Compte développeur (25 $ une fois) sur play.google.com/console, vérification d'identité.
   Compte personnel récent : un **test fermé avec au moins 12 testeurs pendant 14 jours** est
   obligatoire avant la production.
2. Créer l'application : nom « BourseMaroc Académie », langue par défaut français, application,
   gratuite (avec achats intégrés).
3. Build :
   ```bash
   eas build --platform android --profile production      # fichier .aab signé par EAS
   ```
4. Premier envoi manuel du .aab dans Tests › Test interne (nécessaire pour activer l'API), puis
   envois automatiques :
   - Créez un compte de service Google Cloud avec accès à la Play Console, téléchargez la clé JSON
     dans `secrets/google-play-service-account.json` (dossier ignoré par git).
   - `eas submit --platform android --profile production`
5. Contenu de l'application (Règles › Contenu de l'application), à remplir avec soin :
   - Politique de confidentialité : URL publique.
   - Accès à l'application : « toutes les fonctionnalités sont accessibles sans identifiants »
     (le mode sans compte suffit pour la revue).
   - Annonces : non.
   - Classification du contenu : questionnaire IARC (éducation).
   - Public cible : 18 ans et plus.
   - **Sécurité des données** : e-mail (compte), nom, progression (activité dans l'app), achats ;
     chiffrées en transit ; suppression possible sur demande.
   - **Fonctionnalités financières** : déclarez « Aucune des fonctionnalités financières
     ci-dessus » ou la rubrique éducation financière selon le formulaire du moment ; précisez que
     l'app ne permet ni trading réel ni conseil, et que le simulateur est fictif.
6. Fiche Play Store : description courte (80 caractères), description longue reprenant
   l'avertissement « Contenu éducatif uniquement, ne constitue pas un conseil en investissement »,
   icône 512×512, image de présentation 1024×500, au moins 4 captures téléphone.
7. Production › Créer une release › pays : Maroc (et autres) › envoyer pour examen.

## 4. iOS : App Store Connect

1. Apple Developer Program (99 $/an) sur developer.apple.com, en tant qu'organisation (numéro
   D-U-N-S) : recommandé pour une app de finance.
2. Dans App Store Connect › Apps › « + » : nom, langue principale français, bundle ID
   `ma.boursemaroc.academie`, SKU libre. `eas submit` retrouve l'app tout seul par son bundle ID
   (sinon, ajoutez `submit.production.ios.ascAppId` dans `eas.json`).
3. Sign in with Apple : activé automatiquement par `usesAppleSignIn` ; configurez le fournisseur
   Apple dans Supabase (Services ID, clé .p8).
4. Build et envoi :
   ```bash
   eas build --platform ios --profile production   # EAS gère certificats et profils
   eas submit --platform ios --profile production   # envoie vers TestFlight
   ```
5. TestFlight : testez sur un vrai iPhone (achats en sandbox, notifications, PDF).
6. Fiche App Store :
   - Catégorie principale **Éducation** (secondaire : Finance).
   - Captures 6,9" (1320×2868) et 6,5", texte promotionnel, mots-clés (bourse, casablanca, masi,
     investir, apprendre, opcvm…).
   - Confidentialité de l'app : mêmes déclarations que la « Sécurité des données » Google.
   - Classement par âge : questionnaire ; pas de jeux d'argent (le simulateur n'a aucune valeur réelle).
   - Abonnements : attachez-les à la version, avec captures et nom localisé.
7. Notes pour la revue (Informations pour la vérification de l'app) — à écrire, car Apple examine
   de près les apps financières :
   > Application éducative. Elle ne permet aucune transaction réelle et ne donne aucun conseil en
   > investissement. Le simulateur utilise de l'argent virtuel et des sociétés fictives aux cours
   > générés localement. Le bouton « Commencer » (ou « Découvrir sans compte ») donne accès à tout
   > le contenu gratuit sans identifiant. Le contenu Premium s'achète uniquement par achat intégré.
8. Points de conformité présents dans l'app : suppression du compte depuis Profil (règle 5.1.1(v),
   fonction `delete-account`), restauration des achats (écran Abonnement), conditions et
   confidentialité accessibles avant l'achat, mention du renouvellement automatique.
9. Soumettre pour examen. Réponse sous 24 à 48 h en général.

## 5. Web (Vercel)

```bash
npm run build:web          # dist/
npx vercel deploy --prod   # vercel.json gère le routage des pages
```

Renseignez les variables `EXPO_PUBLIC_*` dans le projet Vercel, puis ajoutez le domaine aux
« Redirect URLs » de Supabase Auth et à `APP_URL`. Le paiement web passe par CMI : signez le contrat
commerçant avec votre banque, récupérez `clientid` et la clé magasin, testez sur
`https://testpayment.cmi.co.ma/fim/est3Dgate` avant la production.

## 6. Mises à jour

- Contenu (leçons, quiz) : tableau de bord `/admin`, aucune publication nécessaire.
- Correctifs JavaScript : `eas update --channel production` (mise à jour à distance).
- Nouveau module natif ou permission : nouveau build et nouvelle soumission.
