import { CopyButton } from './CopyButton';

/** One command with a prompt sign and a copy button. */
export function CommandLine({ command, prompt = '$', label }: { command: string; prompt?: string; label?: string }) {
  return (
    <div className="command">
      <code translate="no" data-prompt={prompt}>
        {command}
      </code>
      <CopyButton text={command} label={label ?? `Copy command: ${command}`} />
    </div>
  );
}
