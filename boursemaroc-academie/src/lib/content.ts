import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { MODULES } from '@/data/modules';
import type { Lesson, Module, QuizQuestion, Track } from '@/data/types';
import { persistStorage } from '@/store/storage';
import { purchasesAvailable } from './purchases';
import { supabase } from './supabase';

/** Lignes de la base (voir supabase/migrations/0001_init.sql). */
interface ModuleRow {
  id: string;
  position: number;
  is_free: boolean;
  needs_expert_review: boolean;
  title_fr: string;
  title_darija: string | null;
  summary_fr: string;
  summary_darija: string | null;
}
interface LessonRow {
  id: string;
  module_id: string;
  position: number;
  duration_min: number;
  video_fr: string | null;
  video_darija: string | null;
  content_fr: Lesson['content']['fr'];
  content_darija: Lesson['content']['darija'] | null;
}
interface QuestionRow {
  id: string;
  module_id: string;
  position: number;
  question_fr: string;
  question_darija: string | null;
  options_fr: string[];
  options_darija: string[] | null;
  correct_index: number;
  explanation_fr: string;
  explanation_darija: string | null;
}

function toModules(m: ModuleRow[], l: LessonRow[], q: QuestionRow[]): Module[] {
  return m
    .sort((a, b) => a.position - b.position)
    .map((row) => ({
      id: row.id,
      position: row.position,
      isFree: row.is_free,
      needsExpertReview: row.needs_expert_review,
      title: { fr: row.title_fr, darija: row.title_darija ?? row.title_fr },
      summary: { fr: row.summary_fr, darija: row.summary_darija ?? row.summary_fr },
      lessons: l
        .filter((x) => x.module_id === row.id)
        .sort((a, b) => a.position - b.position)
        .map((x) => ({
          id: x.id,
          moduleId: x.module_id,
          position: x.position,
          durationMin: x.duration_min,
          video: { fr: x.video_fr ?? undefined, darija: x.video_darija ?? undefined },
          content: { fr: x.content_fr, darija: x.content_darija ?? x.content_fr },
        })),
      quiz: q
        .filter((x) => x.module_id === row.id)
        .sort((a, b) => a.position - b.position)
        .map<QuizQuestion>((x) => ({
          id: x.id,
          question: { fr: x.question_fr, darija: x.question_darija ?? x.question_fr },
          options: { fr: x.options_fr, darija: x.options_darija ?? x.options_fr },
          correctIndex: x.correct_index,
          explanation: { fr: x.explanation_fr, darija: x.explanation_darija ?? x.explanation_fr },
        })),
    }));
}

interface ContentState {
  modules: Module[];
  updatedAt: number | null;
  status: 'idle' | 'loading' | 'error';
  refresh: () => Promise<void>;
}

/**
 * Catalogue des cours. Il démarre sur le contenu embarqué, puis se met à jour depuis Supabase.
 * Le dernier catalogue reçu est gardé sur l'appareil : les leçons restent lisibles hors ligne.
 * Les leçons premium ne sont renvoyées par la base qu'aux abonnés (règles RLS).
 */
export const useContent = create<ContentState>()(
  persist(
    (set) => ({
      modules: MODULES,
      updatedAt: null,
      status: 'idle',
      refresh: async () => {
        if (!supabase) return;
        set({ status: 'loading' });
        try {
          const [m, l, q] = await Promise.all([
            supabase.from('modules').select('*').eq('published', true),
            supabase.from('lessons').select('*').eq('published', true),
            supabase.from('quiz_questions').select('*'),
          ]);
          if (m.error || l.error || q.error) throw m.error ?? l.error ?? q.error;
          const modules = toModules(m.data as ModuleRow[], l.data as LessonRow[], q.data as QuestionRow[]);
          set({ modules: modules.length ? modules : MODULES, updatedAt: Date.now(), status: 'idle' });
        } catch {
          set({ status: 'error' });
        }
      },
    }),
    {
      name: 'bma-content',
      storage: persistStorage,
      partialize: (s) => ({ modules: s.modules, updatedAt: s.updatedAt }),
    },
  ),
);

export const t = <T,>(v: Record<Track, T>, track: Track): T => v[track] ?? v.fr;

export function findLesson(modules: Module[], lessonId: string) {
  for (const m of modules) {
    const i = m.lessons.findIndex((l) => l.id === lessonId);
    if (i >= 0) return { module: m, lesson: m.lessons[i], next: m.lessons[i + 1] ?? null, index: i };
  }
  return null;
}

/**
 * Un module payant n'est verrouillé que si l'abonnement peut réellement être acheté.
 * Sans achats configurés (RevenueCat sur mobile, CMI sur le web), aucune offre n'est affichée :
 * les stores refusent une offre inutilisable.
 */
export function isLocked(m: Module, isPremium: boolean) {
  return !m.isFree && !isPremium && purchasesAvailable();
}
