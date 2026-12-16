import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { Disclaimer, FadeIn, Row, Screen, Txt } from '@/components/ui';
import { GLOSSARY, GLOSSARY_CATEGORIES } from '@/data/glossary';
import { haptic } from '@/lib/haptics';
import { fonts, radius, useTheme } from '@/theme';

/** Recherche sans tenir compte des accents ni de la casse. */
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function Glossaire() {
  const { c } = useTheme();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<(typeof GLOSSARY_CATEGORIES)[number]>('Tous');
  const [open, setOpen] = useState<string | null>(null);

  const items = useMemo(() => {
    const n = norm(q.trim());
    return GLOSSARY.filter((g) => (cat === 'Tous' || g.category === cat) && (!n || norm(g.term).includes(n) || norm(g.definition).includes(n))).sort((a, b) =>
      a.term.localeCompare(b.term, 'fr'),
    );
  }, [q, cat]);

  return (
    <Screen>
      <View style={[styles.header, { backgroundColor: c.navy }]}>
        <Txt variant="title" color="#FFFFFF" accessibilityRole="header">Glossaire</Txt>
        <Txt variant="small" color={c.headerMuted}>{GLOSSARY.length} termes essentiels de la Bourse de Casablanca</Txt>
        <Row style={[styles.search, { backgroundColor: c.card }]}>
          <Icon name="search" size={18} color={c.muted} />
          <TextInput
            accessibilityLabel="Rechercher un terme"
            placeholder="Rechercher : dividende, MASI…"
            placeholderTextColor={c.muted}
            value={q}
            onChangeText={setQ}
            style={[styles.input, { color: c.text }]}
            returnKeyType="search"
          />
          {q.length > 0 && (
            <Pressable accessibilityRole="button" accessibilityLabel="Effacer la recherche" onPress={() => setQ('')} hitSlop={8}>
              <Icon name="close" size={18} color={c.muted} />
            </Pressable>
          )}
        </Row>
      </View>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 12, gap: 8 }}>
          {GLOSSARY_CATEGORIES.map((k) => {
            const on = k === cat;
            return (
              <Pressable
                key={k}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  haptic.select();
                  setCat(k);
                }}
                style={[styles.chip, { backgroundColor: on ? c.primary : c.card, borderColor: on ? c.primary : c.line }]}
              >
                <Txt variant="label" color={on ? '#FFFFFF' : c.text}>{k}</Txt>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <FlatList
        data={items}
        keyExtractor={(g) => g.id}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 20, gap: 8 }}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Txt variant="small" color={c.muted} style={{ textAlign: 'center', marginTop: 30 }}>Aucun terme ne correspond à « {q} ».</Txt>}
        renderItem={({ item, index }) => {
          const expanded = open === item.id;
          return (
            <FadeIn delay={Math.min(index, 8) * 30}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                onPress={() => setOpen(expanded ? null : item.id)}
                style={[styles.card, { backgroundColor: c.card, borderColor: expanded ? c.primary : c.line }]}
              >
                <Row style={{ justifyContent: 'space-between' }}>
                  <Txt variant="h2">{item.term}</Txt>
                  <Txt variant="caption" color={c.primary} style={{ fontFamily: fonts.semibold }}>{item.category}</Txt>
                </Row>
                <Txt variant="small" color={c.muted} numberOfLines={expanded ? undefined : 2}>{item.definition}</Txt>
                {expanded && item.moduleId && (
                  <Pressable accessibilityRole="link" onPress={() => router.push(`/module/${item.moduleId}`)}>
                    <Txt variant="label" color={c.primary}>Voir le module associé →</Txt>
                  </Pressable>
                )}
              </Pressable>
            </FadeIn>
          );
        }}
      />
      <Disclaimer />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 18, gap: 6 },
  search: { marginTop: 8, borderRadius: radius.md, paddingHorizontal: 12, minHeight: 48 },
  input: { flex: 1, fontFamily: fonts.regular, fontSize: 15, paddingVertical: 10 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  card: { borderWidth: 1, borderRadius: radius.md, padding: 14, gap: 6 },
});
