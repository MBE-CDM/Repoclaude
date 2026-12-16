import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Sparkline } from '@/components/Sparkline';
import { Disclaimer, FadeIn, Row, Screen, Tag, Txt } from '@/components/ui';
import { SECURITIES } from '@/data/securities';
import { dayIndex, priceHistory } from '@/logic/market';
import { useLivePrices } from '@/lib/useMarket';
import { valuation } from '@/logic/simulator';
import { usePortfolio } from '@/store/portfolio';
import { fonts, useTheme } from '@/theme';

const mad = (n: number) => `${n.toLocaleString('fr-FR', { maximumFractionDigits: 0 })} MAD`;
const pct = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n * 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} %`;

export default function Simulateur() {
  const { c } = useTheme();
  const width = Math.min(useWindowDimensions().width, 760);
  const prices = useLivePrices();
  const { cash, positions, orders } = usePortfolio();
  const v = valuation({ cash, positions, orders }, prices);
  const pending = orders.filter((o) => o.status === 'pending');

  // Valeur sur 30 jours des positions actuelles (cours fictifs), plus les liquidités.
  const curve = useMemo(() => {
    const d = dayIndex();
    const hist = positions.map((p) => ({ p, h: priceHistory(SECURITIES.find((x) => x.ticker === p.ticker)!, d).slice(-30) }));
    const len = hist[0]?.h.length ?? 0;
    if (!len) return [cash, cash];
    return Array.from({ length: len }, (_, i) => cash + hist.reduce((sum, { p, h }) => sum + p.quantity * h[i], 0));
  }, [positions, cash]);

  const sectors = useMemo(() => {
    const by: Record<string, number> = {};
    positions.forEach((p) => {
      const s = SECURITIES.find((x) => x.ticker === p.ticker)!;
      by[s.sector] = (by[s.sector] ?? 0) + p.quantity * (prices[p.ticker] ?? p.avgPrice);
    });
    return Object.entries(by).sort((a, b) => b[1] - a[1]);
  }, [positions, prices]);
  const sectorColors = [c.primary, c.red, '#8DB0EC', c.navy, '#F2A3AD', c.muted];

  return (
    <Screen>
      <ScrollView>
        <View style={[styles.header, { backgroundColor: c.navy }]}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt variant="title" color="#FFFFFF" style={{ fontSize: 20 }} accessibilityRole="header">Mon portefeuille virtuel</Txt>
            <Tag label="DONNÉES FICTIVES" tone="solidRed" />
          </Row>
          <Txt variant="small" color={c.headerMuted}>Valeur totale</Txt>
          <Row style={{ alignItems: 'baseline' }}>
            <Txt color="#FFFFFF" style={{ fontFamily: fonts.display, fontSize: 32, lineHeight: 38 }}>{mad(v.total)}</Txt>
            <Txt variant="label" color={v.performance >= 0 ? '#86EFAC' : '#F2A3AD'}>{pct(v.performance)}</Txt>
          </Row>
          <Sparkline data={curve} width={width - 40} height={60} color="#8DB0EC" label="Valeur fictive de vos positions actuelles sur 30 jours" />
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt variant="caption" color={c.headerMuted}>Liquidités : {mad(cash)}</Txt>
            <Txt variant="caption" color={c.headerMuted}>Investi : {mad(v.invested)}</Txt>
          </Row>
        </View>

        <View style={{ padding: 20, gap: 12 }}>
          {sectors.length > 0 && (
            <View style={[styles.card, { backgroundColor: c.card, borderColor: c.line }]}>
              <Txt variant="label">Répartition par secteur</Txt>
              <View style={styles.bar}>
                {sectors.map(([s, val], i) => (
                  <View key={s} style={{ flex: val, backgroundColor: sectorColors[i % sectorColors.length] }} />
                ))}
              </View>
              <View style={styles.legend}>
                {sectors.map(([s, val], i) => (
                  <Row key={s} gap={6} style={{ width: '48%' }}>
                    <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: sectorColors[i % sectorColors.length] }} />
                    <Txt variant="caption" color={c.muted}>{s} {Math.round((val / v.invested) * 100)} %</Txt>
                  </Row>
                ))}
              </View>
            </View>
          )}

          <Txt variant="h2">{positions.length ? 'Mes positions' : 'Le marché fictif'}</Txt>
          {positions.map((p, i) => {
            const s = SECURITIES.find((x) => x.ticker === p.ticker)!;
            const price = prices[p.ticker];
            const perf = (price - p.avgPrice) / p.avgPrice;
            return (
              <FadeIn key={p.ticker} delay={40 * i}>
                <Pressable accessibilityRole="button" onPress={() => router.push(`/ordre/${p.ticker}`)} style={[styles.row, { backgroundColor: c.card, borderColor: c.line }]}>
                  <View style={[styles.tk, { backgroundColor: c.soft }]}><Txt variant="caption" style={{ fontFamily: fonts.bold }}>{p.ticker}</Txt></View>
                  <View style={{ flex: 1 }}>
                    <Txt variant="label">{s.name} (fictif)</Txt>
                    <Txt variant="caption" color={c.muted}>{p.quantity} actions · {s.sector}</Txt>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Txt variant="label">{mad(p.quantity * price)}</Txt>
                    <Txt variant="caption" color={perf >= 0 ? c.up : c.down} style={{ fontFamily: fonts.semibold }}>{pct(perf)}</Txt>
                  </View>
                </Pressable>
              </FadeIn>
            );
          })}

          {positions.length > 0 && <Txt variant="h2" style={{ marginTop: 8 }}>Le marché fictif</Txt>}
          {SECURITIES.map((s) => (
            <Pressable key={s.ticker} accessibilityRole="button" onPress={() => router.push(`/ordre/${s.ticker}`)} style={[styles.row, { backgroundColor: c.card, borderColor: c.line }]}>
              <View style={[styles.tk, { backgroundColor: c.primarySoft }]}><Txt variant="caption" color={c.primary} style={{ fontFamily: fonts.bold }}>{s.ticker}</Txt></View>
              <View style={{ flex: 1 }}>
                <Txt variant="label">{s.name} (fictif)</Txt>
                <Txt variant="caption" color={c.muted}>{s.sector}</Txt>
              </View>
              <Txt variant="label">{prices[s.ticker].toLocaleString('fr-FR', { minimumFractionDigits: 2 })} MAD</Txt>
            </Pressable>
          ))}

          {pending.length > 0 && (
            <Txt variant="small" color={c.muted}>{pending.length} ordre{pending.length > 1 ? 's' : ''} à cours limité en attente d’exécution.</Txt>
          )}
          <Txt variant="caption" color={c.muted}>
            Sociétés et cours entièrement fictifs, générés à des fins pédagogiques. Aucun lien avec des titres réellement cotés. Capital de départ : 100 000 MAD virtuels.
          </Txt>
        </View>
      </ScrollView>
      <Disclaimer />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { padding: 20, gap: 8 },
  card: { padding: 14, borderRadius: 14, borderWidth: 1, gap: 10 },
  bar: { flexDirection: 'row', height: 12, borderRadius: 999, overflow: 'hidden' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6, justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: 1 },
  tk: { width: 44, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
