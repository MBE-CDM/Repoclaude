import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AdminScreen, ErrorText, Field, Flag, Loading } from '@/components/AdminKit';
import { Icon } from '@/components/Icon';
import { Button, Row, Tag, Txt } from '@/components/ui';
import { admin, type AdminLesson, type AdminModule, type AdminQuestion } from '@/lib/admin';
import { radius, useTheme } from '@/theme';

export default function AdminModuleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [m, setM] = useState<AdminModule | null>(null);
  const [lessons, setLessons] = useState<AdminLesson[]>([]);
  const [questions, setQuestions] = useState<AdminQuestion[]>([]);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      Promise.all([admin.module(id), admin.lessons(id), admin.questions(id)])
        .then(([mm, l, q]) => {
          setM(mm);
          setLessons(l);
          setQuestions(q);
        })
        .catch((e: Error) => setError(e.message));
    }, [id]),
  );

  const patch = (p: Partial<AdminModule>) => {
    setSaved(false);
    setM((x) => (x ? { ...x, ...p } : x));
  };

  const save = async () => {
    if (!m) return;
    if (!m.title_fr.trim()) return setError('Le titre en français est obligatoire.');
    setBusy(true);
    setError('');
    try {
      await admin.saveModule({ ...m, title_darija: m.title_darija || null, summary_darija: m.summary_darija || null });
      setSaved(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminScreen title={m ? `Module ${m.position}` : 'Module'}>
      <ErrorText>{error}</ErrorText>
      {!m ? (
        !error && <Loading />
      ) : (
        <>
          <Field label="Titre (français)" value={m.title_fr} onChangeText={(v) => patch({ title_fr: v })} />
          <Field label="Titre (darija)" value={m.title_darija ?? ''} onChangeText={(v) => patch({ title_darija: v })} hint="Laisser vide : le français est affiché dans le parcours darija." />
          <Field label="Résumé (français)" value={m.summary_fr} onChangeText={(v) => patch({ summary_fr: v })} />
          <Field label="Résumé (darija)" value={m.summary_darija ?? ''} onChangeText={(v) => patch({ summary_darija: v })} />
          <Flag label="Publié" value={m.published} onChange={(v) => patch({ published: v })} />
          <Flag label="Gratuit" value={m.is_free} onChange={(v) => patch({ is_free: v })} />
          <Flag label="Nécessite une validation par un expert" value={m.needs_expert_review} onChange={(v) => patch({ needs_expert_review: v })} />
          {m.needs_expert_review && m.published && (
            <ErrorText>Ce module est publié alors qu’il est marqué « validation expert ». Décochez la case une fois le contenu validé.</ErrorText>
          )}
          <Button label={saved ? 'Enregistré' : 'Enregistrer le module'} icon={saved ? 'check' : undefined} loading={busy} onPress={save} />

          <Row style={{ justifyContent: 'space-between', marginTop: 10 }}>
            <Txt variant="h2">Leçons ({lessons.length})</Txt>
            <Button label="Ajouter" kind="ghost" icon="plus" onPress={() => router.push(`/admin/lecon/new?module=${id}`)} />
          </Row>
          {lessons.map((l) => (
            <ItemRow key={l.id} title={`${l.position}. ${l.content_fr?.title ?? l.id}`} tags={[l.published ? 'Publiée' : 'Brouillon', l.content_darija ? 'FR + darija' : 'FR seul']} onPress={() => router.push(`/admin/lecon/${l.id}`)} />
          ))}

          <Row style={{ justifyContent: 'space-between', marginTop: 10 }}>
            <Txt variant="h2">Quiz ({questions.length} questions)</Txt>
            <Button label="Ajouter" kind="ghost" icon="plus" onPress={() => router.push(`/admin/question/new?module=${id}`)} />
          </Row>
          {questions.map((q) => (
            <ItemRow key={q.id} title={`${q.position}. ${q.question_fr}`} tags={[q.question_darija ? 'FR + darija' : 'FR seul']} onPress={() => router.push(`/admin/question/${q.id}`)} />
          ))}
        </>
      )}
    </AdminScreen>
  );

}

function ItemRow({ title, tags, onPress }: { title: string; tags: string[]; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.row, { backgroundColor: c.card, borderColor: c.line }]}>
      <View style={{ flex: 1, gap: 4 }}>
        <Txt numberOfLines={2}>{title}</Txt>
        <Row gap={6}>{tags.map((t) => <Tag key={t} label={t} tone="grey" />)}</Row>
      </View>
      <Icon name="edit" size={18} color={c.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: radius.md, padding: 12 },
});
