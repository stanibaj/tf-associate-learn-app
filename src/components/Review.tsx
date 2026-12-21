import { useMemo, useState } from 'react';
import { EXERCISES, type Question } from '../content';
import { InlineMarkdown } from '../lib/markdown';
import { describeAnswer, describeCorrect } from '../lib/questions';
import { href } from '../lib/router';
import { providersOf } from '../lib/status';
import { useProgress } from './ProgressContext';
import { QuestionView } from './QuestionView';

interface Item {
  key: string;
  exerciseId: string;
  question: Question;
}

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const r = new Uint32Array(1);
    crypto.getRandomValues(r);
    const j = (r[0] ?? 0) % (i + 1);
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

export function Review() {
  const { progress } = useProgress();
  const [mode, setMode] = useState<'quiz' | 'cards'>('quiz');
  const [round, setRound] = useState(0);

  const passedKey = EXERCISES.filter((e) => progress.exercises[e.id]?.status === 'passed').map((e) => e.id).join(',');
  const items = useMemo(() => {
    const passed = new Set(passedKey.split(','));
    const out: Item[] = [];
    for (const ex of EXERCISES) {
      if (!passed.has(ex.id)) continue;
      ex.conceptQuestions.forEach((q, i) => out.push({ key: `${ex.id}-c${i}`, exerciseId: ex.id, question: q }));
      for (const p of providersOf(ex)) {
        for (const s of ex.variants[p]?.steps ?? []) if (s.kind === 'predict') out.push({ key: `${ex.id}-${p}-${s.id}`, exerciseId: ex.id, question: s.question });
      }
    }
    // round is a dependency on purpose: a new round reshuffles.
    void round;
    return shuffle(out);
  }, [passedKey, round]);

  const wrong = EXERCISES.flatMap((ex) => {
    const rec = progress.exercises[ex.id];
    if (!rec) return [];
    const steps = ex.variants[rec.provider]?.steps ?? [];
    return steps.flatMap((s) => (s.kind === 'predict' && rec.predictions[s.id] && !rec.predictions[s.id]?.correct ? [{ ex, step: s, answer: rec.predictions[s.id]?.answer }] : []));
  });

  return (
    <div className="column">
      <h1>Review</h1>
      <p className="lede">Every concept and prediction question from the exercises you have passed, plus the predictions you got wrong: your weak spots.</p>

      <section aria-labelledby="weak-h">
        <h2 id="weak-h">Predictions you got wrong</h2>
        {wrong.length === 0 ? (
          <p className="empty">No wrong predictions recorded yet.</p>
        ) : (
          <ul className="exercise-rows">
            {wrong.map(({ ex, step, answer }) => (
              <li key={`${ex.id}-${step.id}`}>
                <a href={href.exercise(ex.id, step.id)}>
                  <span className="sigil destroy" aria-hidden="true">
                    -
                  </span>
                  <span className="exercise-id">{ex.id}</span>
                  <span className="exercise-title">
                    <InlineMarkdown text={step.question.prompt} />
                  </span>
                  <span className="exercise-sub">
                    You said: <InlineMarkdown text={describeAnswer(step.question, answer)} />. Terraform: <InlineMarkdown text={describeCorrect(step.question)} />.
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="quiz-h">
        <h2 id="quiz-h">Practice questions</h2>
        {items.length === 0 ? (
          <p className="empty">
            Pass an exercise to add its questions here. <a href={href.exercises}>Go to the exercises</a>.
          </p>
        ) : (
          <>
            <div className="row">
              <fieldset>
                <legend className="visually-hidden">Practice mode</legend>
                <div className="segmented">
                  <label>
                    <input type="radio" name="review-mode" checked={mode === 'quiz'} onChange={() => setMode('quiz')} />
                    Quiz
                  </label>
                  <label>
                    <input type="radio" name="review-mode" checked={mode === 'cards'} onChange={() => setMode('cards')} />
                    Flashcards
                  </label>
                </div>
              </fieldset>
              <button type="button" onClick={() => setRound((r) => r + 1)}>
                Shuffle again
              </button>
            </div>
            <Deck key={`${mode}-${round}`} items={items} mode={mode} />
          </>
        )}
      </section>
    </div>
  );
}

function Deck({ items, mode }: { items: Item[]; mode: 'quiz' | 'cards' }) {
  const [i, setI] = useState(0);
  const [answer, setAnswer] = useState<{ value: unknown; correct: boolean } | null>(null);
  const [shown, setShown] = useState(false);
  const [score, setScore] = useState(0);
  const item = items[i];
  const next = () => {
    setI((x) => x + 1);
    setAnswer(null);
    setShown(false);
  };
  if (!item) {
    return (
      <p className="feedback add" role="status">
        Done. {mode === 'quiz' ? `${score} of ${items.length} correct.` : `You went through ${items.length} cards.`}
      </p>
    );
  }
  return (
    <div className="panel flashcard">
      <p className="hint">
        {i + 1} of {items.length} · from {item.exerciseId}
      </p>
      {mode === 'quiz' ? (
        <QuestionView
          key={item.key}
          question={item.question}
          locked={answer?.value}
          reveal
          submitLabel="Answer"
          onAnswer={(value, correct) => {
            setAnswer({ value, correct });
            if (correct) setScore((s) => s + 1);
          }}
        />
      ) : (
        <>
          <p>
            <strong>
              <InlineMarkdown text={item.question.prompt} />
            </strong>
          </p>
          {item.question.kind !== 'planCounts' && item.question.kind !== 'truefalse' && (
            <ul>
              {item.question.options.map((o) => (
                <li key={o}>
                  <InlineMarkdown text={o} />
                </li>
              ))}
            </ul>
          )}
          {shown ? (
            <div className="feedback add">
              <p>
                <strong>
                  <InlineMarkdown text={describeCorrect(item.question)} />
                </strong>
              </p>
              <p>
                <InlineMarkdown text={item.question.explain} />
              </p>
            </div>
          ) : (
            <button type="button" onClick={() => setShown(true)}>
              Show answer
            </button>
          )}
        </>
      )}
      {(answer || shown) && (
        <div className="actions">
          <button type="button" className="primary" onClick={next}>
            Next question
          </button>
        </div>
      )}
    </div>
  );
}
