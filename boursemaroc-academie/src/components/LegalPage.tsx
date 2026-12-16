import { goBack } from '@/lib/nav';
import { ScrollView, View } from 'react-native';
import { IconButton, Row, Screen, Txt } from '@/components/ui';
import { useTheme } from '@/theme';

export interface LegalSection {
  title: string;
  body: string[];
}

/** Gabarit commun des pages légales. Les mentions entre crochets sont à compléter avant publication. */
export function LegalPage({ title, updated, intro, sections }: { title: string; updated: string; intro?: string; sections: LegalSection[] }) {
  const { c } = useTheme();
  return (
    <Screen>
      <Row style={{ padding: 16 }}>
        <IconButton icon="back" label="Retour" onPress={() => goBack()} />
      </Row>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 16, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        <View style={{ gap: 4 }}>
          <Txt variant="title" accessibilityRole="header">{title}</Txt>
          <Txt variant="caption" color={c.muted}>Dernière mise à jour : {updated}</Txt>
        </View>
        {intro && <Txt>{intro}</Txt>}
        {sections.map((s) => (
          <View key={s.title} style={{ gap: 6 }}>
            <Txt variant="h2" accessibilityRole="header">{s.title}</Txt>
            {s.body.map((p, i) => (
              <Txt key={i} variant="body" color={c.text}>{p}</Txt>
            ))}
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}
