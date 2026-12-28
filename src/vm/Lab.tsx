import { useState, useSyncExternalStore, type FormEvent } from 'react';
import { getPracticeVm, type VmState } from './index';

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const megabytes = (bytes: number) => `${(bytes / 1048576).toFixed(1)} MB`;

function statusText(state: VmState): string {
  switch (state.phase) {
    case 'idle':
      return 'Not started';
    case 'downloading':
      return `Downloading: ${megabytes(state.loadedBytes)}${state.totalBytes ? ` of ${megabytes(state.totalBytes)}` : ''}`;
    case 'starting':
      return state.step;
    case 'ready':
      return `Ready after ${seconds(state.startMs)}`;
    case 'failed':
      return `Failed (${state.reason})`;
  }
}

/** The test page for the browser VM (vm-lab.html). Linked from nowhere. */
export function Lab() {
  const vm = getPracticeVm();
  const state = useSyncExternalStore(vm.subscribe, vm.getState);
  const [command, setCommand] = useState('docker ps');
  const [log, setLog] = useState('');
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);

  async function run(event: FormEvent) {
    event.preventDefault();
    if (!command.trim()) return;
    setRunning(true);
    setError('');
    try {
      const r = await vm.run(command);
      setLog((before) => `${before}$ ${command}\n${r.stdout}${r.stderr}[exit ${r.exitCode ?? `signal ${r.signal}`}, ${seconds(r.ms)}]\n`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setRunning(false);
  }

  const alert = state.phase === 'failed' ? state.message : error;

  return (
    <main className="vm-lab">
      <h1>VM test page</h1>
      <p>A Linux VM with Docker and Terraform, running in this browser. It has no network.</p>
      <p>
        <button type="button" onClick={() => void vm.start()} disabled={state.phase !== 'idle' && state.phase !== 'failed'}>
          {state.phase === 'failed' ? 'Retry' : 'Start'}
        </button>
      </p>
      <p role="status">{statusText(state)}</p>
      {alert && <pre role="alert">{alert}</pre>}
      <form onSubmit={run}>
        <label htmlFor="vm-command">Command</label>
        <input id="vm-command" value={command} onChange={(e) => setCommand(e.target.value)} autoComplete="off" spellCheck={false} />
        <button type="submit" disabled={state.phase !== 'ready' || running}>
          {running ? 'Running' : 'Run'}
        </button>
      </form>
      <pre aria-label="Output" role="log">
        {log}
      </pre>
    </main>
  );
}
