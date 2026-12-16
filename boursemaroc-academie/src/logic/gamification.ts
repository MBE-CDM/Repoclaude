export const XP = { lesson: 10, quizCorrect: 20, quizPassed: 50, firstOrder: 30 } as const;
export const QUIZ_PASS_RATIO = 0.8;

export const LEVELS = [
  { min: 0, name: 'Débutant' },
  { min: 200, name: 'Apprenti' },
  { min: 500, name: 'Investisseur curieux' },
  { min: 1000, name: 'Investisseur averti' },
  { min: 2000, name: 'Investisseur confirmé' },
  { min: 3500, name: 'Diplômé de l’Académie' },
] as const;

export function levelFor(xp: number) {
  let idx = 0;
  LEVELS.forEach((l, i) => {
    if (xp >= l.min) idx = i;
  });
  const next = LEVELS[idx + 1];
  const cur = LEVELS[idx];
  return {
    level: idx + 1,
    name: cur.name,
    progress: next ? (xp - cur.min) / (next.min - cur.min) : 1,
    toNext: next ? next.min - xp : 0,
  };
}

/** Date locale au format AAAA-MM-JJ. */
export function localDay(d: Date = new Date()): string {
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function daysBetween(a: string, b: string): number {
  const [ya, ma, da] = a.split('-').map(Number);
  const [yb, mb, db] = b.split('-').map(Number);
  return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86_400_000);
}

/** Met à jour la série de jours consécutifs après une activité ce jour-là. */
export function nextStreak(streak: number, lastActive: string | null, today: string): number {
  if (!lastActive) return 1;
  const gap = daysBetween(lastActive, today);
  if (gap <= 0) return Math.max(streak, 1);
  if (gap === 1) return streak + 1;
  return 1;
}

/** Série affichée : elle tombe à 0 si plus d'un jour sans activité. */
export function displayedStreak(streak: number, lastActive: string | null, today: string): number {
  if (!lastActive) return 0;
  return daysBetween(lastActive, today) > 1 ? 0 : streak;
}

export interface BadgeContext {
  completedLessons: number;
  perfectQuizzes: number;
  passedModules: string[];
  bestStreak: number;
  filledOrders: number;
  sectorsHeld: number;
  totalModules: number;
}

export const BADGES: { id: string; label: string; description: string; earned: (c: BadgeContext) => boolean }[] = [
  { id: 'first-steps', label: 'Premiers pas', description: 'Terminer une première leçon', earned: (c) => c.completedLessons >= 1 },
  { id: 'perfect-quiz', label: 'Quiz parfait', description: 'Obtenir 100 % à un quiz', earned: (c) => c.perfectQuizzes >= 1 },
  { id: 'streak-7', label: 'Série de 7 jours', description: 'Apprendre 7 jours de suite', earned: (c) => c.bestStreak >= 7 },
  { id: 'first-order', label: 'Premier ordre', description: 'Passer un premier ordre fictif', earned: (c) => c.filledOrders >= 1 },
  { id: 'indices', label: 'Expert indices', description: 'Réussir le module 3', earned: (c) => c.passedModules.includes('m3') },
  { id: 'diversified', label: 'Diversifié', description: 'Détenir des titres de 4 secteurs', earned: (c) => c.sectorsHeld >= 4 },
  { id: 'anti-scam', label: 'Anti-arnaque', description: 'Réussir le module 7', earned: (c) => c.passedModules.includes('m7') },
  { id: 'graduate', label: 'Diplômé', description: 'Réussir les 8 modules', earned: (c) => c.passedModules.length >= c.totalModules },
];

export function quizPassed(correct: number, total: number): boolean {
  return total > 0 && correct / total >= QUIZ_PASS_RATIO;
}
