import { VmError, type Guest, type PracticeVm, type VmHost, type VmState } from './types';

/** How long the last save gets: a stuck VM never finishes it. */
const SAVE_TIMEOUT_MS = 30_000;
const IN_USE = 'The VM is already running in another tab. Close it there, then try again.';

const asVmError = (error: unknown) => (error instanceof VmError ? error : new VmError('vm-error', error instanceof Error ? error.message : String(error)));

/** The states of one VM, over a VmHost (machine.ts in the browser, fake.ts in tests). */
export function createVm(host: VmHost): PracticeVm {
  let state: VmState = { phase: 'idle' };
  const listeners = new Set<() => void>();
  let guest: Guest | undefined;
  let release: (() => void) | undefined;
  let starting: Promise<void> | undefined;
  /** Stopping, failing or deleting: the next start waits for it. */
  let closing: Promise<void> = Promise.resolve();
  /** Aborted to give up the current start or VM. */
  let session = new AbortController();

  function set(next: VmState) {
    state = next;
    for (const listener of listeners) listener();
  }

  async function close(flush: boolean) {
    const old = guest;
    guest = undefined;
    if (old) {
      if (flush) await Promise.race([old.sync().catch(() => {}), new Promise((resolve) => setTimeout(resolve, SAVE_TIMEOUT_MS))]);
      await old.stop().catch(() => {});
    }
    release?.();
    release = undefined;
  }

  /** Gives up the current start or VM: once it has ended, the disk is let go. */
  function teardown(flush: boolean): Promise<void> {
    session.abort();
    const pending = starting;
    starting = undefined;
    const before = closing;
    closing = (async () => {
      await before;
      // A start under way notices the abort, and stops what it booted.
      await pending;
      await close(flush);
    })();
    return closing;
  }

  function fail(error: VmError) {
    void teardown(false);
    set({ phase: 'failed', reason: error.reason, message: error.message });
  }

  async function boot({ signal }: AbortController) {
    const from = performance.now();
    const current = () => {
      if (signal.aborted) throw new VmError('vm-error', 'stopped');
    };
    try {
      // Not at once: a listener that calls start() must find this start under way.
      await null;
      current();
      // Before waiting for the last VM to end, which can take a while.
      set({ phase: 'starting', step: 'Checking this browser' });
      await closing;
      current();
      await host.checkSupport();
      current();
      const lock = await host.lockDisk();
      if (!lock) throw new VmError('disk-in-use', IN_USE);
      release = lock;
      current();
      await host.checkFiles();
      current();
      await host.checkStorage();
      current();
      set({ phase: 'downloading', loadedBytes: 0, totalBytes: 0 });
      const booted = await host.boot({
        signal,
        onDownload: (loadedBytes, totalBytes) => {
          if (!signal.aborted && state.phase === 'downloading') set({ phase: 'downloading', loadedBytes, totalBytes });
        },
        onStep: (step) => {
          if (!signal.aborted) set({ phase: 'starting', step });
        },
        onFatal: (error) => {
          if (!signal.aborted) fail(error);
        },
      });
      if (signal.aborted) {
        await booted.stop();
        current();
      }
      guest = booted;
      set({ phase: 'ready', startMs: performance.now() - from });
    } catch (error) {
      // When aborted, stop() or fail() has already set the state.
      if (!signal.aborted) fail(asVmError(error));
    }
  }

  function start(): Promise<void> {
    if (state.phase === 'ready') return Promise.resolve();
    if (starting) return starting;
    session = new AbortController();
    const attempt: Promise<void> = boot(session).finally(() => {
      if (starting === attempt) starting = undefined;
    });
    starting = attempt;
    return attempt;
  }

  function stop(): Promise<void> {
    const done = teardown(true);
    set({ phase: 'idle' });
    return done;
  }

  function ready(): Guest {
    if (state.phase !== 'ready' || !guest) throw new Error('The VM is not running');
    return guest;
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    start,
    async probe() {
      try {
        await host.checkSupport();
        return await host.downloadSize();
      } catch (error) {
        throw asVmError(error);
      }
    },
    stop,
    retry: start,
    async run(command, options) {
      const vm = ready();
      const from = performance.now();
      try {
        const result = await vm.exec(command, options);
        return { ...result, ms: performance.now() - from };
      } finally {
        // The tab can close at any moment after this resolves.
        await vm.sync().catch(() => {});
      }
    },
    openShell: async (options) => ready().openShell(options),
    fetch: async (port, path = '/') => ready().fetch(port, path),
    deleteDisk() {
      const task = stop().then(async () => {
        const lock = await host.lockDisk();
        if (!lock) throw new VmError('disk-in-use', IN_USE);
        try {
          await host.deleteDisk();
        } finally {
          lock();
        }
      });
      // A start() meanwhile waits for the deletion.
      closing = task.catch(() => {});
      return task;
    },
  };
}
