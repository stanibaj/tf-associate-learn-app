import { CopyButton } from './CopyButton';

/** One command with a prompt sign, a copy button and, with `onInsert`, a button that types it into the VM's terminal. */
export function CommandLine({ command, prompt = '$', label, onInsert }: { command: string; prompt?: string; label?: string; onInsert?: (() => void) | undefined }) {
  return (
    <div className="command">
      <code translate="no" data-prompt={prompt}>
        {command}
      </code>
      {onInsert && (
        <button type="button" className="small" onClick={onInsert} aria-label={`Insert command into the terminal: ${command}`}>
          Insert
        </button>
      )}
      <CopyButton text={command} label={label ?? `Copy command: ${command}`} />
    </div>
  );
}
