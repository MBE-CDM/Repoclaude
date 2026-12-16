import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn as RFadeIn, SlideInDown, ZoomIn } from 'react-native-reanimated';
import { Icon } from '@/components/Icon';
import { Sparkline } from '@/components/Sparkline';
import { Button, Card, Disclaimer, IconButton, Row, Screen, Tag, Txt } from '@/components/ui';
import { SECURITIES } from '@/data/securities';
import { haptic } from '@/lib/haptics';
import { useHistory, useLivePrices } from '@/lib/useMarket';
import { XP } from '@/logic/gamification';
import { estimate, type OrderError, type OrderType, type Side } from '@/logic/simulator';
import { usePortfolio } from '@/store/portfolio';
import { useProgress } from '@/store/progress';
import { fonts, radius, useTheme } from '@/theme';
import { goBack } from '@/lib/nav';

const mad = (n: number, d = 2) => `${n.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d })} MAD`;

const ERRORS: Record<OrderError, string> = {
  quantity: 'Indiquez une quantité entière supérieure à zéro.',
  cash: 'Liquidités virtuelles insuffisantes pour cet ordre.',
  shares: 'Vous ne détenez pas assez de titres (ordres de vente en attente compris).',
  limit: 'Indiquez un prix limite valide.',
};

export default function Ordre() {
  const { ticker } = useLocalSearchParams<{ ticker: string }>();
  const back = () => goBack('/simulateur');
  const { c } = useTheme();
  const width = Math.min(useWindowDimensions().width, 760);
  const sec = SECURITIES.find((s) => s.ticker === ticker);
  const prices = useLivePrices();
  const { history, change } = useHistory(ticker ?? '', 90);
  const { positions, orders, cash, place, cancel } = usePortfolio();
  const addXp = useProgress((s) => s.addXp);

  const [side, setSide] = useState<Side>('buy');
  const [type, setType] = useState<OrderType>('market');
  const [qty, setQty] = useState(10);
  const [limit, setLimit] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<null | { status: 'filled' | 'pending'; price?: number }>(null);

  if (!sec) {
    return (
      <Screen>
        <View style={{ padding: 20, gap: 12 }}>
          <Txt variant="title">Titre introuvable</Txt>
          <Button label="Retour au simulateur" onPress={() => back()} />
        </View>
      </Screen>
    );
  }

  const price = prices[sec.ticker];
  const pos = positions.find((p) => p.ticker === sec.ticker);
  const limitPrice = type === 'limit' ? Number(limit.replace(',', '.')) : undefined;
  const ref = type === 'limit' && limitPrice ? limitPrice : price;
  const est = estimate(side, qty, ref);
  const pending = orders.filter((o) => o.status === 'pending' && o.ticker === sec.ticker);
  const support = Math.min(...history.slice(-30));

  const submit = () => {
    const hadOrder = orders.some((o) => o.status === 'filled');
    const r = place({ ticker: sec.ticker, side, type, quantity: qty, limitPrice }, price);
    setConfirming(false);
    if ('error' in r) {
      haptic.error();
      setError(ERRORS[r.error]);
      return;
    }
    haptic.success();
    if (!hadOrder && r.order.status === 'filled') addXp(XP.firstOrder);
    setDone({ status: r.order.status === 'filled' ? 'filled' : 'pending', price: r.order.filledPrice });
  };

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Row style={{ padding: 16, justifyContent: 'space-between' }}>
          <IconButton icon="back" label="Retour" onPress={() => back()} />
          <Tag label="DONNÉES FICTIVES" tone="solidRed" />
        </Row>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, gap: 14 }} keyboardShouldPersistTaps="handled">
          <View style={{ gap: 2 }}>
            <Txt variant="caption" color={c.muted}>{sec.ticker} · {sec.sector} · société fictive</Txt>
            <Txt variant="title" accessibilityRole="header">{sec.name}</Txt>
            <Row style={{ alignItems: 'baseline' }}>
              <Txt style={{ fontFamily: fonts.display, fontSize: 28, lineHeight: 34 }}>{mad(price)}</Txt>
              <Txt variant="label" color={change >= 0 ? c.up : c.down}>
                {change >= 0 ? '+' : '−'}{Math.abs(change * 100).toFixed(2).replace('.', ',')} % aujourd'hui
              </Txt>
            </Row>
          </View>

          <Card style={{ gap: 6 }}>
            <Sparkline data={history} width={width - 70} height={110} color={c.primary} support={support} label={`Cours fictif de ${sec.name} sur 90 jours`} />
            <Txt variant="caption" color={c.muted}>90 jours · la ligne pointillée marque le plus bas des 30 derniers jours (notion de support, module 6).</Txt>
          </Card>

          {pos && (
            <Card style={{ gap: 4 }}>
              <Txt variant="label">Votre position</Txt>
              <Txt variant="small" color={c.muted}>
                {pos.quantity} titres · prix moyen {mad(pos.avgPrice)} · valeur {mad(pos.quantity * price)}
              </Txt>
            </Card>
          )}

          <Segment
            value={side}
            onChange={(v) => setSide(v)}
            options={[{ v: 'buy', label: 'Acheter' }, { v: 'sell', label: 'Vendre' }]}
          />
          <Segment
            value={type}
            onChange={(v) => setType(v)}
            options={[{ v: 'market', label: 'Au marché' }, { v: 'limit', label: 'À cours limité' }]}
          />
          <Txt variant="caption" color={c.muted}>
            {type === 'market'
              ? 'Exécuté immédiatement au cours affiché. Le prix final n’est pas maîtrisé sur un vrai marché.'
              : side === 'buy'
                ? 'Exécuté seulement si le cours descend à votre limite ou en dessous. L’exécution n’est pas garantie.'
                : 'Exécuté seulement si le cours monte à votre limite ou au-dessus. L’exécution n’est pas garantie.'}
          </Txt>

          <View style={{ gap: 6 }}>
            <Txt variant="label">Quantité</Txt>
            <Row style={[styles.stepper, { borderColor: c.line, backgroundColor: c.card }]}>
              <IconButton icon="minus" label="Diminuer la quantité" onPress={() => setQty((q) => Math.max(1, q - 1))} />
              <TextInput
                accessibilityLabel="Quantité"
                keyboardType="number-pad"
                value={String(qty)}
                onChangeText={(s) => setQty(Math.max(0, parseInt(s.replace(/\D/g, '') || '0', 10)))}
                style={[styles.input, { color: c.text }]}
              />
              <IconButton icon="plus" label="Augmenter la quantité" onPress={() => setQty((q) => q + 1)} />
            </Row>
          </View>

          {type === 'limit' && (
            <View style={{ gap: 6 }}>
              <Txt variant="label">Prix limite (MAD)</Txt>
              <TextInput
                accessibilityLabel="Prix limite en dirhams"
                keyboardType="decimal-pad"
                placeholder={price.toFixed(2).replace('.', ',')}
                placeholderTextColor={c.muted}
                value={limit}
                onChangeText={setLimit}
                style={[styles.field, { color: c.text, borderColor: c.line, backgroundColor: c.card }]}
              />
            </View>
          )}

          <Card style={{ gap: 6 }}>
            <Line label="Montant brut" value={mad(est.gross)} />
            <Line label="Frais simulés (0,6 %)" value={mad(est.fee)} />
            <Line label={side === 'buy' ? 'Total débité' : 'Total crédité'} value={mad(est.total)} strong />
            <Line label="Liquidités virtuelles" value={mad(cash)} />
          </Card>

          {error && (
            <Animated.View entering={RFadeIn} style={[styles.alert, { backgroundColor: c.redSoft }]} accessibilityLiveRegion="polite">
              <Txt variant="small" color={c.redDark}>{error}</Txt>
            </Animated.View>
          )}

          <Button
            label={side === 'buy' ? 'Vérifier l’achat fictif' : 'Vérifier la vente fictive'}
            kind={side === 'buy' ? 'primary' : 'danger'}
            onPress={() => {
              setError(null);
              setConfirming(true);
            }}
          />

          {pending.length > 0 && (
            <View style={{ gap: 8 }}>
              <Txt variant="label">Ordres en attente</Txt>
              {pending.map((o) => (
                <Card key={o.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Txt variant="small">
                    {o.side === 'buy' ? 'Achat' : 'Vente'} {o.quantity} à {mad(o.limitPrice ?? 0)}
                  </Txt>
                  <Button label="Annuler" kind="ghost" onPress={() => cancel(o.id)} />
                </Card>
              ))}
            </View>
          )}
        </ScrollView>
        <Disclaimer />
      </KeyboardAvoidingView>

      {(confirming || done) && (
        <Animated.View entering={RFadeIn.duration(180)} style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Fermer" onPress={() => (done ? back() : setConfirming(false))} />
          <Animated.View entering={SlideInDown.duration(280)} style={[styles.sheet, { backgroundColor: c.card }]}>
            {done ? (
              <View style={{ alignItems: 'center', gap: 10 }}>
                <Animated.View entering={ZoomIn.springify()} style={[styles.check, { backgroundColor: done.status === 'filled' ? c.up : c.primary }]}>
                  <Icon name="check" size={30} color="#FFFFFF" />
                </Animated.View>
                <Txt variant="h2">{done.status === 'filled' ? 'Ordre fictif exécuté' : 'Ordre fictif en attente'}</Txt>
                <Txt variant="small" color={c.muted} style={{ textAlign: 'center' }}>
                  {done.status === 'filled'
                    ? `${qty} titres ${sec.ticker} à ${mad(done.price ?? price)}. Aucun argent réel n’est engagé.`
                    : 'Il sera exécuté si le cours fictif atteint votre limite. Vous pouvez l’annuler à tout moment.'}
                </Txt>
                <Button label="Retour au portefeuille" onPress={() => back()} style={{ alignSelf: 'stretch' }} />
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                <Txt variant="h2">Confirmer l’ordre fictif</Txt>
                <Txt variant="small" color={c.muted}>
                  {side === 'buy' ? 'Achat' : 'Vente'} de {qty} {sec.ticker} {type === 'market' ? 'au marché' : `à ${mad(limitPrice ?? 0)} ${side === 'buy' ? 'maximum' : 'minimum'}`}.
                </Txt>
                <Line label={side === 'buy' ? 'Total estimé' : 'Montant estimé'} value={mad(est.total)} strong />
                <Txt variant="caption" color={c.muted}>Simulation pédagogique avec de l’argent fictif et des sociétés inventées.</Txt>
                <Button label="Confirmer" kind={side === 'buy' ? 'primary' : 'danger'} onPress={submit} />
                <Button label="Modifier" kind="secondary" onPress={() => setConfirming(false)} />
              </View>
            )}
          </Animated.View>
        </Animated.View>
      )}
    </Screen>
  );
}

function Segment<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { v: T; label: string }[] }) {
  const { c } = useTheme();
  return (
    <View style={[styles.segment, { backgroundColor: c.soft }]} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.v === value;
        return (
          <Pressable
            key={o.v}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              haptic.light();
              onChange(o.v);
            }}
            style={[styles.segItem, on && { backgroundColor: c.card, borderColor: c.line, borderWidth: 1 }]}
          >
            <Txt variant="label" color={on ? c.primary : c.muted}>{o.label}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  const { c } = useTheme();
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <Txt variant={strong ? 'label' : 'small'} color={strong ? c.text : c.muted}>{label}</Txt>
      <Txt variant={strong ? 'label' : 'small'}>{value}</Txt>
    </Row>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: 'row', borderRadius: 12, padding: 4 },
  segItem: { flex: 1, minHeight: 42, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  stepper: { borderWidth: 1, borderRadius: radius.md, padding: 4, justifyContent: 'space-between' },
  input: { flex: 1, minWidth: 0, width: 40, textAlign: 'center', fontFamily: fonts.display, fontSize: 22 },
  field: { borderWidth: 1, borderRadius: radius.md, minHeight: 50, paddingHorizontal: 14, fontFamily: fonts.regular, fontSize: 16 },
  alert: { borderRadius: 12, padding: 12 },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(10,31,56,0.55)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 22, paddingBottom: 34 },
  check: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
});
