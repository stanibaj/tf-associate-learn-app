/**
 * The terminal on the exercise page: xterm.js on a shell in the browser VM.
 * One session at a time, outside React, so that leaving the page and coming
 * back keeps the shell and what is on screen. Imported on demand. What is
 * typed and shown stays here: it is not stored, logged or sent anywhere.
 */
import { FitAddon } from '@xterm/addon-fit';
import { Terminal, type ITheme } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';
import { TERMINAL_MIN_COLS, vmFolder } from '../../lib/shell';
import { createCapture, type CaptureState } from '../../lib/terminalCapture';
import { getPracticeVm, type Shell } from '../../vm';
import { queueStarter, type Starter } from '../../vm/starter';
import { answerTerminalBusy } from './busy';
import { openWithoutStyleElements } from './cspStyles';

type ShellStatus = { phase: 'opening' } | { phase: 'open' } | { phase: 'ended' } | { phase: 'error'; message: string };
/** `shell` and `last`: see lib/terminalCapture.ts. */
export type SessionStatus = ShellStatus & CaptureState;

/** What insert() did. busy: a program is running (or there is no prompt yet). refused: the command could run by itself. */
export type Inserted = 'inserted' | 'busy' | 'refused';

export interface TerminalSession {
  getStatus(): SessionStatus;
  subscribe(listener: () => void): () => void;
  /** Shows the terminal in `container`; returns the function that takes it out again. */
  attach(container: HTMLElement, onLeave: () => void, describedBy: string): () => void;
  focus(): void;
  /** Types a command at the prompt, in place of what is on the line, and focuses the terminal. Never presses Enter. */
  insert(command: string): Inserted;
  /** A new shell, after one has ended or failed to open. */
  reopen(): void;
  dispose(): void;
}

const DARK = '(prefers-color-scheme: dark)';

/** The page's own colours, with ANSI colours readable on them. */
function theme(): ITheme {
  const css = getComputedStyle(document.documentElement);
  const value = (name: string) => css.getPropertyValue(name).trim();
  const dark = window.matchMedia(DARK).matches;
  return {
    background: value('--surface'),
    foreground: value('--ink'),
    cursor: value('--ink'),
    cursorAccent: value('--surface'),
    selectionBackground: dark ? '#3d4a66' : '#c5d0e6',
    black: dark ? '#5c6577' : '#1b2230',
    red: value('--destroy'),
    green: value('--add'),
    yellow: value('--change'),
    blue: dark ? '#7cb0ff' : '#1f5fbf',
    magenta: value('--accent'),
    cyan: dark ? '#5fd0d6' : '#0b6e75',
    white: dark ? '#e6eaf2' : '#535d6e',
  };
}

function createSession(starter: Starter): TerminalSession {
  const vm = getPracticeVm();
  const element = document.createElement('div');
  element.className = 'vm-xterm';
  const term = new Terminal({
    screenReaderMode: true,
    cursorBlink: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    fontFamily: getComputedStyle(document.documentElement).getPropertyValue('--mono').trim(),
    fontSize: 14,
    minimumContrastRatio: 4.5,
    theme: theme(),
  });
  const fit = new FitAddon();
  term.loadAddon(fit);
  /** fit.fit(), but never narrower than TERMINAL_MIN_COLS: a narrower panel scrolls sideways. */
  const refit = () => {
    const size = fit.proposeDimensions();
    if (size && !Number.isNaN(size.cols) && !Number.isNaN(size.rows)) term.resize(Math.max(size.cols, TERMINAL_MIN_COLS), size.rows);
  };

  let status: SessionStatus = { phase: 'opening', shell: 'starting' };
  const listeners = new Set<() => void>();
  const publish = (next: SessionStatus) => {
    status = next;
    for (const listener of listeners) listener();
  };
  // The last command's output outlives its shell.
  const set = (next: ShellStatus) => publish({ ...next, shell: next.phase === 'open' ? status.shell : 'starting', ...(status.last && { last: status.last }) });
  let shell: Shell | undefined;
  let disposed = false;
  let leave: () => void = () => {};

  term.onData((data) => shell?.write(data));
  term.onResize(({ cols, rows }) => shell?.resize(cols, rows));
  // Tab goes to the shell, so Ctrl+M is the way out. A terminal reads it as Enter, so nothing is lost.
  term.attachCustomKeyEventHandler((event) => {
    // In screen reader mode xterm lets Shift+Tab move the focus too.
    if (event.key === 'Tab' && event.type === 'keydown') event.preventDefault();
    if (!event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || event.key.toLowerCase() !== 'm') return true;
    event.preventDefault();
    if (event.type === 'keydown') leave();
    return false;
  });

  const scheme = window.matchMedia(DARK);
  const recolour = () => (term.options.theme = theme());
  scheme.addEventListener('change', recolour);

  async function open() {
    set({ phase: 'opening' });
    try {
      await queueStarter(vm, starter);
      if (disposed) return;
      const next = await vm.openShell({ cwd: vmFolder(starter.exerciseId), cols: term.cols, rows: term.rows, markCommands: true });
      if (disposed) return next.close();
      shell = next;
      const capture = createCapture((state) => {
        if (!disposed && shell === next) publish({ ...status, ...state });
      });
      // Before the listener, which gets the output from before it at once.
      set({ phase: 'open' });
      next.onData((bytes) => {
        term.write(bytes);
        capture.push(bytes);
      });
      next.resize(term.cols, term.rows);
      void next.exited.then(() => {
        if (disposed || shell !== next) return;
        shell = undefined;
        set({ phase: 'ended' });
      });
    } catch (error) {
      if (!disposed) set({ phase: 'error', message: error instanceof Error ? error.message : String(error) });
    }
  }
  void open();

  return {
    getStatus: () => status,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    attach(container, onLeave, describedBy) {
      leave = onLeave;
      container.append(element);
      if (!term.element) openWithoutStyleElements(() => term.open(element));
      term.textarea?.setAttribute('aria-describedby', describedBy);
      const resized = new ResizeObserver(refit);
      resized.observe(element);
      return () => {
        resized.disconnect();
        element.remove();
      };
    },
    focus: () => term.focus(),
    insert(command) {
      // Line breaks and other control characters could run something.
      // eslint-disable-next-line no-control-regex
      if (/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(command)) return 'refused';
      if (!shell || status.phase !== 'open' || status.shell !== 'prompt') return 'busy';
      // Ctrl+E, Ctrl+U: clear the line first.
      shell.write(`\x05\x15${command}`);
      term.focus();
      return 'inserted';
    },
    reopen() {
      if (status.phase !== 'ended' && status.phase !== 'error') return;
      term.write('\r\n');
      void open();
      term.focus();
    },
    dispose() {
      disposed = true;
      scheme.removeEventListener('change', recolour);
      shell?.close();
      term.dispose();
      element.remove();
    },
  };
}

let current: { key: string; session: TerminalSession } | undefined;
let watching = false;

answerTerminalBusy(() => current?.session.getStatus().shell === 'running');

/** The session for this attempt's folder: the one already there, or a new one in place of another attempt's. */
export function getSession(starter: Starter): TerminalSession {
  if (!watching) {
    watching = true;
    const vm = getPracticeVm();
    // A shell ends with its VM.
    vm.subscribe(() => {
      if (vm.getState().phase === 'ready') return;
      current?.session.dispose();
      current = undefined;
    });
  }
  const key = `${starter.exerciseId}/${starter.token}`;
  if (current?.key !== key) {
    current?.session.dispose();
    current = { key, session: createSession(starter) };
  }
  return current.session;
}
