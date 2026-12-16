import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AdminScreen, ErrorText, Loading } from '@/components/AdminKit';
import { Icon } from '@/components/Icon';
import { Button, Row, Tag, Txt } from '@/components/ui';
import { admin, type AdminModule } from '@/lib/admin';
import { useContent } from '@/lib/content';
import { radius, useTheme } from '@/theme';

export default function AdminHome() {
  const { c } = useTheme();
  const refresh = useContent((s) => s.refresh);
  const [modules, setModules] = useState<AdminModule[] | null>(null);
  const [error, setError] = useState('');

  useFocusEffect(
    useCallback(() => {
      admin.modules().then(setModules).catch((e: Error) => setError(e.message));
    }, []),
  );

  return (
    <AdminScreen title="Tableau de bord">
      <Txt color={c.muted}>
        Les modifications sont enregistrées dans Supabase et apparaissent dans l’application au prochain lancement, sans nouvelle version sur les stores.
      </Txt>
      <ErrorText>{error}</ErrorText>
      {!modules && !error ? <Loading /> : null}
      {modules?.map((m) => (
        <Pressable key={m.id} accessibilityRole="button" onPress={() => router.push(`/admin/module/${m.id}`)} style={[styles.card, { backgroundColor: c.card, borderColor: c.line }]}>
          <View style={{ flex: 1, gap: 4 }}>
            <Txt variant="caption" color={c.muted}>Module {m.position} · {m.id}</Txt>
            <Txt variant="h2">{m.title_fr}</Txt>
            <Row gap={6} style={{ flexWrap: 'wrap' }}>
              <Tag label={m.published ? 'Publié' : 'Brouillon'} tone={m.published ? 'green' : 'grey'} />
              <Tag label={m.is_free ? 'Gratuit' : 'Premium'} tone={m.is_free ? 'blue' : 'red'} />
              {m.needs_expert_review && <Tag label="Validation expert" tone="red" />}
              {!m.title_darija && <Tag label="Darija manquant" tone="grey" />}
            </Row>
          </View>
          <Icon name="next" color={c.muted} />
        </Pressable>
      ))}
      <Button label="Recharger le catalogue de l’application" kind="secondary" onPress={() => refresh()} />
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: radius.md, padding: 14 },
});
