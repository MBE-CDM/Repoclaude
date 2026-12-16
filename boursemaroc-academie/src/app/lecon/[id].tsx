import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Disclaimer, FadeIn, IconButton, ProgressBar, Row, Screen, Txt } from '@/components/ui';
import type { Block, Track } from '@/data/types';
import { findLesson, isLocked, t, useContent } from '@/lib/content';
import { localVideo } from '@/lib/offline';
import { useProgress } from '@/store/progress';
import { useSettings } from '@/store/settings';
import { useTheme } from '@/theme';
import { goBack } from '@/lib/nav';

function LessonVideo({ uri, track }: { uri: string; track: Track }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
  });
  return (
    <View style={styles.video}>
      <VideoView player={player} style={{ width: '100%', height: '100%' }} nativeControls contentFit="cover" />
      <View style={styles.videoTag}>
        <Txt variant="caption" color="#FFFFFF">{track === 'darija' ? 'Vidéo en darija' : 'Vidéo en français'}</Txt>
      </View>
    </View>
  );
}

function BlockView({ b }: { b: Block }) {
  const { c } = useTheme();
  switch (b.type) {
    case 'text':
      return <Txt style={{ fontSize: 16, lineHeight: 25 }}>{b.text}</Txt>;
    case 'callout':
      return (
        <View style={[styles.callout, { backgroundColor: c.primarySoft }]}>
          <Txt variant="label" color={c.primary}>{b.title}</Txt>
          <Txt color={c.text}>{b.text}</Txt>
        </View>
      );
    case 'diagram':
      return (
        <View style={[styles.diagram, { backgroundColor: c.card, borderColor: c.line }]}>
          <Txt variant="label" color={c.primary}>{b.title}</Txt>
          <View style={{ gap: 8 }}>
            {b.items.map((it, i) => (
              <Row key={i} gap={10} style={{ alignItems: 'flex-start' }}>
                <View style={[styles.step, { backgroundColor: i % 2 ? c.redSoft : c.primarySoft }]}>
                  <Txt variant="label" color={i % 2 ? c.redDark : c.primary}>{i + 1}</Txt>
                </View>
                <Txt variant="small" style={{ flex: 1, paddingTop: 4 }}>{it}</Txt>
              </Row>
            ))}
          </View>
        </View>
      );
    case 'keypoints':
      return (
        <View style={[styles.diagram, { backgroundColor: c.soft, borderColor: c.line }]}>
          <Txt variant="label">À retenir</Txt>
          {b.items.map((it, i) => (
            <Txt key={i} variant="small">•  {it}</Txt>
          ))}
        </View>
      );
    case 'source':
      return <Txt variant="caption" color={c.muted}>{b.text}</Txt>;
  }
}

export default function LessonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const modules = useContent((s) => s.modules);
  const { track, isPremium } = useSettings();
  const completeLesson = useProgress((s) => s.completeLesson);
  const found = findLesson(modules, id);

  if (!found) return <Redirect href="/(tabs)" />;
  const { module: m, lesson, next, index } = found;
  if (isLocked(m, isPremium)) return <Redirect href="/abonnement" />;

  const content = t(lesson.content, track);
  const remote = lesson.video?.[track];
  const video = localVideo(m.id, lesson.id, track) ?? remote;

  const onDone = () => {
    completeLesson(lesson.id);
    if (next) router.replace(`/lecon/${next.id}`);
    else if (m.quiz.length) router.replace(`/quiz/${m.id}`);
    else goBack();
  };

  return (
    <Screen>
      <View style={[styles.top, { backgroundColor: c.card, borderColor: c.line }]}>
        <Row style={{ justifyContent: 'space-between' }}>
          <IconButton icon="back" label="Retour au module" onPress={() => goBack()} />
          <Txt variant="small" color={c.muted}>Module {m.position} · Leçon {index + 1} sur {m.lessons.length}</Txt>
          <View style={{ width: 44 }} />
        </Row>
        <ProgressBar value={(index + 1) / m.lessons.length} height={6} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 32 }}>
        <FadeIn>
          <Txt variant="title" accessibilityRole="header" style={{ fontSize: 26, lineHeight: 31 }}>{content.title}</Txt>
          <Txt variant="small" color={c.muted} style={{ marginTop: 6 }}>Lecture {lesson.durationMin} min · disponible hors ligne</Txt>
        </FadeIn>
        {video ? <LessonVideo uri={video} track={track} /> : null}
        {content.blocks.map((b, i) => (
          <FadeIn key={`${lesson.id}-${i}`} delay={60 * (i + 1)}>
            <BlockView b={b} />
          </FadeIn>
        ))}
      </ScrollView>
      <View style={[styles.bottom, { backgroundColor: c.card, borderColor: c.line }]}>
        <Disclaimer compact />
        <Button label={next ? 'J’ai compris, leçon suivante' : m.quiz.length ? 'J’ai compris, passer au quiz' : 'Terminer la leçon'} onPress={onDone} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, gap: 12, borderBottomWidth: 1 },
  video: { height: 200, borderRadius: 16, overflow: 'hidden', backgroundColor: '#163C80' },
  videoTag: { position: 'absolute', left: 12, top: 12, backgroundColor: '#0A1F38', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  callout: { padding: 14, borderRadius: 12, gap: 6 },
  diagram: { padding: 14, borderRadius: 14, borderWidth: 1, gap: 10 },
  step: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  bottom: { paddingHorizontal: 20, paddingBottom: 16, paddingTop: 4, gap: 8, borderTopWidth: 1 },
});
