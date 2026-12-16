import type { Block, LessonContent } from '@/data/types';
import { supabase } from './supabase';

/**
 * Outils du tableau de bord administrateur. Les écritures sont autorisées par les règles RLS
 * uniquement si profiles.role = 'admin' : la clé publique de l'application ne suffit pas.
 */

export interface AdminModule {
  id: string;
  position: number;
  is_free: boolean;
  published: boolean;
  needs_expert_review: boolean;
  title_fr: string;
  title_darija: string | null;
  summary_fr: string;
  summary_darija: string | null;
}
export interface AdminLesson {
  id: string;
  module_id: string;
  position: number;
  duration_min: number;
  published: boolean;
  video_fr: string | null;
  video_darija: string | null;
  content_fr: LessonContent;
  content_darija: LessonContent | null;
}
export interface AdminQuestion {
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

function db() {
  if (!supabase) throw new Error('Backend non configuré : renseignez EXPO_PUBLIC_SUPABASE_URL et EXPO_PUBLIC_SUPABASE_ANON_KEY.');
  return supabase;
}

async function run<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data as T;
}

export const admin = {
  modules: async () => run<AdminModule[]>(db().from('modules').select('*').order('position')),
  module: async (id: string) => run<AdminModule>(db().from('modules').select('*').eq('id', id).single()),
  saveModule: async (m: Partial<AdminModule> & { id: string }) => run(db().from('modules').upsert(m).select().single()),
  lessons: async (moduleId: string) => run<AdminLesson[]>(db().from('lessons').select('*').eq('module_id', moduleId).order('position')),
  lesson: async (id: string) => run<AdminLesson>(db().from('lessons').select('*').eq('id', id).single()),
  saveLesson: async (l: Partial<AdminLesson> & { id: string }) => run(db().from('lessons').upsert(l).select().single()),
  deleteLesson: async (id: string) => run(db().from('lessons').delete().eq('id', id)),
  questions: async (moduleId: string) => run<AdminQuestion[]>(db().from('quiz_questions').select('*').eq('module_id', moduleId).order('position')),
  question: async (id: string) => run<AdminQuestion>(db().from('quiz_questions').select('*').eq('id', id).single()),
  saveQuestion: async (q: Partial<AdminQuestion> & { id: string }) => run(db().from('quiz_questions').upsert(q).select().single()),
  deleteQuestion: async (id: string) => run(db().from('quiz_questions').delete().eq('id', id)),
};

const BLOCK_TYPES = ['text', 'callout', 'diagram', 'keypoints', 'source'] as const;

/**
 * Format d'édition simple, sans JSON :
 *   # Titre de la leçon
 *   Paragraphe libre (une ligne = un paragraphe)
 *   ! Titre de l'encadré | Texte de l'encadré
 *   = Titre du schéma | étape 1 > étape 2 > étape 3
 *   - point clé (lignes consécutives regroupées)
 *   @ Source : AMMC, 2026
 */
export function parseLessonText(src: string): { content?: LessonContent; error?: string } {
  const lines = src.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines[0]?.startsWith('# ')) return { error: 'La première ligne doit être le titre, précédé de « # ».' };
  const title = lines[0].slice(2).trim();
  const blocks: Block[] = [];
  for (const [i, line] of lines.slice(1).entries()) {
    const n = i + 2;
    const rest = line.slice(1).trim();
    if (line.startsWith('- ')) {
      const last = blocks[blocks.length - 1];
      if (last?.type === 'keypoints') last.items.push(rest);
      else blocks.push({ type: 'keypoints', items: [rest] });
    } else if (line.startsWith('!') || line.startsWith('=')) {
      const [t, body] = rest.split('|').map((s) => s?.trim());
      if (!t || !body) return { error: `Ligne ${n} : utilisez « Titre | texte ».` };
      blocks.push(line.startsWith('!') ? { type: 'callout', title: t, text: body } : { type: 'diagram', title: t, items: body.split('>').map((s) => s.trim()).filter(Boolean) });
    } else if (line.startsWith('@')) {
      blocks.push({ type: 'source', text: rest });
    } else if (line.startsWith('#')) {
      return { error: `Ligne ${n} : un seul titre « # » par leçon.` };
    } else {
      blocks.push({ type: 'text', text: line });
    }
  }
  if (!title) return { error: 'Le titre est vide.' };
  if (!blocks.length) return { error: 'Ajoutez au moins un paragraphe.' };
  return { content: { title, blocks } };
}

/** Conversion inverse, pour éditer une leçon existante. */
export function lessonToText(c: LessonContent | null | undefined): string {
  if (!c) return '';
  const out = [`# ${c.title}`];
  for (const b of c.blocks) {
    if (!BLOCK_TYPES.includes(b.type)) continue;
    if (b.type === 'text') out.push(b.text);
    if (b.type === 'callout') out.push(`! ${b.title} | ${b.text}`);
    if (b.type === 'diagram') out.push(`= ${b.title} | ${b.items.join(' > ')}`);
    if (b.type === 'keypoints') b.items.forEach((x) => out.push(`- ${x}`));
    if (b.type === 'source') out.push(`@ ${b.text}`);
  }
  return out.join('\n');
}

/** Identifiant lisible : « m4l2 », « m4q3 ». */
export const nextId = (moduleId: string, kind: 'l' | 'q', existing: { id: string }[]) => {
  let i = existing.length + 1;
  while (existing.some((e) => e.id === `${moduleId}${kind}${i}`)) i++;
  return `${moduleId}${kind}${i}`;
};
