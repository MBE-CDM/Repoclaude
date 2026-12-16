import { Redirect } from 'expo-router';
import { goBack } from '@/lib/nav';
import { type ReactNode } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Switch, TextInput, View, type TextInputProps } from 'react-native';
import { IconButton, Row, Screen, Txt } from '@/components/ui';
import { useIsAdmin, useSession } from '@/lib/auth';
import { hasBackend } from '@/lib/supabase';
import { fonts, radius, useTheme } from '@/theme';

/** Cadre des écrans d'administration : vérifie la session et le rôle avant d'afficher quoi que ce soit. */
export function AdminScreen({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  const { c } = useTheme();
  const session = useSession();
  const isAdmin = useIsAdmin(session);

  let body: ReactNode;
  if (!hasBackend) body = <Txt color={c.muted}>Le tableau de bord nécessite Supabase (voir README, étape « Backend »).</Txt>;
  else if (!session) return <Redirect href="/connexion" />;
  else if (!isAdmin) body = <Txt color={c.muted}>Accès réservé aux administrateurs (profiles.role = « admin »).</Txt>;
  else body = children;

  return (
    <Screen>
      <Row style={[styles.bar, { borderColor: c.line, backgroundColor: c.card }]}>
        <IconButton icon="back" label="Retour" onPress={() => goBack('/admin')} />
        <Txt variant="h2" style={{ flex: 1 }} accessibilityRole="header" numberOfLines={1}>{title}</Txt>
        {right}
      </Row>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14, maxWidth: 900, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        {body}
      </ScrollView>
    </Screen>
  );
}

export function Field({ label, hint, multiline, mono, style, ...rest }: TextInputProps & { label: string; hint?: string; mono?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 4, flex: 1 }}>
      <Txt variant="label">{label}</Txt>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.muted}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        {...rest}
        style={[
          styles.field,
          { color: c.text, borderColor: c.line, backgroundColor: c.card, minHeight: multiline ? 220 : 46, fontFamily: mono ? 'monospace' : fonts.regular },
          style,
        ]}
      />
      {hint && <Txt variant="caption" color={c.muted}>{hint}</Txt>}
    </View>
  );
}

export function Flag({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const { c } = useTheme();
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <Txt>{label}</Txt>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: c.primary, false: c.line }} thumbColor="#FFFFFF" />
    </Row>
  );
}

export function Loading() {
  const { c } = useTheme();
  return <ActivityIndicator color={c.primary} style={{ marginTop: 40 }} />;
}

export function ErrorText({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return children ? (
    <View style={{ backgroundColor: c.redSoft, borderRadius: 10, padding: 12 }} accessibilityLiveRegion="polite">
      <Txt variant="small" color={c.redDark}>{children}</Txt>
    </View>
  ) : null;
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1 },
  field: { borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
});
