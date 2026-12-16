import { type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type TextProps, type ViewStyle, type StyleProp } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { fonts, radius, useTheme } from '@/theme';
import { haptic } from '@/lib/haptics';
import { Icon, type IconName } from './Icon';

type Variant = 'display' | 'title' | 'h2' | 'body' | 'small' | 'caption' | 'label';

const sizes: Record<Variant, { fontSize: number; lineHeight: number; fontFamily: string }> = {
  display: { fontSize: 30, lineHeight: 34, fontFamily: fonts.display },
  title: { fontSize: 24, lineHeight: 29, fontFamily: fonts.display },
  h2: { fontSize: 17, lineHeight: 23, fontFamily: fonts.semibold },
  body: { fontSize: 15, lineHeight: 23, fontFamily: fonts.regular },
  small: { fontSize: 13, lineHeight: 18, fontFamily: fonts.regular },
  caption: { fontSize: 11, lineHeight: 15, fontFamily: fonts.regular },
  label: { fontSize: 13, lineHeight: 18, fontFamily: fonts.semibold },
};

export function Txt({ variant = 'body', color, style, ...rest }: TextProps & { variant?: Variant; color?: string }) {
  const { c } = useTheme();
  return <Text {...rest} style={[sizes[variant], { color: color ?? c.text }, style]} />;
}

export function Screen({ children, edges = ['top'], style }: { children: ReactNode; edges?: Edge[]; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <SafeAreaView edges={edges} style={[{ flex: 1, backgroundColor: c.bg }, style]}>
      {/* Sur iPad et grand écran, le contenu garde une largeur de lecture confortable, centrée. */}
      <View style={styles.column}>{children}</View>
    </SafeAreaView>
  );
}

/** Apparition douce vers le haut. Reanimated désactive l'animation si « Réduire les animations » est actif. */
export function FadeIn({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View entering={FadeInDown.duration(260).delay(delay)} style={style}>
      {children}
    </Animated.View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return <View style={[{ backgroundColor: c.card, borderColor: c.line, borderWidth: 1, borderRadius: radius.md, padding: 14 }, style]}>{children}</View>;
}

type BtnKind = 'primary' | 'secondary' | 'light' | 'danger' | 'ghost';

export function Button({
  label, onPress, kind = 'primary', icon, disabled, loading, style, accessibilityHint,
}: {
  label: string; onPress?: () => void; kind?: BtnKind; icon?: IconName; disabled?: boolean; loading?: boolean;
  style?: StyleProp<ViewStyle>; accessibilityHint?: string;
}) {
  const { c } = useTheme();
  const palette: Record<BtnKind, { bg: string; fg: string; border?: string }> = {
    primary: { bg: c.primary, fg: c.onPrimary },
    secondary: { bg: c.card, fg: c.text, border: c.line },
    light: { bg: '#FFFFFF', fg: '#0F2A4A' },
    danger: { bg: c.redDark, fg: '#FFFFFF' },
    ghost: { bg: 'transparent', fg: c.primary },
  };
  const p = palette[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled || !!loading }}
      disabled={disabled || loading}
      onPress={() => {
        haptic.light();
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: p.bg, borderColor: p.border ?? p.bg, opacity: disabled ? 0.5 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={p.fg} /> : icon ? <Icon name={icon} size={18} color={p.fg} /> : null}
      <Text style={{ color: p.fg, fontFamily: fonts.semibold, fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, tone = 'soft' }: { icon: IconName; label: string; onPress?: () => void; tone?: 'soft' | 'primary' | 'dark' }) {
  const { c } = useTheme();
  const bg = tone === 'primary' ? c.primarySoft : tone === 'dark' ? c.navyDeep : c.soft;
  const fg = tone === 'primary' ? c.primary : tone === 'dark' ? '#FFFFFF' : c.text;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={[styles.iconBtn, { backgroundColor: bg }]}>
      <Icon name={icon} size={20} color={fg} />
    </Pressable>
  );
}

export function ProgressBar({ value, color, track, height = 8 }: { value: number; color?: string; track?: string; height?: number }) {
  const { c } = useTheme();
  const v = Math.max(0, Math.min(1, value));
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }} style={{ height, borderRadius: 999, backgroundColor: track ?? c.soft, overflow: 'hidden' }}>
      <View style={{ width: `${v * 100}%`, height, borderRadius: 999, backgroundColor: color ?? c.primary }} />
    </View>
  );
}

export function Tag({ label, tone = 'blue' }: { label: string; tone?: 'blue' | 'red' | 'grey' | 'green' | 'solidRed' }) {
  const { c } = useTheme();
  const t = {
    blue: [c.primarySoft, c.primary],
    red: [c.redSoft, c.redDark],
    grey: [c.soft, c.muted],
    green: ['#DCFCE7', '#166534'],
    solidRed: [c.red, '#FFFFFF'],
  }[tone];
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: t[0], borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
      <Text style={{ color: t[1], fontFamily: fonts.bold, fontSize: 11 }}>{label}</Text>
    </View>
  );
}

/** Avertissement réglementaire visible sur les écrans pédagogiques et du simulateur. */
export function Disclaimer({ compact }: { compact?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ backgroundColor: c.soft, borderTopWidth: compact ? 0 : 1, borderColor: c.line, paddingHorizontal: 14, paddingVertical: 8 }}>
      <Txt variant="caption" color={c.muted} style={{ textAlign: 'center' }}>
        Contenu éducatif uniquement, ne constitue pas un conseil en investissement.
      </Txt>
    </View>
  );
}

export function Row({ children, gap = 8, style }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  column: { flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' },
  btn: { minHeight: 50, borderRadius: 12, borderWidth: 1, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  iconBtn: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
