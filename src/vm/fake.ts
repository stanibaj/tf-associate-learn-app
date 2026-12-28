/** A VM without a VM, for tests: the same state machine as the real one (controller.ts). */
import { createVm } from './controller';
import { VmError, type PracticeVm, type RunOptions, type RunResult, type VmFailure, type VmHost } from './types';

export interface FakeVmOptions {
  /** Makes the next start fail this way. Set `fail` again, or delete it, between attempts. */
  fail?: VmFailure;
  /** What run() gives. Default: no output, exit 0. */
  run?: (command: string, options?: RunOptions) => Partial<Omit<RunResult, 'ms'>>;
  /** What fetch() gives. */
  fetch?: (port: number, path: string) => Response;
}

/** `options` is read on every call, so a test can change it as it goes. */
export function createFakeHost(options: FakeVmOptions = {}): VmHost {
  let locked = false;
  const failIf = (reason: VmFailure) => {
    if (options.fail === reason) throw new VmError(reason, `fake: ${reason}`);
  };
  return {
    checkSupport: async () => failIf('unsupported-browser'),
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
        openShell: async () => ({ onData: () => () => {}, write: () => {}, resize: () => {}, close: () => {}, exited: new Promise<void>(() => {}) }),
        fetch: async (port, path) => options.fetch?.(port, path) ?? new Response(''),
        stop: async () => {},
      };
    },
    deleteDisk: async () => {},
  };
}

export const createFakeVm = (options?: FakeVmOptions): PracticeVm => createVm(createFakeHost(options));
