import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { localDay, nextStreak, XP } from '@/logic/gamification';
import { persistStorage } from './storage';

export interface QuizResult {
  correct: number;
  total: number;
  passed: boolean;
  at: number;
}

interface ProgressState {
  xp: number;
  streak: number;
  bestStreak: number;
  lastActive: string | null;
  completedLessons: Record<string, number>;
  quizResults: Record<string, QuizResult>;
  downloadedModules: Record<string, number>;
  completeLesson: (lessonId: string) => void;
  recordQuiz: (moduleId: string, r: Omit<QuizResult, 'at'>) => void;
  addXp: (n: number) => void;
  markDownloaded: (moduleId: string) => void;
  reset: () => void;
}

const initial = {
  xp: 0,
  streak: 0,
  bestStreak: 0,
  lastActive: null as string | null,
  completedLessons: {} as Record<string, number>,
  quizResults: {} as Record<string, QuizResult>,
  downloadedModules: {} as Record<string, number>,
};

export const useProgress = create<ProgressState>()(
  persist(
    (set, get) => {
      const touch = () => {
        const today = localDay();
        const { streak, lastActive, bestStreak } = get();
        const s = nextStreak(streak, lastActive, today);
        return { streak: s, bestStreak: Math.max(bestStreak, s), lastActive: today };
      };
      return {
        ...initial,
        completeLesson: (id) => {
          if (get().completedLessons[id]) return set(touch());
          set({ ...touch(), xp: get().xp + XP.lesson, completedLessons: { ...get().completedLessons, [id]: Date.now() } });
        },
        recordQuiz: (moduleId, r) => {
          const prev = get().quizResults[moduleId];
          const firstPass = r.passed && !prev?.passed;
          const best = !prev || r.correct >= prev.correct || r.passed ? { ...r, passed: r.passed || !!prev?.passed, at: Date.now() } : prev;
          set({
            ...touch(),
            xp: get().xp + r.correct * XP.quizCorrect + (firstPass ? XP.quizPassed : 0),
            quizResults: { ...get().quizResults, [moduleId]: best },
          });
        },
        addXp: (n) => set({ xp: get().xp + n }),
        markDownloaded: (moduleId) => set({ downloadedModules: { ...get().downloadedModules, [moduleId]: Date.now() } }),
        reset: () => set(initial),
      };
    },
    { name: 'bma-progress', storage: persistStorage },
  ),
);
