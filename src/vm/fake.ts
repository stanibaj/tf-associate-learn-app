/** A VM without a VM, for tests: the same state machine as the real one (controller.ts). */
import { createVm } from './controller';
import { VmError, type PracticeVm, type RunOptions, type RunResult, type Shell, type ShellOptions, type VmFailure, type VmHost } from './types';

export interface FakeVmOptions {
  /** Makes the next start fail this way. Set `fail` again, or delete it, between attempts. */
  fail?: VmFailure;
  /** What run() gives. Default: no output, exit 0. */
  run?: (command: string, options?: RunOptions) => Partial<Omit<RunResult, 'ms'>>;
  /** What fetch() gives. */
  fetch?: (port: number, path: string) => Response;
  onDeleteDisk?: () => void;
}

/**
 * A shell that echoes, and gives run() each line typed; `exit` ends it and
 * `wait` runs until Ctrl+C, `tput cols` prints its width. It marks commands as the real one does
 * (lib/terminalCapture.ts). Ctrl+U drops the line.
 */
function fakeShell(options: FakeVmOptions, { cwd, cols = 80 }: ShellOptions = {}): Shell {
  let columns = cols;
  const mark = (body: string) => `\x1b]133;${body}\x07`;
  const prompt = `${mark('A')}fake:${cwd ?? '/'}$ ${mark('B')}`;
  const encoder = new TextEncoder();
  let listener: ((bytes: Uint8Array) => void) | undefined;
  let buffered = prompt;
  let line = '';
  let waiting = false;
  let end: () => void = () => {};
  const exited = new Promise<void>((resolve) => (end = resolve));
  const emit = (text: string) => (listener ? listener(encoder.encode(text)) : void (buffered += text));
  const done = (status: number) => emit(mark(`D;${status}`) + prompt);
  return {
    onData(next) {
      listener = next;
      if (buffered) next(encoder.encode(buffered));
      buffered = '';
      return () => (listener = undefined);
    },
    write(data) {
      for (const char of data) {
        if (waiting) {
          if (char !== '\x03') continue;
          waiting = false;
          emit('^C\r\n');
          done(130);
        } else if (char === '\x15') {
          emit('\b \b'.repeat(line.length));
          line = '';
        } else if (char === '\x05') {
          continue;
        } else if (char !== '\r') {
          line += char;
          emit(char);
        } else {
          emit('\r\n');
          if (line === 'exit') return end();
          if (!line) {
            done(0);
            continue;
          }
          emit(mark(`C;${btoa(String.fromCharCode(...encoder.encode(`    1  ${line}`)))}`));
          if (line === 'wait') waiting = true;
          else if (line.startsWith('tput cols')) {
            // With the rest of the line, so a test can tell one answer from the next.
            emit(`${line.slice('tput cols'.length)}=${columns}\r\n`);
            done(0);
          } else {
            const result = options.run?.(line, cwd ? { cwd } : {});
            emit((result?.stdout ?? '').replaceAll('\n', '\r\n'));
            done(result?.exitCode ?? 0);
          }
          line = '';
        }
      }
    },
    resize: (next) => void (columns = next),
    close: () => end(),
    exited,
  };
}

/** `options` is read on every call, so a test can change it as it goes. */
export function createFakeHost(options: FakeVmOptions = {}): VmHost {
  let locked = false;
  const failIf = (reason: VmFailure) => {
    if (options.fail === reason) throw new VmError(reason, `fake: ${reason}`);
  };
  return {
    checkBrowser: async () => {},
    checkSupport: async () => failIf('unsupported-browser'),
    async downloadSize() {
      failIf('files-unavailable');
      return 200 * 1048576;
    },
    async lockDisk() {
      if (locked || options.fail === 'disk-in-use') return null;
      locked = true;
      return () => {
        locked = false;
      };
    },
    checkFiles: async () => failIf('files-unavailable'),
    checkStorage: async () => failIf('not-enough-storage'),
    async boot({ onDownload, onStep }) {
      onDownload(50, 100);
      onStep('Booting Linux');
      failIf('disk-unusable');
      failIf('boot-timeout');
      failIf('vm-error');
      return {
        exec: async (command, runOptions) => ({ stdout: '', stderr: '', exitCode: 0, signal: null, ...options.run?.(command, runOptions) }),
        sync: async () => {},
        openShell: async (shellOptions) => fakeShell(options, shellOptions),
        fetch: async (port, path) => options.fetch?.(port, path) ?? new Response(''),
        stop: async () => {},
      };
    },
    deleteDisk: async () => options.onDeleteDisk?.(),
  };
}

export const createFakeVm = (options?: FakeVmOptions): PracticeVm => createVm(createFakeHost(options));
