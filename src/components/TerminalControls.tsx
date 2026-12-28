/** Insert and "Use terminal output" for a "Run and paste" step, while the VM's terminal is there. */
import { useId, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Inserted, SessionStatus, TerminalSession } from './terminal/session';

const noTerminal = () => () => {};
const noStatus = (): SessionStatus | undefined => undefined;

const sameCommand = (a: string, b: string) => a.trim().replace(/\s+/g, ' ') === b.trim().replace(/\s+/g, ' ');

export function useTerminalControls(terminal: TerminalSession | undefined, command: string, text: string, onText: (text: string) => void): { insert: (() => void) | undefined; insertMessage: ReactNode; useOutput: ReactNode } {
  const id = useId();
  const status = useSyncExternalStore(terminal?.subscribe ?? noTerminal, terminal?.getStatus ?? noStatus);
  const [inserted, setInserted] = useState<Inserted>();
  const [message, setMessage] = useState('');
  if (!terminal || !status) return { insert: undefined, insertMessage: null, useOutput: null };

  const ready = status.phase === 'open' && status.shell !== 'starting';
  const last = status.last;
  const other = !!last && !sameCommand(last.command, command);

  const use = () => {
    if (!last) return;
    const from = `“${last.command}”`;
    if (last.truncated) return setMessage(`The output of ${from} was too long and was cut, so the box was not filled.`);
    if (!last.output) return setMessage(`${from} printed nothing, so the box was not filled.`);
    if (text.trim() && text !== last.output && !window.confirm('Replace the text that is already in the box?')) return setMessage('The box was left as it was.');
    onText(last.output);
    setMessage(`The box now has the output of ${from}.${other ? ' That is not this step’s command.' : ''} Review it, then select Check.`);
  };

  return {
    insert: ready ? () => setInserted(terminal.insert(command)) : undefined,
    insertMessage: (
      <p className="hint insert-message" role="status">
        {inserted === 'busy' && status.shell === 'running' && 'A program is running in the terminal, so nothing was typed. Let it finish (or press Ctrl+C there), then insert again.'}
        {inserted === 'refused' && 'This command has a line break, so it was not typed. Copy it instead.'}
      </p>
    ),
    useOutput: (
      <div className="terminal-output">
        <button type="button" className="small" onClick={use} disabled={!last} aria-label={`Use terminal output for ${command}`} aria-describedby={`${id}-last`}>
          Use terminal output
        </button>
        <p className="hint" id={`${id}-last`}>
          {last ? (
            <>
              Last finished command: <code translate="no">{last.command}</code>
              {last.exitCode !== 0 && ` (failed, exit ${last.exitCode})`}
              {other && '. It isn’t this step’s command; you can still use its output.'}
            </>
          ) : (
            'No command has finished in the terminal yet.'
          )}
        </p>
        <p className="hint" role="status">
          {message}
        </p>
      </div>
    ),
  };
}
