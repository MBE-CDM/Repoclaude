import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn as RFadeIn, FadeInUp, ZoomIn, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { Icon } from '@/components/Icon';
import { Button, IconButton, Row, Screen, Txt } from '@/components/ui';
import { isLocked, t, useContent } from '@/lib/content';
import { haptic } from '@/lib/haptics';
import { QUIZ_PASS_RATIO, XP, quizPassed } from '@/logic/gamification';
import { useProgress } from '@/store/progress';
import { useSettings } from '@/store/settings';
import { useTheme } from '@/theme';
import { goBack } from '@/lib/nav';

export default function QuizScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const m = useContent((s) => s.modules.find((x) => x.id === id));
  const { track, isPremium } = useSettings();
  const recordQuiz = useProgress((s) => s.recordQuiz);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  if (!m || m.quiz.length === 0) return <Redirect href="/(tabs)" />;
  if (isLocked(m, isPremium)) return <Redirect href="/abonnement" />;

  const q = m.quiz[i];
  const total = m.quiz.length;
  const answered = picked !== null;
  const good = picked === q.correctIndex;

  const pick = (idx: number) => {
    if (answered) return;
    setPicked(idx);
    if (idx === q.correctIndex) {
      setScore((s) => s + 1);
      haptic.success();
    } else {
      haptic.error();
      shake.value = withSequence(withTiming(-8, { duration: 50 }), withTiming(8, { duration: 50 }), withTiming(-4, { duration: 50 }), withTiming(0, { duration: 50 }));
    }
  };

  const next = () => {
    if (i + 1 < total) {
      setI(i + 1);
      setPicked(null);
      return;
    }
    const passed = quizPassed(score, total);
    recordQuiz(m.id, { correct: score, total, passed });
    if (passed) haptic.success();
    setFinished(true);
  };

  if (finished) {
    const passed = quizPassed(score, total);
    return (
      <Screen edges={['top', 'bottom']}>
        <View style={styles.result}>
          <Animated.View entering={ZoomIn.duration(450)} style={[styles.medal, { backgroundColor: passed ? c.primarySoft : c.redSoft, borderColor: passed ? c.primary : c.red }]}>
            <Icon name={passed ? 'medal' : 'book'} size={56} color={passed ? c.primary : c.redDark} />
          </Animated.View>
          <Animated.View entering={FadeInUp.delay(200)} style={{ alignItems: 'center', gap: 8 }}>
            <Txt variant="display" style={{ textAlign: 'center' }}>{passed ? 'Module validé' : 'Encore un effort'}</Txt>
            <Txt color={c.muted} style={{ textAlign: 'center' }}>
              {score} bonne{score > 1 ? 's' : ''} réponse{score > 1 ? 's' : ''} sur {total}.{' '}
              {passed ? `+${score * XP.quizCorrect + XP.quizPassed} XP au premier passage.` : `Il faut ${Math.ceil(total * QUIZ_PASS_RATIO)} bonnes réponses pour valider.`}
            </Txt>
          </Animated.View>
          <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 24 }}>
            {!passed && <Button label="Revoir les leçons" kind="secondary" onPress={() => router.replace(`/module/${m.id}`)} />}
            <Button label={passed ? 'Continuer le parcours' : 'Recommencer le quiz'} onPress={() => (passed ? router.replace('/(tabs)') : (setI(0), setPicked(null), setScore(0), setFinished(false)))} />
          </View>
        </View>
      </Screen>
    );
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={[styles.top, { backgroundColor: c.card, borderColor: c.line }]}>
        <Row style={{ justifyContent: 'space-between' }}>
          <IconButton icon="close" label="Quitter le quiz" onPress={() => goBack()} />
          <Txt variant="label">Quiz · {t(m.title, track)}</Txt>
          <Txt variant="small" color={c.muted}>{i + 1} / {total}</Txt>
        </Row>
        <Row gap={6}>
          {m.quiz.map((_, k) => (
            <View key={k} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: k < i ? c.primary : k === i ? c.red : c.soft }} />
          ))}
        </Row>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }}>
        <Animated.View key={q.id} entering={RFadeIn.duration(220)} style={{ gap: 12 }}>
          <Txt variant="title" style={{ fontSize: 22, lineHeight: 28 }} accessibilityRole="header">{t(q.question, track)}</Txt>
          <Txt variant="small" color={c.muted}>Choisissez une réponse.</Txt>
          <Animated.View style={[{ gap: 10 }, shakeStyle]}>
            {t(q.options, track).map((o, k) => {
              const isGood = answered && k === q.correctIndex;
              const isBad = answered && k === picked && !good;
              return (
                <Pressable
                  key={k}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: picked === k, disabled: answered }}
                  onPress={() => pick(k)}
                  style={[styles.option, { backgroundColor: isGood ? c.primarySoft : isBad ? c.redSoft : c.card, borderColor: isGood ? c.primary : isBad ? c.redDark : c.line }]}
                >
                  <View style={[styles.letter, { backgroundColor: isGood ? c.primary : isBad ? c.redDark : c.soft }]}>
                    {isGood ? <Icon name="check" size={14} color="#FFFFFF" strokeWidth={3} /> : <Txt variant="label" color={isBad ? '#FFFFFF' : c.text}>{'ABCD'[k]}</Txt>}
                  </View>
                  <Txt style={{ flex: 1 }}>{o}</Txt>
                </Pressable>
              );
            })}
          </Animated.View>
          {answered && (
            <Animated.View entering={FadeInUp.duration(240)} style={[styles.feedback, { backgroundColor: good ? c.primarySoft : c.redSoft }]} accessibilityLiveRegion="polite">
              <Txt variant="h2" color={good ? c.primary : c.redDark}>{good ? `Bonne réponse, +${XP.quizCorrect} XP` : 'Pas tout à fait'}</Txt>
              <Txt variant="small">{t(q.explanation, track)}</Txt>
            </Animated.View>
          )}
        </Animated.View>
      </ScrollView>
      <View style={[styles.bottom, { borderColor: c.line, backgroundColor: c.card }]}>
        <Button label={i + 1 < total ? 'Question suivante' : 'Voir mon résultat'} disabled={!answered} onPress={next} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, gap: 12, borderBottomWidth: 1 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, minHeight: 56, borderRadius: 14, borderWidth: 2 },
  letter: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  feedback: { padding: 14, borderRadius: 14, gap: 6 },
  bottom: { padding: 16, borderTopWidth: 1 },
  result: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 18 },
  medal: { width: 120, height: 120, borderRadius: 36, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
});

