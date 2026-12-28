import { useState, type FormEvent } from 'react';
import { startMachine, type Machine } from './machine';

declare global {
  interface Window {
    /** The running VM, for npm run test:vm. */
    vmLab?: Machine;
  }
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** The test page for the browser VM (vm-lab.html). Linked from nowhere. */
export function Lab() {
  const [status, setStatus] = useState('Not started');
  const [machine, setMachine] = useState<Machine>();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const [command, setCommand] = useState('docker ps');
  const [log, setLog] = useState('');
  const [running, setRunning] = useState(false);

  async function start() {
    setStarting(true);
    setError('');
    try {
      const vm = await startMachine({ onStatus: setStatus });
      window.vmLab = vm;
      setMachine(vm);
      setStatus(`Ready: Linux booted in ${seconds(vm.bootMs)}, Docker answered after ${seconds(vm.dockerMs)}`);
    } catch (e) {
      setStatus('Failed');
      setError(e instanceof Error ? e.message : String(e));
      setStarting(false);
    }
  }

  async function run(event: FormEvent) {
    event.preventDefault();
    if (!machine || !command.trim()) return;
    setRunning(true);
    setError('');
    try {
      const r = await machine.run(command);
      setLog((before) => `${before}$ ${command}\n${r.stdout}${r.stderr}[exit ${r.exitCode ?? `signal ${r.signal}`}, ${seconds(r.ms)}]\n`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setRunning(false);
  }

  return (
    <main className="vm-lab">
      <h1>VM test page</h1>
      <p>A Linux VM with Docker and Terraform, running in this browser. It has no network.</p>
      <p>
        <button type="button" onClick={start} disabled={starting}>
          Start
        </button>
      </p>
      <p role="status">{status}</p>
      {error && <pre role="alert">{error}</pre>}
      <form onSubmit={run}>
        <label htmlFor="vm-command">Command</label>
        <input id="vm-command" value={command} onChange={(e) => setCommand(e.target.value)} autoComplete="off" spellCheck={false} />
        <button type="submit" disabled={!machine || running}>
          {running ? 'Running' : 'Run'}
        </button>
      </form>
      <pre aria-label="Output" role="log">
        {log}
      </pre>
    </main>
  );
}
