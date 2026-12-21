import { useId, useState, type FormEvent } from 'react';
import type { Question } from '../content';
import { InlineMarkdown } from '../lib/markdown';
import { describeCorrect, isCorrect, type Answer } from '../lib/questions';

interface Props {
  question: Question;
  /** The locked answer, if already answered. */
  locked?: unknown;
  onAnswer: (answer: Answer, correct: boolean) => void;
  /** Show right/wrong and the explanation once answered (concept questions do; predict steps wait for compare). */
  reveal: boolean;
  submitLabel?: string;
}

export function QuestionView({ question: q, locked, onAnswer, reveal, submitLabel = 'Lock in answer' }: Props) {
  const id = useId();
  const isLocked = locked !== undefined;
  const [single, setSingle] = useState<number | null>(null);
  const [multi, setMulti] = useState<number[]>([]);
  const [tf, setTf] = useState<boolean | null>(null);
  const [counts, setCounts] = useState({ add: '', change: '', destroy: '', import: '' });
  const [error, setError] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    let answer: Answer;
    if (q.kind === 'single') {
      if (single === null) return setError('Choose an option first.');
      answer = single;
    } else if (q.kind === 'multi') {
      if (!multi.length) return setError('Choose at least one option.');
      answer = multi;
    } else if (q.kind === 'truefalse') {
      if (tf === null) return setError('Choose true or false.');
      answer = tf;
    } else {
      const n = (s: string) => (s.trim() === '' ? NaN : Number(s));
      const wantImport = q.expected.import !== undefined;
      const a = { add: n(counts.add), change: n(counts.change), destroy: n(counts.destroy), ...(wantImport ? { import: n(counts.import) } : {}) };
      if (Object.values(a).some((v) => !Number.isInteger(v) || v < 0)) return setError('Enter a whole number in every box.');
      answer = a;
    }
    setError('');
    onAnswer(answer, isCorrect(q, answer));
  };

  const correct = isLocked && isCorrect(q, locked);
  const lockedNum = typeof locked === 'number' ? locked : null;
  const lockedArr = Array.isArray(locked) ? (locked as number[]) : [];
  const optionClass = (i: number, chosen: boolean) => {
    if (!isLocked || !reveal) return 'option';
    const isAnswer = q.kind === 'single' ? q.answer === i : q.kind === 'multi' ? q.answers.includes(i) : false;
    return `option${isAnswer ? ' is-answer' : chosen ? ' is-wrong' : ''}`;
  };

  return (
    <form className="question" onSubmit={submit} noValidate>
      <fieldset disabled={isLocked} aria-describedby={error ? `${id}-err` : undefined}>
        <legend>
          <InlineMarkdown text={q.prompt} />
        </legend>
        {q.kind === 'single' && (
          <div className="options">
            {q.options.map((opt, i) => {
              const chosen = isLocked ? lockedNum === i : single === i;
              return (
                <label key={i} className={optionClass(i, chosen)}>
                  <input type="radio" name={`${id}-q`} checked={chosen} onChange={() => setSingle(i)} />
                  <span>
                    <InlineMarkdown text={opt} />
                  </span>
                </label>
              );
            })}
          </div>
        )}
        {q.kind === 'multi' && (
          <div className="options">
            {q.options.map((opt, i) => {
              const chosen = isLocked ? lockedArr.includes(i) : multi.includes(i);
              return (
                <label key={i} className={optionClass(i, chosen)}>
                  <input type="checkbox" checked={chosen} onChange={(e) => setMulti((m) => (e.target.checked ? [...m, i] : m.filter((x) => x !== i)))} />
                  <span>
                    <InlineMarkdown text={opt} />
                  </span>
                </label>
              );
            })}
          </div>
        )}
        {q.kind === 'truefalse' && (
          <div className="options">
            {[true, false].map((v) => {
              const chosen = isLocked ? locked === v : tf === v;
              const cls = !isLocked || !reveal ? 'option' : `option${q.answer === v ? ' is-answer' : chosen ? ' is-wrong' : ''}`;
              return (
                <label key={String(v)} className={cls}>
                  <input type="radio" name={`${id}-q`} checked={chosen} onChange={() => setTf(v)} />
                  <span>{v ? 'True' : 'False'}</span>
                </label>
              );
            })}
          </div>
        )}
        {q.kind === 'planCounts' && (
          <div className="counts">
            {(q.expected.import !== undefined ? (['import', 'add', 'change', 'destroy'] as const) : (['add', 'change', 'destroy'] as const)).map((k) => {
              const lockedVal = isLocked && locked && typeof locked === 'object' ? (locked as Record<string, number>)[k] : undefined;
              return (
                <label key={k}>
                  to {k}
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    name={k}
                    autoComplete="off"
                    value={lockedVal !== undefined ? String(lockedVal) : counts[k]}
                    onChange={(e) => setCounts((c) => ({ ...c, [k]: e.target.value }))}
                  />
                </label>
              );
            })}
          </div>
        )}
        {!isLocked && (
          <div className="row">
            <button type="submit" className="primary">
              {submitLabel}
            </button>
            {error && (
              <span id={`${id}-err`} role="alert" className="status-text destroy">
                {error}
              </span>
            )}
          </div>
        )}
      </fieldset>
      {isLocked && !reveal && <p className="hint">Answer locked. You’ll see how it compares after you run the command.</p>}
      {isLocked && reveal && (
        <div className={`feedback ${correct ? 'add' : 'destroy'}`} aria-live="polite">
          <p>
            <span className={`sigil ${correct ? 'add' : 'destroy'}`} aria-hidden="true">
              {correct ? '+' : '-'}
            </span>{' '}
            <strong className={`status-text ${correct ? 'add' : 'destroy'}`}>{correct ? 'Correct.' : 'Not quite.'}</strong>
            {!correct && (
              <>
                {' '}
                The answer: <InlineMarkdown text={describeCorrect(q)} />.
              </>
            )}
          </p>
          <p>
            <InlineMarkdown text={q.explain} />
          </p>
        </div>
      )}
    </form>
  );
}
