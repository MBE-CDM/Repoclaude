import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { Disclaimer, FadeIn, ProgressBar, Row, Screen, Tag, Txt } from '@/components/ui';
import { isLocked, t, useContent } from '@/lib/content';
import { displayedStreak, levelFor, localDay } from '@/logic/gamification';
import { useProgress } from '@/store/progress';
import { useSettings } from '@/store/settings';
import { fonts, useTheme } from '@/theme';

export default function Parcours() {
  const { c } = useTheme();
  const modules = useContent((s) => s.modules);
  const { xp, streak, lastActive, completedLessons, quizResults } = useProgress();
  const { track, isPremium, displayName } = useSettings();
  const lvl = levelFor(xp);
  const passed = modules.filter((m) => quizResults[m.id]?.passed).length;

  const status = (id: string) => {
    const m = modules.find((x) => x.id === id)!;
    if (isLocked(m, isPremium)) return 'locked' as const;
    if (quizResults[id]?.passed) return 'done' as const;
    const done = m.lessons.filter((l) => completedLessons[l.id]).length;
    if (done > 0) return 'current' as const;
    return 'open' as const;
  };

  // Prochaine leçon à faire : première leçon non terminée d'un module accessible.
  const next = modules
    .filter((m) => !isLocked(m, isPremium))
    .flatMap((m) => m.lessons.map((l) => ({ m, l })))
    .find(({ l }) => !completedLessons[l.id]);

  return (
    <Screen>
      <View style={[styles.header, { backgroundColor: c.navy }]}>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ gap: 2, flexShrink: 1 }}>
            <Txt variant="small" color={c.headerMuted}>{displayName ? `Bonjour ${displayName}` : 'Bonjour'}</Txt>
            <Txt variant="title" color="#FFFFFF" accessibilityRole="header">Votre parcours</Txt>
          </View>
          <Row>
            <View style={[styles.chip, { backgroundColor: c.navyDeep }]} accessibilityLabel={`Série de ${displayedStreak(streak, lastActive, localDay())} jours`}>
              <Icon name="flame" size={16} color={c.red} />
              <Txt variant="label" color="#FFFFFF">{displayedStreak(streak, lastActive, localDay())} j</Txt>
            </View>
            <View style={[styles.chip, { backgroundColor: c.navyDeep }]} accessibilityLabel={`${xp} points d'expérience`}>
              <Icon name="star" size={16} color={c.red} />
              <Txt variant="label" color="#FFFFFF">{xp} XP</Txt>
            </View>
          </Row>
        </Row>
        <View style={{ gap: 6 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt variant="caption" color={c.headerMuted}>Niveau {lvl.level} · {lvl.name}</Txt>
            <Txt variant="caption" color={c.headerMuted}>{passed} / {modules.length} modules</Txt>
          </Row>
          <ProgressBar value={passed / modules.length} color={c.red} track={c.navyDeep} />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.list}>
        {track === 'darija' && (
          <FadeIn>
            <View style={[styles.banner, { backgroundColor: c.primarySoft }]}>
              <Txt variant="small" color={c.primary}>Parcours en darija activé. Vous pouvez revenir au français dans Profil.</Txt>
            </View>
          </FadeIn>
        )}
        {next && (
          <FadeIn>
            <View style={[styles.resume, { backgroundColor: c.card, borderColor: c.line }]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt variant="caption" color={c.muted}>Reprendre</Txt>
                <Txt variant="h2" numberOfLines={2}>Module {next.m.position} · {t(next.l.content, track).title}</Txt>
              </View>
              <Pressable accessibilityRole="button" onPress={() => router.push(`/lecon/${next.l.id}`)} style={[styles.go, { backgroundColor: c.primary }]}>
                <Txt variant="label" color="#FFFFFF">Continuer</Txt>
              </Pressable>
            </View>
          </FadeIn>
        )}
        {modules.map((m, i) => {
          const st = status(m.id);
          const doneCount = m.lessons.filter((l) => completedLessons[l.id]).length;
          const tag =
            st === 'done' ? <Tag label="Terminé" tone="blue" /> :
            st === 'locked' ? <Tag label="Premium" tone="grey" /> :
            st === 'current' ? <Tag label={`En cours · ${Math.round((doneCount / Math.max(1, m.lessons.length)) * 100)} %`} tone="red" /> :
            m.lessons.length === 0 ? <Tag label="Bientôt" tone="grey" /> : null;
          const badgeBg = st === 'locked' ? c.soft : st === 'current' ? c.red : c.primary;
          return (
            <FadeIn key={m.id} delay={60 * i}>
                <Pressable onPress={() => router.push(st === 'locked' ? '/abonnement' : `/module/${m.id}`)} accessibilityRole="button" accessibilityLabel={`Module ${m.position}, ${t(m.title, track)}${st === 'locked' ? ', réservé Premium' : ''}`} style={[styles.card, { backgroundColor: c.card, borderColor: c.line }]}>
                  <View style={[styles.num, { backgroundColor: badgeBg }]}>
                    {st === 'locked' ? <Icon name="lock" size={18} color={c.muted} /> : <Txt color="#FFFFFF" style={{ fontFamily: fonts.display, fontSize: 16 }}>{m.position}</Txt>}
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt variant="h2" style={{ fontSize: 15 }}>{t(m.title, track)}</Txt>
                    <Txt variant="small" color={c.muted} numberOfLines={2}>{t(m.summary, track)}</Txt>
                  </View>
                  {tag}
                </Pressable>
            </FadeIn>
          );
        })}
      </ScrollView>
      <Disclaimer />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { padding: 20, paddingBottom: 16, gap: 16 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  list: { padding: 20, gap: 10 },
  banner: { padding: 12, borderRadius: 12 },
  resume: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1 },
  go: { paddingHorizontal: 14, paddingVertical: 11, borderRadius: 10, minHeight: 44, justifyContent: 'center' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1 },
  num: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
