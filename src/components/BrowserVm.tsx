/**
 * "Run in browser" on the exercise page: the choice, starting the VM, and the
 * terminal. Shown unless the VM is switched off (src/lib/vmFlag.ts).
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { vmTestedIn } from '../lib/vmFlag';
import { loadRunMode, saveRunMode, type RunMode } from '../storage/runMode';
import { getPracticeVm, MEMORY_MIB, type VmState } from '../vm';
import type { Starter } from '../vm/starter';
import { useIsDesktop } from './ProgressPanel';
import { ResetDialog } from './ResetDialog';
import type { TerminalSession } from './terminal/session';

const megabytes = (bytes: number) => `${Math.round(bytes / 1e6)}\u00a0MB`;

type Probe = { kind: 'checking' } | { kind: 'ok'; bytes: number } | { kind: 'no'; why: string };

export interface RunIn {
  mode: RunMode;
  choose(mode: RunMode): void;
  /** Why the choice isn't offered in this browser or window at all. */
  unavailable: string | undefined;
  /** Whether the VM can run here. */
  probe: Probe;
  state: VmState;
  /** The VM takes the place of the learner's machine. */
  inBrowser: boolean;
}

/** `offered`: the exercise works in the VM and the flag is on. Otherwise nothing is asked or loaded. */
export function useRunIn(offered: boolean): RunIn {
  const vm = getPracticeVm();
  const state = useSyncExternalStore(vm.subscribe, vm.getState);
  const [mode, setMode] = useState<RunMode>(() => (offered ? loadRunMode() : 'own'));
  const wide = useIsDesktop();
  const [probed, setProbed] = useState<Probe>({ kind: 'checking' });
  // A VM that is starting or running has passed the check already.
  const idle = state.phase === 'idle';
  const asking = offered && mode === 'browser' && wide && idle;

  useEffect(() => {
    if (!asking) return;
    let current = true;
    vm.probe().then(
      (bytes) => current && setProbed({ kind: 'ok', bytes }),
      (error: Error) => current && setProbed({ kind: 'no', why: error.message }),
    );
    return () => {
      current = false;
    };
  }, [asking, vm]);

  const unavailable = !vmTestedIn(navigator.userAgent)
    ? 'It was not tested in this browser.'
    : !wide
      ? 'The browser VM needs a window at least 64rem (usually 1024 pixels) wide, so not a phone.'
      : undefined;
  // Some of this only unkernel's own check can tell, after Start.
  const unsupported = state.phase === 'failed' && state.reason === 'unsupported-browser';
  const probe: Probe = unsupported ? { kind: 'no', why: state.message } : idle ? probed : { kind: 'ok', bytes: 0 };
  const choose = (next: RunMode) => {
    setMode(next);
    saveRunMode(next);
    // Frees its memory. What was done in it is saved.
    if (next === 'own') void vm.stop();
  };
  return { mode, choose, unavailable, probe, state, inBrowser: offered && mode === 'browser' && !unavailable && probe.kind !== 'no' };
}

const notHere = (why: string) => `Running in the browser isn’t possible here. ${why} Follow the instructions for your own machine.`;

export function RunChoice({ run }: { run: RunIn }) {
  if (run.unavailable) return <p className="feedback change run-unavailable">{notHere(run.unavailable)}</p>;
  return (
    <fieldset className="run-choice">
      <legend>Where to run the commands</legend>
      <div className="segmented">
        {(
          [
            ['browser', 'Run in browser'],
            ['own', 'Use my own machine'],
          ] as const
        ).map(([mode, label]) => (
          <label key={mode}>
            <input type="radio" name="run-in" value={mode} checked={run.mode === mode} onChange={() => run.choose(mode)} />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** The terminal of a running VM, for this attempt's folder. */
export function useTerminalSession(run: RunIn, starter: Starter): { session: TerminalSession | undefined; loadError: string } {
  const [session, setSession] = useState<TerminalSession>();
  const [loadError, setLoadError] = useState('');
  const ready = run.state.phase === 'ready';

  useEffect(() => {
    if (!ready || !run.inBrowser) return;
    let current = true;
    import('./terminal/session').then(
      (m) => current && setSession(m.getSession(starter)),
      () => current && setLoadError('The terminal did not download. Reload the page to try again.'),
    );
    return () => {
      current = false;
      setSession(undefined);
    };
  }, [ready, run.inBrowser, starter]);

  return { session, loadError };
}

interface BrowserVmProps {
  run: RunIn;
  starter: Starter;
  dockSlot: HTMLElement | null;
  terminal: ReturnType<typeof useTerminalSession>;
  previewPorts: number[];
  onPreview: (port: number) => void;
}

/** The steps are written for the learner's own machine: what differs in the VM, said once. */
export function VmNote({ previews }: { previews: boolean }) {
  return (
    <p className="hint">
      The steps are written for your own machine. In the browser, the terminal is already in this exercise’s folder with the starter files, so there is nothing to install, create or download, and <code>terraform init</code> takes
      providers from a copy in the VM. Edit files with <code>nano</code> or <code>vi</code>.{previews && ' To see a localhost address, use its link or “Open preview”: your browser’s own address bar doesn’t reach the VM.'} Files in
      the browser VM stay in this browser, which can clear them, and are never sent.
    </p>
  );
}

/** Set up in browser mode: start the VM, watch it start, and reach the terminal. */
export function BrowserVm({ run, starter, dockSlot, terminal, previewPorts, onPreview }: BrowserVmProps) {
  const vm = getPracticeVm();
  const { state, probe } = run;
  const { session, loadError } = terminal;
  const ready = state.phase === 'ready';
  const goRef = useRef<HTMLButtonElement>(null);
  const failureRef = useRef<HTMLParagraphElement>(null);
  const wasReady = useRef(ready);
  const panelRef = useRef<HTMLDivElement>(null);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    // The Start button is gone: don't leave the keyboard at the top of the page.
    if (session && (document.activeElement === document.body || document.activeElement === panelRef.current)) goRef.current?.focus({ preventScroll: true });
  }, [session]);

  useEffect(() => {
    // A running VM that stops takes the terminal with it: show why.
    if (state.phase === 'failed' && wasReady.current) failureRef.current?.focus();
    wasReady.current = state.phase === 'ready';
  }, [state.phase]);

  if (run.mode !== 'browser' || run.unavailable) return null;
  if (probe.kind === 'no') {
    return (
      <p className="feedback change" role="status">
        {notHere(probe.why)}
      </p>
    );
  }

  return (
    <div className="vm-panel panel" ref={panelRef} tabIndex={-1}>
      {state.phase === 'idle' && (
        <>
          {probe.kind === 'ok' && (
            <p>
              A Linux VM with Docker and Terraform runs in this browser, with the starter files ready. It has no network. Starting it downloads about {megabytes(probe.bytes)} and needs about {Math.round(MEMORY_MIB / 1024)}&nbsp;GB
              of memory.
            </p>
          )}
          <button type="button" className="primary" onClick={() => void vm.start()} disabled={probe.kind !== 'ok'}>
            Start
          </button>
        </>
      )}
      <p role="status" className="vm-status">
        {state.phase === 'idle' && probe.kind === 'checking' && 'Checking this browser…'}
        {state.phase === 'downloading' && 'Downloading the VM…'}
        {state.phase === 'starting' && `${state.step}…`}
        {ready && `The VM is running. The terminal is in ~/tf-practice/${starter.exerciseId}.`}
      </p>
      {state.phase === 'downloading' && state.totalBytes > 0 && (
        <>
          <progress aria-label="Downloading the VM" value={state.loadedBytes} max={state.totalBytes} />
          <p className="hint">
            {megabytes(state.loadedBytes)} of {megabytes(state.totalBytes)}
          </p>
        </>
      )}
      {state.phase === 'failed' && (
        <>
          <p className="feedback destroy" role="alert" tabIndex={-1} ref={failureRef}>
            {state.message}
          </p>
          <p className="row">
            <button type="button" className="primary" onClick={() => void vm.retry()}>
              Retry
            </button>
            <button type="button" onClick={() => run.choose('own')}>
              Use my own machine
            </button>
            {state.reason === 'disk-unusable' && (
              <button type="button" onClick={() => setResetting(true)}>
                Reset environment
              </button>
            )}
          </p>
        </>
      )}
      {loadError && (
        <p className="feedback destroy" role="alert">
          {loadError}
        </p>
      )}
      {session && (
        <button type="button" ref={goRef} onClick={() => session.focus()}>
          Go to terminal
        </button>
      )}
      {session && dockSlot && createPortal(<Dock session={session} exerciseId={starter.exerciseId} previewPorts={previewPorts} onPreview={onPreview} onReset={() => setResetting(true)} />, dockSlot)}
      {/* Here, not in the dock: that goes when the VM stops. */}
      {resetting && <ResetDialog onClose={() => setResetting(false)} fallback={panelRef} />}
    </div>
  );
}

function Dock({ session, exerciseId, previewPorts, onPreview, onReset }: { session: TerminalSession; exerciseId: string; previewPorts: number[]; onPreview: (port: number) => void; onReset: () => void }) {
  const status = useSyncExternalStore(session.subscribe, session.getStatus);
  const headingRef = useRef<HTMLHeadingElement>(null);
  /** Where the keyboard was before the terminal. */
  const from = useRef<HTMLElement | null>(null);

  const screenRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = screenRef.current;
    if (!container) return;
    const leave = () => (from.current?.isConnected ? from.current : headingRef.current)?.focus();
    const remember = (event: FocusEvent) => {
      if (event.relatedTarget instanceof HTMLElement && !container.contains(event.relatedTarget)) from.current = event.relatedTarget;
    };
    container.addEventListener('focusin', remember);
    const detach = session.attach(container, leave, 'vm-leave-hint');
    return () => {
      container.removeEventListener('focusin', remember);
      detach();
    };
  }, [session]);

  return (
    <section className="vm-dock" aria-labelledby="vm-terminal-h">
      <div className="vm-dock-head">
        <h2 id="vm-terminal-h" ref={headingRef} tabIndex={-1}>
          Terminal
        </h2>
        <code translate="no">~/tf-practice/{exerciseId}</code>
        {previewPorts.map((port) => (
          <button key={port} type="button" className="small" onClick={() => onPreview(port)}>
            Open preview{previewPorts.length > 1 && ` of port ${port}`}
          </button>
        ))}
        <button type="button" className="small" onClick={onReset}>
          Reset environment
        </button>
        <p className="hint" id="vm-leave-hint">
          Tab goes to the shell. Press <kbd>Ctrl</kbd>+<kbd>M</kbd> to leave the terminal.
        </p>
      </div>
      <p className="vm-shell-status" role="status">
        {status.phase === 'opening' && 'Opening a shell…'}
        {status.phase === 'ended' && 'The shell has ended.'}
        {status.phase === 'error' && status.message}
      </p>
      {(status.phase === 'ended' || status.phase === 'error') && (
        <button type="button" className="small vm-reopen" onClick={() => session.reopen()}>
          Open a new shell
        </button>
      )}
      <div className="vm-screen" ref={screenRef} />
    </section>
  );
}
