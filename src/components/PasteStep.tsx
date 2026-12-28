import { useId, useState } from 'react';
import type { Step } from '../content';
import { applyToken, describeCheck, hintFor, type CheckResult } from '../engine';
import { InlineMarkdown } from '../lib/markdown';
import { CommandLine } from './CommandLine';
import { useTerminalControls } from './TerminalControls';
import type { TerminalSession } from './terminal/session';

type Paste = Extract<Step, { kind: 'paste' }>;

const TONE: Record<CheckResult['status'], { sigil: string; tone: string; word: string }> = {
  pass: { sigil: '+', tone: 'add', word: 'Pass' },
  warn: { sigil: '~', tone: 'change', word: 'Warning' },
  fail: { sigil: '-', tone: 'destroy', word: 'Fail' },
  error: { sigil: '!', tone: 'destroy', word: 'Can’t read' },
};

interface Props {
  step: Paste;
  token: string;
  text: string;
  results: CheckResult[] | undefined;
  passedEarlier: boolean;
  onText: (text: string) => void;
  onCheck: () => void;
  /** The VM's terminal, while it is there. */
  terminal?: TerminalSession | undefined;
}

export function PasteStep({ step, token, text, results, passedEarlier, onText, onCheck, terminal }: Props) {
  const id = useId();
  const command = applyToken(step.command, token);
  // Makes a repeated check visible even when its results are the same. In memory only, like the paste.
  const [last, setLast] = useState<{ count: number; time: string; text: string; repeated: boolean }>();
  const check = () => {
    setLast({ count: (last?.count ?? 0) + 1, time: new Date().toLocaleTimeString(), text, repeated: last?.text === text });
    onCheck();
  };
  const controls = useTerminalControls(terminal, command, text, onText);
  return (
    <div>
      <p className="hint">Run this in the exercise folder:</p>
      <CommandLine command={command} onInsert={controls.insert} />
      {controls.insertMessage}
      <label htmlFor={`${id}-ta`} className="visually-hidden">
        Paste the output of {command}
      </label>
      <p className="privacy" id={`${id}-privacy`}>
        Output stays in your browser. State can contain secrets; don’t paste real production state.
      </p>
      {controls.useOutput}
      <textarea
        id={`${id}-ta`}
        className="paste"
        value={text}
        onChange={(e) => onText(e.target.value)}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="off"
        aria-describedby={`${id}-privacy`}
        placeholder={step.format === 'json' ? 'Paste the JSON here…' : 'Paste the full output here…'}
      />
      <div className="row actions">
        <button type="button" className="primary" onClick={check} disabled={!text.trim()}>
          Check
        </button>
        {passedEarlier && !results && <span className="status-text add">Passed earlier. Pastes aren’t kept, so paste again to re-check.</span>}
      </div>
      <div aria-live="polite">
        {results && last && (
          <p className="hint check-run">
            Check {last.count}, {last.time}.
            {last.text !== text
              ? ' The text has changed since this check: select Check again.'
              : last.repeated && ' This is the same text as the check before, so the result is the same. If you changed something, the command’s output did not change.'}
          </p>
        )}
        {results && (
          <ul className="results" aria-label="Check results">
            {results.map((r, i) => {
              const t = TONE[r.status];
              return (
                <li key={i}>
                  <span className={`sigil ${t.tone}`} aria-hidden="true">
                    {t.sigil}
                  </span>
                  <span className="result-msg">
                    <span className="what">
                      <strong className={`status-text ${t.tone}`}>{t.word}:</strong> <InlineMarkdown text={describeCheck(r.check, token)} />
                    </span>
                    {r.status !== 'pass' && (
                      <span className="found">
                        <InlineMarkdown text={r.message} />
                      </span>
                    )}
                    {(r.status === 'fail' || r.status === 'error') && hintFor(r.check, token) && (
                      <span className="check-hint">
                        <strong>Hint:</strong> <InlineMarkdown text={hintFor(r.check, token) ?? ''} />
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
