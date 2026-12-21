import type { PlanCountsAnswer, Question } from '../content';

export type Answer = number | number[] | boolean | PlanCountsAnswer;

export function isCorrect(q: Question, answer: unknown): boolean {
  switch (q.kind) {
    case 'single':
      return answer === q.answer;
    case 'truefalse':
      return answer === q.answer;
    case 'multi': {
      if (!Array.isArray(answer)) return false;
      const a = [...answer].sort();
      const b = [...q.answers].sort();
      return a.length === b.length && a.every((v, i) => v === b[i]);
    }
    case 'planCounts': {
      if (!answer || typeof answer !== 'object') return false;
      const a = answer as Partial<PlanCountsAnswer>;
      return a.add === q.expected.add && a.change === q.expected.change && a.destroy === q.expected.destroy && (a.import ?? 0) === (q.expected.import ?? 0);
    }
  }
}

export function formatPlanCounts(c: PlanCountsAnswer): string {
  const parts = [`${c.add} to add`, `${c.change} to change`, `${c.destroy} to destroy`];
  if (c.import) parts.unshift(`${c.import} to import`);
  return parts.join(', ');
}

/** The learner's answer in words. */
export function describeAnswer(q: Question, answer: unknown): string {
  switch (q.kind) {
    case 'single':
      return typeof answer === 'number' ? (q.options[answer] ?? '—') : '—';
    case 'multi':
      return Array.isArray(answer) && answer.length ? answer.map((i: number) => q.options[i]).join('; ') : 'nothing selected';
    case 'truefalse':
      return answer === true ? 'True' : answer === false ? 'False' : '—';
    case 'planCounts':
      return answer && typeof answer === 'object' ? formatPlanCounts(answer as PlanCountsAnswer) : '—';
  }
}

/** The correct answer in words. */
export function describeCorrect(q: Question): string {
  switch (q.kind) {
    case 'single':
      return q.options[q.answer] ?? '';
    case 'multi':
      return q.answers.map((i) => q.options[i]).join('; ');
    case 'truefalse':
      return q.answer ? 'True' : 'False';
    case 'planCounts':
      return formatPlanCounts(q.expected);
  }
}
