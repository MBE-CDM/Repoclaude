import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { Button, Disclaimer, FadeIn, IconButton, Row, Screen, Tag, Txt } from '@/components/ui';
import { isLocked, t, useContent } from '@/lib/content';
import { downloadModule } from '@/lib/offline';
import { useProgress } from '@/store/progress';
import { useSettings } from '@/store/settings';
import { useTheme } from '@/theme';
import { goBack } from '@/lib/nav';

export default function ModuleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const m = useContent((s) => s.modules.find((x) => x.id === id));
  const { track, isPremium } = useSettings();
  const { completedLessons, quizResults, downloadedModules, markDownloaded } = useProgress();
  const [downloading, setDownloading] = useState(false);

  if (!m) return <Redirect href="/(tabs)" />;
  if (isLocked(m, isPremium)) return <Redirect href="/abonnement" />;

  const done = m.lessons.filter((l) => completedLessons[l.id]).length;
  const allDone = m.lessons.length > 0 && done === m.lessons.length;
  const result = quizResults[m.id];

  return (
    <Screen>
      <View style={[styles.top, { borderColor: c.line, backgroundColor: c.card }]}>
        <IconButton icon="back" label="Retour" onPress={() => goBack()} />
        <Txt variant="small" color={c.muted}>Module {m.position}</Txt>
        <IconButton
          icon={downloadedModules[m.id] ? 'check' : 'download'}
          tone="primary"
          label={downloadedModules[m.id] ? 'Module disponible hors ligne' : 'Télécharger pour le mode hors ligne'}
          onPress={async () => {
            setDownloading(true);
            try {
              await downloadModule(m, track);
              markDownloaded(m.id);
            } finally {
              setDownloading(false);
            }
          }}
        />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }}>
        <Txt variant="title" accessibilityRole="header">{t(m.title, track)}</Txt>
        <Txt color={c.muted}>{t(m.summary, track)}</Txt>
        <Row>
          <Tag label={`${m.lessons.length} leçons`} tone="blue" />
          {downloadedModules[m.id] && <Tag label="Hors ligne" tone="green" />}
          {downloading && <Tag label="Téléchargement…" tone="grey" />}
          {m.needsExpertReview && <Tag label="Contenu en validation" tone="red" />}
        </Row>

        {m.lessons.length === 0 && (
          <View style={[styles.empty, { backgroundColor: c.soft }]}>
            <Txt variant="small" color={c.muted}>Les leçons de ce module arrivent bientôt. Elles sont ajoutées depuis le tableau de bord, sans mise à jour de l’application.</Txt>
          </View>
        )}

        {m.lessons.map((l, i) => {
          const ok = !!completedLessons[l.id];
          return (
            <FadeIn key={l.id} delay={50 * i}>
              <Pressable accessibilityRole="button" onPress={() => router.push(`/lecon/${l.id}`)} style={[styles.row, { backgroundColor: c.card, borderColor: c.line }]}>
                <View style={[styles.dot, { backgroundColor: ok ? c.primary : c.soft }]}>
                  {ok ? <Icon name="check" size={16} color="#FFFFFF" strokeWidth={3} /> : <Txt variant="label" color={c.muted}>{i + 1}</Txt>}
                </View>
                <View style={{ flex: 1 }}>
                  <Txt variant="h2" style={{ fontSize: 15 }}>{t(l.content, track).title}</Txt>
                  <Txt variant="small" color={c.muted}>{l.durationMin} min{l.video?.[track] ? ' · vidéo' : ''}</Txt>
                </View>
                <Icon name="next" size={18} color={c.muted} />
              </Pressable>
            </FadeIn>
          );
        })}

        {m.quiz.length > 0 && (
          <View style={[styles.quiz, { backgroundColor: c.card, borderColor: allDone ? c.primary : c.line }]}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Txt variant="h2">Quiz du module</Txt>
              {result && <Tag label={`${result.correct} / ${result.total}`} tone={result.passed ? 'green' : 'red'} />}
            </Row>
            <Txt variant="small" color={c.muted}>{m.quiz.length} questions. Il faut 80 % de bonnes réponses pour valider le module.</Txt>
            <Button label={result?.passed ? 'Refaire le quiz' : 'Commencer le quiz'} kind={allDone ? 'primary' : 'secondary'} onPress={() => router.push(`/quiz/${m.id}`)} />
          </View>
        )}
      </ScrollView>
      <Disclaimer />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 10, borderBottomWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1 },
  dot: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  quiz: { gap: 10, padding: 16, borderRadius: 14, borderWidth: 2, marginTop: 6 },
  empty: { padding: 14, borderRadius: 12 },
});
