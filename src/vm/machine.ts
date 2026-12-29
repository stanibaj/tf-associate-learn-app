/**
 * The Linux VM in the learner's browser (vm/ builds its root file system).
 * unkernel is imported only after Start, so no page downloads it before. The
 * VM has no network.
 *
 * The learner's files and Docker's data are on unkernel's data disk, in this
 * browser's IndexedDB (vm/rootfs/usr/local/sbin/practice-boot). The guest's
 * `sync` (in practice-save) returns only once IndexedDB has committed.
 */
import type { KernelHandle, Pty } from 'unkernel';
import url from 'virtual:unkernel-url';
import { promptCommand } from '../lib/terminalCapture';
import { loadManifest, readManifest, vmFileUrl, type VmManifest } from './manifest';
import { VmError, type BootOptions, type Guest, type Shell, type VmFailure, type VmHost } from './types';

export const MEMORY_MIB = 2048;
/** The kernel's download and compile may go this long without progress. */
const DOWNLOAD_STALL_MS = 60_000;
/** The VM has to be ready within this long after the download. */
const BOOT_TIMEOUT_MS = 180_000;
/** How long a kernel gets to end once told to. */
const ABORT_GRACE_MS = 15_000;
/** The IndexedDB database is kwdisk:<name>-<version>; what is on it has its own version, checked in the VM. */
const DISK = { name: 'tf-associate', version: 'v1' };
const LOCK = 'tf-associate-vm-disk';
/** A reloaded page can ask before the old one has let go of the lock. */
const LOCK_WAIT_MS = 3000;
/** Needed before a new disk is made; one E3.1 run uses much less (docs/DECISIONS.md). */
const MIN_FREE_BYTES = 500 * 1024 * 1024;

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
const filesMissing = (error: unknown) => new VmError('files-unavailable', `The VM's files are missing or did not download: ${messageOf(error)}`);
let failedImports = 0;
/** After a failure, the same code from a new URL: the browser may have remembered the old one's failure. */
const loadUnkernel = () =>
  (failedImports ? (import(/* @vite-ignore */ `${url}?retry=${failedImports}`) as Promise<typeof import('unkernel')>) : import('unkernel')).catch((error: unknown) => {
    failedImports++;
    throw new VmError('files-unavailable', `The VM's code did not download: ${messageOf(error)}`);
  });

export function browserHost(): VmHost {
  let manifest: VmManifest | undefined;
  /** A kernel that didn't stop: it may still have the disk. `ended` settles once it has. */
  let hung: { ended: Promise<void>; reason: VmFailure } | undefined;

  /**
   * Stops a kernel that is no longer wanted, however late it turns up, and waits
   * a limited time for it: a stuck worker doesn't answer. `reason` is what a
   * start reports while it hasn't stopped.
   */
  async function discard(created: KernelHandle | Promise<KernelHandle>, reason: VmFailure) {
    let ended = false;
    const end = Promise.resolve(created)
      .then((vm) => vm.stop())
      .catch(() => {})
      .then(() => {
        ended = true;
        hung = undefined;
      });
    await Promise.race([end, new Promise((resolve) => setTimeout(resolve, ABORT_GRACE_MS))]);
    if (!ended) hung = { ended: end, reason };
  }

  async function checkBrowser() {
    if (!navigator.locks || typeof indexedDB === 'undefined') {
      throw new VmError('unsupported-browser', "This browser can't run the VM: it lacks Web Locks or IndexedDB (or the page isn't served over HTTPS).");
    }
  }

  return {
    checkBrowser,

    async checkSupport() {
      await checkBrowser();
      const support = await (await loadUnkernel()).checkSupport();
      if (!support.ok) throw new VmError('unsupported-browser', `This browser can't run the VM: ${support.problems.join(' ')}`);
    },

    async downloadSize() {
      try {
        const { totalBytes } = await readManifest();
        if (!(totalBytes > 0)) throw new Error('/vm/manifest.json has no size');
        return totalBytes;
      } catch (error) {
        throw filesMissing(error);
      }
    },

    lockDisk() {
      if (hung) return Promise.reject(new VmError(hung.reason, 'The VM from the last start has not stopped. Reload the page, then start again.'));
      // With a hung kernel, the disk is let go only after it.
      const later = (release: () => void) => () => void (hung ? hung.ended.then(release) : release());
      return new Promise((resolve, reject) => {
        navigator.locks
          .request(LOCK, { signal: AbortSignal.timeout(LOCK_WAIT_MS) }, () => new Promise<void>((release) => resolve(later(release))))
          .catch((error: unknown) => {
            if (error instanceof DOMException && (error.name === 'TimeoutError' || error.name === 'AbortError')) resolve(null);
            else reject(error);
          });
      });
    },

    async checkFiles() {
      try {
        manifest = await loadManifest();
      } catch (error) {
        throw filesMissing(error);
      }
    },

    async checkStorage() {
      // Ask to keep the disk when space runs low. Not awaited: a browser may ask the learner, and either answer is fine.
      void navigator.storage?.persist?.().catch(() => {});
      const { dataDiskInfo } = await loadUnkernel();
      if ((await dataDiskInfo(DISK)).exists) return;
      const { quota, usage = 0 } = (await navigator.storage?.estimate?.()) ?? {};
      if (quota !== undefined && quota - usage < MIN_FREE_BYTES) {
        throw new VmError('not-enough-storage', `The VM needs ${MIN_FREE_BYTES / 1048576} MB of browser storage; ${Math.floor((quota - usage) / 1048576)} MB are free.`);
      }
    },

    boot,

    async deleteDisk() {
      const { resetDataDisk } = await loadUnkernel();
      await resetDataDisk(DISK);
    },
  };

  async function boot({ signal, onDownload, onStep, onFatal }: BootOptions): Promise<Guest> {
    if (!manifest) throw new Error('checkFiles() comes first');
    const { createKernel, BootError } = await loadUnkernel();
    signal.throwIfAborted();

    // One time limit at a time: first for a download that stalls, then for the boot.
    const limit = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let phase: 'download' | 'boot' | 'over' = 'download';
    const expireIn = (ms: number, reason: VmFailure, message: string) => {
      clearTimeout(timer);
      timer = setTimeout(() => limit.abort(new VmError(reason, message)), ms);
    };
    const awaitDownload = () => expireIn(DOWNLOAD_STALL_MS, 'files-unavailable', `The VM's download stalled for ${DOWNLOAD_STALL_MS / 1000} s.`);
    const awaitBoot = () => {
      if (phase !== 'download') return;
      phase = 'boot';
      expireIn(BOOT_TIMEOUT_MS, 'boot-timeout', `The VM was not ready after ${BOOT_TIMEOUT_MS / 1000} s.`);
    };
    /** Aborted by stop() and the like, or by a time limit (then its reason is the VmError). */
    const either = AbortSignal.any([signal, limit.signal]);

    let vm: KernelHandle;
    try {
      awaitDownload();
      // In a worker, so the page stays responsive. One CPU: no cross-origin isolation needed.
      const created = createKernel({
        distro: vmFileUrl(manifest.rootfs.name),
        worker: true,
        cpus: 1,
        memoryMiB: MEMORY_MIB,
        disks: [{ kind: 'data', template: 'bundled', ...DISK }],
        signal: either,
        // unkernel's diagnostics; by default they go to console.error.
        log: (message) => console.debug(message),
        onDiskError: (_index, error) => onFatal(diskFailure(error)),
        onProgress: (p) => {
          if (p.stage === 'download') {
            if (phase === 'download') awaitDownload();
            onDownload(p.loaded, p.total);
          } else if (p.stage === 'compiled') awaitBoot();
          // Not the "worker" stage, which comes before the download.
          else if (p.stage === 'memory' || p.stage === 'instantiate' || p.stage === 'start') {
            awaitBoot();
            onStep('Booting Linux');
          }
        },
      });
      try {
        vm = await unlessAborted(created, either);
      } catch (error) {
        // A kernel whose worker is stuck never settles.
        if (either.aborted) await discard(created, 'boot-timeout');
        throw error;
      }

      // A VM that dies while booting fails at once, not at the time limit.
      const died = new AbortController();
      void vm.exited.then((exit) => died.abort(new VmError('vm-error', `The VM stopped while starting (${exit.reason ?? `code ${exit.code}`}).`)));
      const booting = AbortSignal.any([either, died.signal]);

      try {
        awaitBoot();
        // A disk that can't be opened is replaced by one in memory: never go on with that.
        const disk = 'disks' in vm ? (vm.disks as { persistent: boolean; notice?: string }[])[0] : undefined;
        if (!disk?.persistent) throw diskFailure(disk?.notice ?? 'no data disk');
        onStep('Starting Docker');
        await unlessAborted(waitForBoot(vm, booting), booting);
      } catch (error) {
        // The failure is decided: the time limit mustn't replace it while the kernel stops.
        const failure: unknown = either.aborted ? either.reason : error;
        clearTimeout(timer);
        await discard(vm, 'boot-timeout');
        throw failure;
      }
    } catch (error) {
      if (either.aborted) throw either.reason;
      if (error instanceof VmError) throw error;
      const stage = error instanceof BootError ? error.stage : 'boot';
      const reason: VmFailure = stage === 'download' || stage === 'compile' ? 'files-unavailable' : stage === 'support' || stage === 'memory' ? 'unsupported-browser' : 'vm-error';
      throw new VmError(reason, `The VM did not start: ${messageOf(error)}`);
    } finally {
      phase = 'over';
      clearTimeout(timer);
    }

    let stopped = false;
    void vm.exited.then((exit) => {
      if (!stopped) onFatal(new VmError('vm-error', `The VM stopped unexpectedly (${exit.reason ?? `code ${exit.code}`}).`));
    });

    return {
      async exec(command, options) {
        const { stdout, stderr, exitCode, signal: killedBy } = await vm.exec('bash', ['-c', command], options);
        return { stdout, stderr, exitCode, signal: killedBy };
      },
      async sync() {
        await vm.exec('practice-save', []);
      },
      // Saving before each prompt saves a command's work before the learner sees it finished.
      openShell: async ({ markCommands, ...options } = {}) =>
        shell(await vm.spawn('bash', ['-i'], { ...options, env: { PROMPT_COMMAND: markCommands ? promptCommand('practice-save') : 'practice-save' } })),
      fetch: (port, path) => vm.fetch(new URL(path, `http://localhost:${port}`)),
      async stop() {
        stopped = true;
        await discard(vm, 'vm-error');
      },
    };
  }
}

function diskFailure(error: unknown): VmError {
  const text = messageOf(error);
  if (/quota/i.test(text)) return new VmError('not-enough-storage', `The browser's storage is full: ${text}`);
  return new VmError('disk-unusable', `The VM's disk can't be used: ${text}`);
}

/** `promise`, or the signal's reason as soon as it aborts. */
function unlessAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    if (signal.aborted) abort();
    else signal.addEventListener('abort', abort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

/** Waits for practice-boot's result. */
async function waitForBoot(vm: KernelHandle, signal: AbortSignal): Promise<void> {
  for (;;) {
    signal.throwIfAborted();
    let status = '';
    try {
      status = (await vm.exec('cat', ['/run/practice-boot'], { timeout: 5000, signal: AbortSignal.timeout(10_000) })).stdout.trim();
    } catch {
      // The guest doesn't answer yet.
    }
    if (status === 'ready') return;
    if (status.startsWith('disk-unusable ')) throw new VmError('disk-unusable', `The VM's disk can't be used: ${status.slice('disk-unusable '.length)}.`);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

function shell(pty: Pty): Shell {
  const listeners = new Set<(bytes: Uint8Array) => void>();
  let early: Uint8Array[] | undefined = [];
  void (async () => {
    const reader = pty.output.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      if (early) early.push(value);
      else for (const listener of listeners) listener(value);
    }
  })().catch(() => {});
  return {
    onData(listener) {
      listeners.add(listener);
      for (const bytes of early ?? []) listener(bytes);
      early = undefined;
      return () => void listeners.delete(listener);
    },
    write: (data) => void pty.write(data).catch(() => {}),
    resize: (cols, rows) => pty.resize(cols, rows),
    close: () => void pty.close(),
    exited: pty.ended.then(
      () => {},
      () => {},
    ),
  };
}
