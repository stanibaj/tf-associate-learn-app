import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { OBJECTIVES, type Exercise, type Provider, type Question, type Step, type Variant } from '../content';
import { allChecksPass, applyToken, newToken, parsePlanSummary, runChecks, type CheckResult } from '../engine';
import { downloadBlob, zipFiles } from '../lib/download';
import { exerciseComplete, visibleStepCount } from '../lib/flow';
import { InlineMarkdown, LocalLinks, Markdown } from '../lib/markdown';
import { previewTarget } from '../lib/preview';
import { describeAnswer, describeCorrect, formatPlanCounts, type Answer } from '../lib/questions';
import { href } from '../lib/router';
import { PROVIDER_LABEL, SIGIL, exerciseStatus, providersOf } from '../lib/status';
import { vmEnabled } from '../lib/vmFlag';
import type { ExerciseProgress, SavedProgress } from '../storage/progress';
import { addOldAttempt } from '../storage/vmCleanup';
import { getPracticeVm } from '../vm';
import { BrowserVm, RunChoice, VmNote, useRunIn, useTerminalSession } from './BrowserVm';
import { CodeBlock } from './CodeBlock';
import { CopyButton } from './CopyButton';
import { DocLinks } from './DocLinks';
import { DockerHelp } from './DockerHelp';
import { FolderSetup } from './FolderSetup';
import { PasteStep } from './PasteStep';
import { Preview, type PreviewTarget } from './Preview';
import { useProgress } from './ProgressContext';
import { ProgressPanel, StepNav, type StepNavItem } from './ProgressPanel';
import { courseOutline } from '../lib/outline';
import { QuestionView } from './QuestionView';
import { terminalBusy } from './terminal/busy';
import { VmCleanUp } from './VmCleanUp';

/** The Docker help applies only to variants that actually use Docker (E8.1's runs remotely). */
function needsDocker(provider: Provider, variant: Variant): boolean {
  return provider === 'docker' && variant.prerequisites.some((p) => /docker/i.test(p));
}

function freshAttempt(provider: Provider): ExerciseProgress {
  return { provider, token: newToken(), status: 'in-progress', stepsPassed: [], predictions: {}, conceptCorrect: 0 };
}

function pickProvider(ex: Exercise, progress: SavedProgress): Provider {
  const rec = progress.exercises[ex.id];
  if (rec && ex.variants[rec.provider]) return rec.provider;
  if (ex.variants[progress.defaultProvider]) return progress.defaultProvider;
  return providersOf(ex)[0] ?? 'docker';
}

export function ExercisePage({ exercise: ex, focusStep }: { exercise: Exercise; focusStep?: string }) {
  const { progress, update } = useProgress();
  const record = progress.exercises[ex.id];
  const provider = pickProvider(ex, progress);
  const variant = ex.variants[provider];
  const offered = providersOf(ex);
  const conceptOnly = offered.length === 0;

  const setRecord = (fn: (r: ExerciseProgress) => ExerciseProgress) =>
    update((p) => {
      const current = p.exercises[ex.id] ?? freshAttempt(pickProvider(ex, p));
      return { ...p, exercises: { ...p.exercises, [ex.id]: fn(current) } };
    });

  const start = () => setRecord((r) => r);

  /** A new attempt was refused because a command was running. */
  const [busy, setBusy] = useState(false);
  /** Whether the page shows the VM in place of the learner's machine: not so where the VM can't run. */
  const inBrowser = useRef(false);
  const onInBrowser = useCallback((value: boolean) => void (inBrowser.current = value), []);
  const newAttempt = (nextProvider: Provider = provider) => {
    const inVm = inBrowser.current;
    const refused = inVm && getPracticeVm().getState().phase === 'ready' && terminalBusy();
    setBusy(refused);
    if (refused) return;
    const hasWork = record && (record.stepsPassed.length > 0 || Object.keys(record.predictions).length > 0 || record.status === 'passed');
    const first = inVm
      ? 'The folder in the browser VM is moved to ~/tf-practice/.previous, not deleted. You are asked before any container or network is removed.'
      : 'Destroy the resources from this attempt first.';
    if (hasWork && !window.confirm(`Start a new attempt? Your answers for this exercise are cleared and you get a new token. ${first}`)) return;
    // Asked about once the VM runs (VmCleanUp).
    if (inVm && record) addOldAttempt({ exerciseId: ex.id, token: record.token });
    update((p) => ({ ...p, exercises: { ...p.exercises, [ex.id]: freshAttempt(nextProvider) } }));
  };

  const status = exerciseStatus(progress, ex.id);
  const s = SIGIL[status];
  // The attempt renders its step list into the side panel.
  const [navSlot, setNavSlot] = useState<HTMLElement | null>(null);
  const slotRef = useCallback((el: HTMLElement | null) => setNavSlot(el), []);
  // And its terminal beside or below the instructions.
  const [dockSlot, setDockSlot] = useState<HTMLElement | null>(null);

  return (
    <div className="ex-layout">
    <ProgressPanel currentId={ex.id} slotRef={slotRef} />
    <article className="column">
      <header className="ex-header">
        <p className="ex-objective">
          <a href={href.exercises}>Exercises</a> / Objective {ex.objective}: {OBJECTIVES[ex.objective]}
        </p>
        <h1>
          <span translate="no">{ex.id}</span> {ex.title}
        </h1>
        <p className="lede">{ex.summary}</p>
        <p className="row">
          <span className={`sigil ${s.tone}`} aria-hidden="true">
            {s.sigil}
          </span>
          <span className={`status-text ${s.tone}`}>{s.label}</span>
          <span className="hint">· about {ex.minutes} min</span>
        </p>
        <ul className="tags" aria-label="Concepts covered">
          {ex.concepts.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        {!conceptOnly && record && (
          <div className="ex-controls">
            {offered.length > 0 && (
              <fieldset>
                <legend>Provider</legend>
                <div className="segmented">
                  {(['docker', 'gcp'] as const).map((p) => (
                    <label key={p}>
                      <input
                        type="radio"
                        name={`provider-${ex.id}`}
                        value={p}
                        checked={provider === p}
                        disabled={!ex.variants[p]}
                        onChange={() => newAttempt(p)}
                      />
                      {PROVIDER_LABEL[p]}
                      {!ex.variants[p] && <span className="visually-hidden"> (not available for this exercise)</span>}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <div className="token-box">
              <span id={`token-label-${ex.id}`}>Your token for this attempt</span>
              <span className="row">
                <code className="token-value" aria-labelledby={`token-label-${ex.id}`} translate="no">
                  {record.token}
                </code>
                <CopyButton text={record.token} label="Copy token" />
                <button type="button" className="small" onClick={() => newAttempt()}>
                  New attempt
                </button>
              </span>
            </div>
          </div>
        )}
        {busy && (
          <p className="feedback change" role="alert">
            A command is still running in the terminal. Stop it (Ctrl+C) or let it finish, then start the new attempt.
          </p>
        )}
      </header>
      {vmEnabled && <VmCleanUp key={ex.id} exerciseId={ex.id} variant={variant} token={record?.token} />}

      {!record ? (
        <section aria-labelledby="start-h">
          <h2 id="start-h">Before you start</h2>
          {variant && <Prerequisites variant={variant} />}
          {vmEnabled && variant?.vm && (
            <p className="hint">These are for your own machine. “Run in browser”, a choice under Set up on a computer with a recent browser, needs none of them.</p>
          )}
          {variant && needsDocker(provider, variant) && <DockerHelp />}
          {conceptOnly ? (
            <p>This exercise has questions only: nothing to install or run.</p>
          ) : (
            <p>Starting gives you a token, a short random name for this attempt, that goes into resource names so the checks can tell your output belongs to it.</p>
          )}
          <button type="button" className="primary" onClick={start}>
            Start exercise
          </button>
        </section>
      ) : (
        <Attempt key={`${record.provider}-${record.token}`} exercise={ex} provider={provider} variant={variant} record={record} setRecord={setRecord} focusStep={focusStep} navSlot={navSlot} dockSlot={dockSlot} onInBrowser={onInBrowser} />
      )}
    </article>
    {vmEnabled && <div className="ex-dock-slot" ref={setDockSlot} />}
    </div>
  );
}

function Prerequisites({ variant }: { variant: Variant }) {
  return (
    <>
      <h3>Prerequisites</h3>
      <ul>
        {variant.prerequisites.map((p) => (
          <li key={p}>
            <InlineMarkdown text={p} />
          </li>
        ))}
      </ul>
    </>
  );
}

interface AttemptProps {
  exercise: Exercise;
  provider: Provider;
  variant: Variant | undefined;
  record: ExerciseProgress;
  setRecord: (fn: (r: ExerciseProgress) => ExerciseProgress) => void;
  focusStep: string | undefined;
  navSlot: HTMLElement | null;
  dockSlot: HTMLElement | null;
  onInBrowser: (inBrowser: boolean) => void;
}

/** One attempt. Keyed by provider and token, so its in-memory pastes reset with a new attempt and vanish when the page is left. */
function Attempt({ exercise: ex, provider, variant, record, setRecord, focusStep, navSlot, dockSlot, onInBrowser }: AttemptProps) {
  const token = record.token;
  const steps: Step[] = variant?.steps ?? [];
  // Pasted output: memory only, never persisted.
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [results, setResults] = useState<Record<string, CheckResult[]>>({});
  const [concept, setConcept] = useState<Record<number, { answer: Answer; correct: boolean }>>({});

  const flow = { predicted: Object.keys(record.predictions), passed: record.stepsPassed };
  const visible = visibleStepCount(steps, flow);
  // Steps visible when the page opened don't animate; newly unlocked ones do.
  const [initialVisible] = useState(visible);
  const stepsDone = exerciseComplete(steps, flow);

  const files = useMemo(() => (variant?.starterFiles ?? []).map((f) => ({ path: f.path, content: applyToken(f.content, token) })), [variant, token]);
  const vmOffered = vmEnabled && !!variant?.vm;
  const run = useRunIn(vmOffered);
  useEffect(() => onInBrowser(run.inBrowser), [run.inBrowser, onInBrowser]);
  const starter = useMemo(() => ({ exerciseId: ex.id, token, files }), [ex.id, token, files]);
  const terminal = useTerminalSession(run, starter);
  const previewPorts = variant?.vm?.previewPorts ?? [];
  const [preview, setPreview] = useState<PreviewTarget | null>(null);
  // In the VM, a link to localhost would open the learner's own machine instead.
  const localLink = run.inBrowser
    ? (url: string) => {
        const target = previewTarget(url, previewPorts);
        return target && (() => setPreview(target));
      }
    : undefined;
  const zipName = `${ex.id}-${provider}-${token}.zip`;
  const download = () => downloadBlob(zipName, new Blob([zipFiles(files) as BlobPart], { type: 'application/zip' }));

  useEffect(() => {
    if (!focusStep) return;
    const el = document.getElementById(`step-${focusStep}`);
    if (el) {
      el.scrollIntoView({ block: 'start' });
      el.focus({ preventScroll: true });
    }
  }, [focusStep]);

  const check = (step: Extract<Step, { kind: 'paste' }>) => {
    const res = runChecks(texts[step.id] ?? '', step.checks, { token, format: step.format });
    setResults((r) => ({ ...r, [step.id]: res }));
    if (allChecksPass(res) && !record.stepsPassed.includes(step.id)) setRecord((r) => ({ ...r, stepsPassed: [...r.stepsPassed, step.id] }));
  };

  const predict = (stepId: string, answer: Answer, correct: boolean) =>
    setRecord((r) => (r.predictions[stepId] ? r : { ...r, predictions: { ...r.predictions, [stepId]: { answer, correct } } }));

  const predictionSteps = steps.filter((s): s is Extract<Step, { kind: 'predict' }> => s.kind === 'predict');
  const predictionsRight = predictionSteps.filter((s) => record.predictions[s.id]?.correct).length;

  const answeredAll = ex.conceptQuestions.every((_, i) => concept[i]);
  const conceptRight = Object.values(concept).filter((c) => c.correct).length;
  const passed = record.status === 'passed';
  const { progress } = useProgress();
  const next = courseOutline(progress, ex.id).next;

  // Where the learner is: the first step that still blocks, else the questions, else the result.
  const firstBlocking = stepsDone ? -1 : visible - 1;
  const navItems: StepNavItem[] = steps.map((step, i) => ({
    label: `${i + 1}. ${stepTitle(step)}`,
    targetId: stepDomId(step, i),
    state: i >= visible ? 'locked' : i === firstBlocking ? 'current' : 'done',
  }));
  if (ex.conceptQuestions.length) {
    navItems.push({ label: 'Concept questions', targetId: 'concept-h', state: !stepsDone ? 'locked' : passed ? 'done' : 'current' });
  }
  navItems.push({ label: variant ? 'Result and clean up' : 'Result', targetId: 'result-h', state: passed ? 'done' : stepsDone && !ex.conceptQuestions.length ? 'current' : 'locked' });

  const answerConcept = (i: number, answer: Answer, correct: boolean) => {
    const next = { ...concept, [i]: { answer, correct } };
    setConcept(next);
    if (ex.conceptQuestions.every((_, j) => next[j])) {
      const right = Object.values(next).filter((c) => c.correct).length;
      const pass = right >= ex.passRule.minConceptCorrect;
      setRecord((r) => ({
        ...r,
        conceptCorrect: Math.max(right, r.status === 'passed' ? r.conceptCorrect : 0),
        ...(pass && r.status !== 'passed' ? { status: 'passed' as const, passedAt: new Date().toISOString() } : {}),
      }));
    }
  };

  return (
    <LocalLinks.Provider value={localLink}>
      {preview && run.inBrowser && <Preview key={`${preview.port}${preview.path}`} target={preview} onClose={() => setPreview(null)} />}
      {navSlot && createPortal(<StepNav items={navItems} exerciseId={ex.id} />, navSlot)}
      {variant && (
        <section aria-labelledby="setup-h">
          <h2 id="setup-h">Set up</h2>
          {vmOffered && (
            <>
              <RunChoice run={run} />
              <BrowserVm run={run} starter={starter} dockSlot={dockSlot} terminal={terminal} previewPorts={previewPorts} onPreview={(port) => setPreview({ port, path: '/' })} />
            </>
          )}
          {run.inBrowser && <VmNote previews={previewPorts.length > 0} />}
          {vmEnabled && variant.noVm && <p className="hint">Use your own machine for this exercise: {variant.noVm}</p>}
          {!run.inBrowser && (
            <>
              <Prerequisites variant={variant} />
              {needsDocker(provider, variant) && <DockerHelp />}
              <FolderSetup exerciseId={ex.id} provider={provider} token={token} zipName={zipName} hasFiles={files.length > 0} onDownload={download} />
            </>
          )}
          <h3>Reference docs</h3>
          <p className="hint">The syntax you need is in these pages. Look up the arguments there and adapt the starter to what each step asks.</p>
          <DocLinks links={variant.docs} />
          {files.length > 0 && (
            <>
              <h3>Starter files</h3>
              <p className="hint">Your token is already filled in.</p>
              <ul className="files">
                {files.map((f) => (
                  <li key={f.path}>
                    <CodeBlock path={f.path} content={f.content} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {steps.length > 0 && (
        <section aria-labelledby="steps-h">
          <h2 id="steps-h">Steps</h2>
          <ol className="steps">
            {steps.slice(0, visible).map((step, i) => (
              <StepRow key={i} index={i} domId={stepDomId(step, i)} isNew={i >= initialVisible}>
                {renderStep(step)}
              </StepRow>
            ))}
          </ol>
          {visible < steps.length && <p className="hint">More steps unlock as you go.</p>}
        </section>
      )}

      {stepsDone && ex.conceptQuestions.length > 0 && (
        <section aria-labelledby="concept-h">
          <h2 id="concept-h" tabIndex={-1}>Concept questions</h2>
          <p className="hint">
            Answer at least {ex.passRule.minConceptCorrect} of {ex.conceptQuestions.length} correctly to pass.
          </p>
          {passed && !Object.keys(concept).length && <p className="status-text add">You passed these with {record.conceptCorrect} correct. You can answer them again for practice.</p>}
          <ol className="steps">
            {ex.conceptQuestions.map((q, i) => (
              <li key={i} className="step">
                <div className="step-gutter">
                  <span className={`sigil ${concept[i] ? (concept[i].correct ? 'add' : 'destroy') : 'none'}`} aria-hidden="true">
                    {concept[i] ? (concept[i].correct ? '+' : '-') : '·'}
                  </span>
                </div>
                <div className="step-body">
                  <h3 className="step-title">
                    <span className="step-num">Question {i + 1}</span> of {ex.conceptQuestions.length}
                  </h3>
                  <QuestionView question={q} locked={concept[i]?.answer} reveal onAnswer={(a, c) => answerConcept(i, a, c)} submitLabel="Answer" />
                </div>
              </li>
            ))}
          </ol>
          {answeredAll && !passed && (
            <div className="feedback destroy" role="status">
              <p>
                {conceptRight} of {ex.conceptQuestions.length} correct; you need {ex.passRule.minConceptCorrect}. Read the explanations, then try the questions again.
              </p>
              <button type="button" onClick={() => setConcept({})}>
                Try the questions again
              </button>
            </div>
          )}
        </section>
      )}

      <section className={`result-box${passed ? ' add' : ''}`} aria-labelledby="result-h">
        <h2 id="result-h" tabIndex={-1}>
          <span className={`sigil ${passed ? 'add' : 'change'}`} aria-hidden="true">
            {passed ? '+' : '~'}
          </span>
          {passed ? 'Passed' : 'Not passed yet'}
        </h2>
        {stepsDone && predictionSteps.length > 0 && (
          <p>
            Predictions right: {predictionsRight} of {predictionSteps.length}
            {predictionSteps.some((st) => record.predictions[st.id] && !record.predictions[st.id]?.correct) && (
              <>
                {' '}
                · wrong ones are listed in <a href={href.review}>Review</a>
              </>
            )}
          </p>
        )}
        {passed && record.passedAt && <p className="hint">Passed on {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(record.passedAt))}.</p>}
        {variant && (
          <div className="cleanup">
            <h3>Clean up</h3>
            <Markdown text={applyToken(variant.cleanup, token)} />
          </div>
        )}
        {next ? (
          <p className="next-link">
            Next exercise: <a href={href.exercise(next.id)}>{next.id} {next.title}</a>
          </p>
        ) : (
          <p className="next-link">
            This is the last exercise. <a href={href.review}>Review your weak spots</a>.
          </p>
        )}
      </section>
    </LocalLinks.Provider>
  );

  function renderStep(step: Step) {
    switch (step.kind) {
      case 'instruction':
        return {
          sigil: { s: '·', tone: 'none', label: 'Instruction' },
          kind: stepTitle(step),
          anchor: undefined,
          body: (
            <>
              <Markdown text={applyToken(step.body, token)} />
              {step.docs && (
                <div className="step-docs">
                  <p className="hint">Syntax help:</p>
                  <DocLinks links={step.docs} compact />
                </div>
              )}
            </>
          ),
        };
      case 'predict': {
        const locked = record.predictions[step.id];
        return {
          sigil: locked ? { s: '+', tone: 'add', label: 'Prediction locked' } : { s: '~', tone: 'change', label: 'Waiting for your prediction' },
          kind: 'Predict before you run it',
          anchor: step.id,
          body: <QuestionView question={step.question} locked={locked?.answer} reveal={false} onAnswer={(a, c) => predict(step.id, a, c)} />,
        };
      }
      case 'paste': {
        const done = record.stepsPassed.includes(step.id);
        const res = results[step.id];
        const failing = res && !allChecksPass(res);
        return {
          sigil: done && !failing ? { s: '+', tone: 'add', label: 'All checks passed' } : failing ? { s: '-', tone: 'destroy', label: 'Some checks failed' } : { s: '~', tone: 'change', label: 'Waiting for your output' },
          kind: stepTitle(step),
          anchor: step.id,
          body: (
            <PasteStep
              step={step}
              token={token}
              text={texts[step.id] ?? ''}
              results={res}
              passedEarlier={done}
              onText={(t) => setTexts((x) => ({ ...x, [step.id]: t }))}
              onCheck={() => check(step)}
              terminal={terminal.session}
            />
          ),
        };
      }
      case 'compare': {
        const pred = record.predictions[step.predictId];
        const predStep = steps.find((x): x is Extract<Step, { kind: 'predict' }> => x.kind === 'predict' && x.id === step.predictId);
        const q: Question | undefined = predStep?.question;
        const observed = q ? observedResult(q, texts[step.pasteId]) : '';
        const right = pred?.correct ?? false;
        return {
          sigil: right ? { s: '+', tone: 'add', label: 'Prediction was right' } : { s: '-', tone: 'destroy', label: 'Prediction was off, recorded for review' },
          kind: stepTitle(step),
          anchor: undefined,
          body: (
            <div className={`feedback ${right ? 'add' : 'change'}`}>
              <dl className="compare-grid">
                <dt>You predicted</dt>
                <dd>{q && pred ? <InlineMarkdown text={describeAnswer(q, pred.answer)} /> : '—'}</dd>
                <dt>Terraform showed</dt>
                <dd>
                  <InlineMarkdown text={observed} />
                </dd>
              </dl>
              <p>
                <strong className={`status-text ${right ? 'add' : 'change'}`}>{right ? 'Your prediction was right.' : 'Your prediction was off. It doesn’t fail the exercise; it’s saved to Review.'}</strong>
              </p>
              <Markdown text={applyToken(step.explain, token)} />
            </div>
          ),
        };
      }
    }
  }
}

/** What Terraform actually showed, for a compare step: parsed from the paste when it is still in memory. */
function observedResult(q: Question, paste: string | undefined): string {
  if (q.kind === 'planCounts') {
    const parsed = paste ? parsePlanSummary(paste) : null;
    return parsed ? formatPlanCounts(parsed) : formatPlanCounts(q.expected);
  }
  return describeCorrect(q);
}

function StepRow({ index, domId, isNew, children }: { index: number; domId: string; isNew: boolean; children: { sigil: { s: string; tone: string; label: string }; kind: string; anchor: string | undefined; body: ReactNode } }) {
  const { sigil, kind, anchor, body } = children;
  return (
    <li className={`step${isNew ? ' is-new' : ''}`} id={domId} tabIndex={-1} data-anchor={anchor}>
      <div className="step-gutter">
        <span className={`sigil ${sigil.tone}`} aria-hidden="true">
          {sigil.s}
        </span>
      </div>
      <div className="step-body">
        <h3 className="step-title">
          <span className="step-num">Step {index + 1}</span> {kind}
          <span className="visually-hidden">. {sigil.label}.</span>
        </h3>
        {body}
      </div>
    </li>
  );
}

/** Element id of a step: predict and paste steps use their content id (links from Review use it). */
function stepDomId(step: Step, index: number): string {
  return step.kind === 'predict' || step.kind === 'paste' ? `step-${step.id}` : `step-${index + 1}`;
}

/** Short title of a step, shared by the step heading and the side panel. */
function stepTitle(step: Step): string {
  switch (step.kind) {
    case 'instruction':
      return 'Do this';
    case 'predict':
      return 'Predict';
    case 'paste':
      return `Run and paste: ${step.label}`;
    case 'compare':
      return 'Compare';
  }
}
