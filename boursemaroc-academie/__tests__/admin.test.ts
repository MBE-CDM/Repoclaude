import { lessonToText, nextId, parseLessonText } from '@/lib/admin';
import { MODULES } from '@/data/modules';

jest.mock('@/lib/supabase', () => ({ supabase: null, hasBackend: false }));

describe('éditeur de leçon', () => {
  it('lit le format simple', () => {
    const r = parseLessonText('# Titre\nUn paragraphe.\n! Attention | Texte\n= Étapes | A > B > C\n- un\n- deux\n@ Source : AMMC');
    expect(r.error).toBeUndefined();
    expect(r.content).toEqual({
      title: 'Titre',
      blocks: [
        { type: 'text', text: 'Un paragraphe.' },
        { type: 'callout', title: 'Attention', text: 'Texte' },
        { type: 'diagram', title: 'Étapes', items: ['A', 'B', 'C'] },
        { type: 'keypoints', items: ['un', 'deux'] },
        { type: 'source', text: 'Source : AMMC' },
      ],
    });
  });

  it('signale les erreurs', () => {
    expect(parseLessonText('Pas de titre').error).toMatch(/titre/);
    expect(parseLessonText('# T\n! sans séparateur').error).toMatch(/Ligne 2/);
    expect(parseLessonText('# T').error).toMatch(/paragraphe/);
  });

  it('fait l’aller-retour sur les leçons de démonstration', () => {
    for (const m of MODULES) for (const l of m.lessons) for (const tr of ['fr', 'darija'] as const) {
      expect(parseLessonText(lessonToText(l.content[tr])).content).toEqual(l.content[tr]);
    }
  });

  it('propose un identifiant libre', () => {
    expect(nextId('m4', 'l', [{ id: 'm4l1' }, { id: 'm4l3' }])).toBe('m4l4');
  });
});

describe('contenu de démonstration', () => {
  it('a des identifiants uniques et des quiz valides', () => {
    const ids = MODULES.flatMap((m) => [m.id, ...m.lessons.map((l) => l.id), ...m.quiz.map((q) => q.id)]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const m of MODULES) for (const q of m.quiz) {
      expect(q.correctIndex).toBeLessThan(q.options.fr.length);
      expect(q.options.darija.length).toBe(q.options.fr.length);
    }
  });

  it('propose les modules 1 et 2 en français et en darija', () => {
    for (const id of ['m1', 'm2']) {
      const m = MODULES.find((x) => x.id === id)!;
      expect(m.lessons.length).toBeGreaterThan(0);
      expect(m.quiz.length).toBeGreaterThan(0);
      for (const l of m.lessons) expect(l.content.darija.blocks).not.toEqual(l.content.fr.blocks);
    }
  });
});
