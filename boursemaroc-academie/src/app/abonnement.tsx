import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Icon } from '@/components/Icon';
import { Button, IconButton, Row, Screen, Tag, Txt } from '@/components/ui';
import { buy, getPlans, purchasesAvailable, refreshEntitlement, restore, type Plan } from '@/lib/purchases';
import { useSettings } from '@/store/settings';
import { radius, useTheme } from '@/theme';
import { goBack } from '@/lib/nav';

const BENEFITS = [
  'Modules 4 à 8 : investir, fiscalité, analyse, risque, finance participative',
  'Certificat PDF vérifiable en fin de parcours',
  'Toutes les leçons téléchargeables hors ligne',
  'Nouveaux contenus ajoutés chaque mois',
];

export default function Abonnement() {
  const { c } = useTheme();
  const isPremium = useSettings((s) => s.isPremium);
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Au retour de la page de paiement CMI (web), l'abonnement activé par cmi-callback est relu ici.
    refreshEntitlement().catch(() => {});
    getPlans()
      .then((p) => {
        setPlans(p);
        setSelected(p.find((x) => x.period === 'annuel')?.id ?? p[0]?.id ?? null);
      })
      .catch(() => setPlans([]));
  }, []);

  const plan = plans?.find((p) => p.id === selected);

  const purchase = async () => {
    if (!plan) return;
    setBusy(true);
    try {
      if (await buy(plan)) goBack();
    } catch (e) {
      Alert.alert('Paiement non abouti', (e as Error).message ?? 'Réessayez plus tard.');
    } finally {
      setBusy(false);
    }
  };

  const restorePurchases = async () => {
    setBusy(true);
    try {
      const ok = await restore();
      Alert.alert(ok ? 'Abonnement restauré' : 'Aucun abonnement trouvé', ok ? 'Merci, votre accès Premium est actif.' : 'Aucun achat actif n’est associé à ce compte.');
      if (ok) goBack();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <Row style={{ padding: 16, justifyContent: 'flex-end' }}>
        <IconButton icon="close" label="Fermer" onPress={() => goBack()} />
      </Row>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 20, gap: 18 }}>
        <View style={{ gap: 8 }}>
          <Tag label="PREMIUM" tone="solidRed" />
          <Txt variant="display" accessibilityRole="header">Allez au bout du parcours</Txt>
          <Txt color={c.muted}>Les modules 1 à 3 restent gratuits, sans limite de durée.</Txt>
        </View>

        <View style={{ gap: 10 }}>
          {BENEFITS.map((b, i) => (
            <Animated.View key={b} entering={FadeInDown.delay(60 * i)}>
              <Row gap={10} style={{ alignItems: 'flex-start' }}>
                <View style={[styles.tick, { backgroundColor: c.primarySoft }]}>
                  <Icon name="check" size={14} color={c.primary} />
                </View>
                <Txt style={{ flex: 1 }}>{b}</Txt>
              </Row>
            </Animated.View>
          ))}
        </View>

        {isPremium ? (
          <View style={[styles.plan, { borderColor: c.primary, backgroundColor: c.primarySoft }]}>
            <Txt variant="h2">Votre accès Premium est actif</Txt>
            <Txt variant="small" color={c.muted}>Gérez ou résiliez votre abonnement depuis {Platform.OS === 'ios' ? 'les réglages de votre identifiant Apple' : Platform.OS === 'android' ? 'Google Play > Abonnements' : 'votre espace client'}.</Txt>
          </View>
        ) : plans === null ? (
          <Txt color={c.muted}>Chargement des offres…</Txt>
        ) : plans.length === 0 ? (
          <View style={[styles.plan, { borderColor: c.line, backgroundColor: c.card }]}>
            <Txt variant="h2">Offres bientôt disponibles</Txt>
            <Txt variant="small" color={c.muted}>
              {purchasesAvailable()
                ? 'Les offres n’ont pas pu être chargées. Vérifiez votre connexion.'
                : 'Mode démonstration : les achats intégrés (App Store, Google Play) et le paiement CMI sur le web ne sont pas encore configurés.'}
            </Txt>
          </View>
        ) : (
          <View style={{ gap: 10 }} accessibilityRole="radiogroup">
            {plans.map((p) => {
              const on = p.id === selected;
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => setSelected(p.id)}
                  style={[styles.plan, { borderColor: on ? c.primary : c.line, backgroundColor: on ? c.primarySoft : c.card }]}
                >
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Txt variant="h2">{p.label}</Txt>
                    {p.period === 'annuel' && <Tag label="LE PLUS CHOISI" tone="red" />}
                  </Row>
                  <Txt variant="title">{p.price}<Txt variant="small" color={c.muted}> / {p.period === 'annuel' ? 'an' : 'mois'}</Txt></Txt>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>

      {!isPremium && (
        <View style={{ padding: 20, gap: 8, borderTopWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
          <Button label={plan ? `S’abonner · ${plan.price}` : 'S’abonner'} disabled={!plan} loading={busy} onPress={purchase} />
          <Button label="Restaurer mes achats" kind="ghost" onPress={restorePurchases} disabled={busy} />
          <Txt variant="caption" color={c.muted} style={{ textAlign: 'center' }}>
            {Platform.OS === 'web'
              ? 'Paiement sécurisé par CMI. Renouvellement selon la période choisie, résiliable à tout moment.'
              : `Abonnement à renouvellement automatique, débité sur votre compte ${Platform.OS === 'ios' ? 'Apple' : 'Google Play'}. Résiliable à tout moment, au moins 24 h avant la fin de la période.`}
          </Txt>
          <Row style={{ justifyContent: 'center' }} gap={16}>
            <Txt variant="caption" color={c.primary} accessibilityRole="link" onPress={() => router.push('/legal/conditions')}>Conditions</Txt>
            <Txt variant="caption" color={c.primary} accessibilityRole="link" onPress={() => router.push('/legal/confidentialite')}>Confidentialité</Txt>
          </Row>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tick: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  plan: { borderWidth: 1.5, borderRadius: radius.md, padding: 16, gap: 6 },
});
