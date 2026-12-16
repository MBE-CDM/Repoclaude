import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, View } from 'react-native';
import { AdminScreen, ErrorText, Field, Loading } from '@/components/AdminKit';
import { Button, Row, Txt } from '@/components/ui';
import { admin, nextId, type AdminQuestion } from '@/lib/admin';
import { useTheme } from '@/theme';
import { goBack } from '@/lib/nav';

const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

export default function AdminQuestionScreen() {
  const { id, module } = useLocalSearchParams<{ id: string; module?: string }>();
  const { c } = useTheme();
  const isNew = id === 'new';
  const [q, setQ] = useState<AdminQuestion | null>(null);
  const [optFr, setOptFr] = useState('');
  const [optDa, setOptDa] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isNew) {
      if (!module) return setError('Module manquant.');
      admin
        .questions(module)
        .then((qs) =>
          setQ({
            id: nextId(module, 'q', qs),
            module_id: module,
            position: qs.length + 1,
            question_fr: '',
            question_darija: null,
            options_fr: [],
            options_darija: null,
            correct_index: 0,
            explanation_fr: '',
            explanation_darija: null,
          }),
        )
        .catch((e: Error) => setError(e.message));
    } else {
      admin
        .question(id)
        .then((x) => {
          setQ(x);
          setOptFr(x.options_fr.join('\n'));
          setOptDa((x.options_darija ?? []).join('\n'));
        })
        .catch((e: Error) => setError(e.message));
    }
  }, [id, isNew, module]);

  const patch = (p: Partial<AdminQuestion>) => setQ((x) => (x ? { ...x, ...p } : x));
  const fr = lines(optFr);
  const da = lines(optDa);

  const save = async () => {
    if (!q) return;
    if (!q.question_fr.trim() || !q.explanation_fr.trim()) return setError('La question et l’explication en français sont obligatoires.');
    if (fr.length < 2 || fr.length > 5) return setError('Indiquez entre 2 et 5 réponses (une par ligne).');
    if (da.length && da.length !== fr.length) return setError('Le darija doit avoir le même nombre de réponses que le français.');
    if (q.correct_index >= fr.length) return setError('Choisissez la bonne réponse.');
    setBusy(true);
    setError('');
    try {
      await admin.saveQuestion({
        ...q,
        options_fr: fr,
        options_darija: da.length ? da : null,
        question_darija: q.question_darija || null,
        explanation_darija: q.explanation_darija || null,
      });
      goBack('/admin');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    const go = () => admin.deleteQuestion(q!.id).then(() => goBack('/admin')).catch((e: Error) => setError(e.message));
    if (Platform.OS === 'web') {
      if (window.confirm('Supprimer cette question ?')) go();
    } else {
      Alert.alert('Supprimer la question ?', '', [{ text: 'Annuler', style: 'cancel' }, { text: 'Supprimer', style: 'destructive', onPress: go }]);
    }
  };

  return (
    <AdminScreen title={isNew ? 'Nouvelle question' : `Question ${q?.id ?? ''}`}>
      <ErrorText>{error}</ErrorText>
      {!q ? (
        !error && <Loading />
      ) : (
        <>
          <Field label="Position" keyboardType="number-pad" value={String(q.position)} onChangeText={(v) => patch({ position: Number(v) || 1 })} />
          <Field label="Question (français)" value={q.question_fr} onChangeText={(v) => patch({ question_fr: v })} />
          <Field label="Réponses (français), une par ligne" multiline value={optFr} onChangeText={setOptFr} style={{ minHeight: 120 }} />
          <View style={{ gap: 6 }}>
            <Txt variant="label">Bonne réponse</Txt>
            <Row gap={6} style={{ flexWrap: 'wrap' }}>
              {fr.map((o, i) => {
                const on = i === q.correct_index;
                return (
                  <Pressable
                    key={i}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    onPress={() => patch({ correct_index: i })}
                    style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: on ? c.up : c.soft }}
                  >
                    <Txt variant="label" color={on ? '#FFFFFF' : c.text} numberOfLines={1}>{String.fromCharCode(65 + i)}. {o.slice(0, 30)}</Txt>
                  </Pressable>
                );
              })}
            </Row>
          </View>
          <Field label="Explication (français)" value={q.explanation_fr} onChangeText={(v) => patch({ explanation_fr: v })} />
          <Field label="Question (darija)" value={q.question_darija ?? ''} onChangeText={(v) => patch({ question_darija: v })} />
          <Field label="Réponses (darija), une par ligne, même ordre" multiline value={optDa} onChangeText={setOptDa} style={{ minHeight: 120 }} />
          <Field label="Explication (darija)" value={q.explanation_darija ?? ''} onChangeText={(v) => patch({ explanation_darija: v })} />
          <Button label="Enregistrer" loading={busy} onPress={save} />
          {!isNew && <Button label="Supprimer la question" kind="danger" onPress={remove} />}
        </>
      )}
    </AdminScreen>
  );
}
