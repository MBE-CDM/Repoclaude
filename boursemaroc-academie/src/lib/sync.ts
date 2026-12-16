import { useProgress } from '@/store/progress';
import { useSettings } from '@/store/settings';
import { supabase } from './supabase';

/**
 * Envoie la progression locale au serveur (profil, leçons terminées, résultats de quiz).
 * L'application reste utilisable hors ligne : la synchronisation est relancée au retour du réseau.
 */
export async function syncProgress() {
  if (!supabase) return;
  const { data: u } = await supabase.auth.getUser();
  const user = u.user;
  if (!user) return;
  const p = useProgress.getState();
  const s = useSettings.getState();
  await supabase.from('profiles').upsert({
    id: user.id,
    display_name: s.displayName || null,
    track: s.track,
    xp: p.xp,
    streak: p.streak,
    best_streak: p.bestStreak,
    last_active: p.lastActive,
    marketing_consent: s.marketingConsent,
  });
  const lessons = Object.entries(p.completedLessons).map(([lesson_id, at]) => ({ user_id: user.id, lesson_id, completed_at: new Date(at).toISOString() }));
  if (lessons.length) await supabase.from('lesson_progress').upsert(lessons, { onConflict: 'user_id,lesson_id', ignoreDuplicates: true });
  const quizzes = Object.entries(p.quizResults).map(([module_id, r]) => ({
    user_id: user.id,
    module_id,
    correct: r.correct,
    total: r.total,
    passed: r.passed,
    updated_at: new Date(r.at).toISOString(),
  }));
  if (quizzes.length) await supabase.from('quiz_best').upsert(quizzes, { onConflict: 'user_id,module_id' });
}
