// Génère supabase/seed.sql à partir du contenu embarqué (src/data), pour garder une seule source.
// Usage : node --experimental-strip-types scripts/generate-seed.mjs
import { writeFileSync } from 'node:fs';
import { MODULES } from '../src/data/modules.ts';
import { GLOSSARY } from '../src/data/glossary.ts';

const q = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const j = (v) => (v ? `${q(JSON.stringify(v))}::jsonb` : 'null');
const arr = (v) => (v ? `array[${v.map(q).join(', ')}]::text[]` : 'null');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const out = [
  '-- Généré par scripts/generate-seed.mjs : ne pas modifier à la main.',
  '-- Données de démonstration : modules 1 et 2 complets (français + darija), modules 3 à 8 annoncés (leçons à rédiger).',
  'begin;',
  "insert into public.plans (id, label, price_mad, period) values ('premium-mensuel', 'Mensuel', 49, 'mensuel'), ('premium-annuel', 'Annuel', 390, 'annuel') on conflict (id) do update set label = excluded.label, price_mad = excluded.price_mad;",
];

for (const m of MODULES) {
  const published = true; // les modules sans leçon s'affichent « bientôt disponible », comme hors ligne
  out.push(
    `insert into public.modules (id, position, is_free, published, needs_expert_review, title_fr, title_darija, summary_fr, summary_darija) values (${q(m.id)}, ${m.position}, ${m.isFree}, ${published}, ${!!m.needsExpertReview}, ${q(m.title.fr)}, ${q(m.title.darija)}, ${q(m.summary.fr)}, ${q(m.summary.darija)}) on conflict (id) do update set title_fr = excluded.title_fr, title_darija = excluded.title_darija, summary_fr = excluded.summary_fr, summary_darija = excluded.summary_darija, is_free = excluded.is_free, needs_expert_review = excluded.needs_expert_review;`,
  );
  for (const l of m.lessons) {
    out.push(
      `insert into public.lessons (id, module_id, position, duration_min, published, video_fr, video_darija, content_fr, content_darija) values (${q(l.id)}, ${q(m.id)}, ${l.position}, ${l.durationMin}, true, ${q(l.video?.fr)}, ${q(l.video?.darija)}, ${j(l.content.fr)}, ${same(l.content.fr, l.content.darija) ? 'null' : j(l.content.darija)}) on conflict (id) do update set content_fr = excluded.content_fr, content_darija = excluded.content_darija, duration_min = excluded.duration_min;`,
    );
  }
  m.quiz.forEach((x, i) => {
    out.push(
      `insert into public.quiz_questions (id, module_id, position, question_fr, question_darija, options_fr, options_darija, correct_index, explanation_fr, explanation_darija) values (${q(x.id)}, ${q(m.id)}, ${i + 1}, ${q(x.question.fr)}, ${q(x.question.darija)}, ${arr(x.options.fr)}, ${arr(x.options.darija)}, ${x.correctIndex}, ${q(x.explanation.fr)}, ${q(x.explanation.darija)}) on conflict (id) do update set question_fr = excluded.question_fr, question_darija = excluded.question_darija, options_fr = excluded.options_fr, options_darija = excluded.options_darija, correct_index = excluded.correct_index, explanation_fr = excluded.explanation_fr, explanation_darija = excluded.explanation_darija;`,
    );
  });
}
for (const g of GLOSSARY) {
  out.push(
    `insert into public.glossary_terms (id, term, category, definition, module_id) values (${q(g.id)}, ${q(g.term)}, ${q(g.category)}, ${q(g.definition)}, ${q(g.moduleId)}) on conflict (id) do update set term = excluded.term, definition = excluded.definition;`,
  );
}
out.push('commit;', '');
writeFileSync(new URL('../supabase/seed.sql', import.meta.url), out.join('\n'));
console.log(`seed.sql : ${MODULES.length} modules, ${MODULES.reduce((s, m) => s + m.lessons.length, 0)} leçons, ${MODULES.reduce((s, m) => s + m.quiz.length, 0)} questions, ${GLOSSARY.length} termes`);
