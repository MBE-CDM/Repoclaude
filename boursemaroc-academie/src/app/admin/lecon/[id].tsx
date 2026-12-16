import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Platform } from 'react-native';
import { AdminScreen, ErrorText, Field, Flag, Loading } from '@/components/AdminKit';
import { Button, Card, Row, Txt } from '@/components/ui';
import { admin, lessonToText, nextId, parseLessonText, type AdminLesson } from '@/lib/admin';
import { useTheme } from '@/theme';
import { goBack } from '@/lib/nav';

const HELP = `Format :
# Titre de la leçon
Un paragraphe par ligne.
! Titre d'un encadré | Texte de l'encadré
= Titre d'un schéma | Étape 1 > Étape 2 > Étape 3
- Point clé (les lignes « - » se suivent)
@ Source : AMMC, 2026`;

export default function AdminLessonScreen() {
  const { id, module } = useLocalSearchParams<{ id: string; module?: string }>();
  const { c } = useTheme();
  const isNew = id === 'new';
  const [lesson, setLesson] = useState<AdminLesson | null>(null);
  const [fr, setFr] = useState('');
  const [darija, setDarija] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isNew) {
      if (!module) return setError('Module manquant.');
      admin
        .lessons(module)
        .then((ls) =>
          setLesson({
            id: nextId(module, 'l', ls),
            module_id: module,
            position: ls.length + 1,
            duration_min: 5,
            published: false,
            video_fr: null,
            video_darija: null,
            content_fr: { title: '', blocks: [] },
            content_darija: null,
          }),
        )
        .catch((e: Error) => setError(e.message));
    } else {
      admin
        .lesson(id)
        .then((l) => {
          setLesson(l);
          setFr(lessonToText(l.content_fr));
          setDarija(lessonToText(l.content_darija));
        })
        .catch((e: Error) => setError(e.message));
    }
  }, [id, isNew, module]);

  const patch = (p: Partial<AdminLesson>) => setLesson((x) => (x ? { ...x, ...p } : x));
  const pfr = parseLessonText(fr);
  const pda = darija.trim() ? parseLessonText(darija) : null;

  const save = async () => {
    if (!lesson) return;
    if (pfr.error) return setError(`Français : ${pfr.error}`);
    if (pda?.error) return setError(`Darija : ${pda.error}`);
    setBusy(true);
    setError('');
    try {
      await admin.saveLesson({ ...lesson, content_fr: pfr.content!, content_darija: pda?.content ?? null, video_fr: lesson.video_fr || null, video_darija: lesson.video_darija || null });
      goBack('/admin');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    const go = () => admin.deleteLesson(lesson!.id).then(() => goBack('/admin')).catch((e: Error) => setError(e.message));
    if (Platform.OS === 'web') {
      if (window.confirm('Supprimer définitivement cette leçon ?')) go();
    } else {
      Alert.alert('Supprimer la leçon ?', 'Cette action est définitive.', [{ text: 'Annuler', style: 'cancel' }, { text: 'Supprimer', style: 'destructive', onPress: go }]);
    }
  };

  return (
    <AdminScreen title={isNew ? 'Nouvelle leçon' : `Leçon ${lesson?.id ?? ''}`}>
      <ErrorText>{error}</ErrorText>
      {!lesson ? (
        !error && <Loading />
      ) : (
        <>
          <Row gap={12}>
            <Field label="Position" keyboardType="number-pad" value={String(lesson.position)} onChangeText={(v) => patch({ position: Number(v) || 1 })} />
            <Field label="Durée (min)" keyboardType="number-pad" value={String(lesson.duration_min)} onChangeText={(v) => patch({ duration_min: Number(v) || 1 })} />
          </Row>
          <Field label="Vidéo (français) – URL MP4 ou HLS" autoCapitalize="none" value={lesson.video_fr ?? ''} onChangeText={(v) => patch({ video_fr: v })} />
          <Field label="Vidéo (darija) – URL MP4 ou HLS" autoCapitalize="none" value={lesson.video_darija ?? ''} onChangeText={(v) => patch({ video_darija: v })} />
          <Flag label="Publiée" value={lesson.published} onChange={(v) => patch({ published: v })} />
          <Card>
            <Txt variant="caption" color={c.muted}>{HELP}</Txt>
          </Card>
          <Field label="Contenu (français)" multiline mono value={fr} onChangeText={setFr} hint={pfr.error ? `À corriger : ${pfr.error}` : `${pfr.content!.blocks.length} blocs`} />
          <Field
            label="Contenu (darija, alphabet latin)"
            multiline
            mono
            value={darija}
            onChangeText={setDarija}
            hint={!pda ? 'Facultatif. À faire relire par un locuteur natif.' : pda.error ? `À corriger : ${pda.error}` : `${pda.content!.blocks.length} blocs`}
          />
          <Button label="Enregistrer" loading={busy} onPress={save} />
          {!isNew && <Button label="Supprimer la leçon" kind="danger" onPress={remove} />}
        </>
      )}
    </AdminScreen>
  );
}
