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
import { loadManifest, vmFileUrl, type VmManifest } from './manifest';
import { VmError, type BootOptions, type Guest, type Shell, type VmFailure, type VmHost } from './types';

export const MEMORY_MIB = 2048;
/** The VM has to be ready within this long after it starts to boot. */
const BOOT_TIMEOUT_MS = 180_000;
/** The IndexedDB database is kwdisk:<name>-<version>; what is on it has its own version, checked in the VM. */
const DISK = { name: 'tf-associate', version: 'v1' };
const LOCK = 'tf-associate-vm-disk';
/** A reloaded page can ask before the old one has let go of the lock. */
const LOCK_WAIT_MS = 3000;
/** Needed before a new disk is made; one E3.1 run uses much less (docs/DECISIONS.md). */
const MIN_FREE_BYTES = 500 * 1024 * 1024;

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
const loadUnkernel = () =>
  import('unkernel').catch((error: unknown) => {
    throw new VmError('files-unavailable', `The VM's code did not download: ${messageOf(error)}`);
  });

export function browserHost(): VmHost {
  let manifest: VmManifest | undefined;

  return {
    async checkSupport() {
      if (!navigator.locks || typeof indexedDB === 'undefined') {
        throw new VmError('unsupported-browser', "This browser can't run the VM: it lacks Web Locks or IndexedDB (or the page isn't served over HTTPS).");
      }
      const support = await (await loadUnkernel()).checkSupport();
      if (!support.ok) throw new VmError('unsupported-browser', `This browser can't run the VM: ${support.problems.join(' ')}`);
    },

    lockDisk() {
      return new Promise((resolve, reject) => {
        navigator.locks
          .request(LOCK, { signal: AbortSignal.timeout(LOCK_WAIT_MS) }, () => new Promise<void>((release) => resolve(() => release())))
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
        throw new VmError('files-unavailable', `The VM's files are missing or did not download: ${messageOf(error)}`);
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
    const deadline = performance.now() + BOOT_TIMEOUT_MS;
    let vm: KernelHandle;
    try {
      // In a worker, so the page stays responsive. One CPU: no cross-origin isolation needed.
      vm = await createKernel({
        distro: vmFileUrl(manifest.rootfs.name),
        worker: true,
        cpus: 1,
        memoryMiB: MEMORY_MIB,
        disks: [{ kind: 'data', template: 'bundled', ...DISK }],
        // unkernel's diagnostics; by default they go to console.error.
        log: (message) => console.debug(message),
        onDiskError: (_index, error) => onFatal(diskFailure(error)),
        onProgress: (p) => {
          if (p.stage === 'download') onDownload(p.loaded, p.total);
          // Not the "worker" stage, which comes before the download.
          else if (p.stage === 'memory' || p.stage === 'instantiate' || p.stage === 'start') onStep('Booting Linux');
        },
      });
    } catch (error) {
      const stage = error instanceof BootError ? error.stage : 'boot';
      const reason: VmFailure = stage === 'download' || stage === 'compile' ? 'files-unavailable' : stage === 'support' || stage === 'memory' ? 'unsupported-browser' : 'vm-error';
      throw new VmError(reason, `The VM did not start: ${messageOf(error)}`);
    }

    try {
      // A disk that can't be opened is replaced by one in memory: never go on with that.
      const disk = 'disks' in vm ? (vm.disks as { persistent: boolean; notice?: string }[])[0] : undefined;
      if (!disk?.persistent) throw diskFailure(disk?.notice ?? 'no data disk');
      onStep('Starting Docker');
      await waitForBoot(vm, deadline, signal);
    } catch (error) {
      await vm.stop();
      throw error;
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
      openShell: async (options) => shell(await vm.spawn('bash', ['-i'], { ...options, env: { PROMPT_COMMAND: 'practice-save' } })),
      fetch: (port, path) => vm.fetch(new URL(path, `http://localhost:${port}`)),
      async stop() {
        stopped = true;
        await vm.stop();
      },
    };
  }
}

function diskFailure(error: unknown): VmError {
  const text = messageOf(error);
  if (/quota/i.test(text)) return new VmError('not-enough-storage', `The browser's storage is full: ${text}`);
  return new VmError('disk-unusable', `The VM's disk can't be used: ${text}`);
}

/** Waits for practice-boot's result. */
async function waitForBoot(vm: KernelHandle, deadline: number, signal: AbortSignal): Promise<void> {
  while (performance.now() < deadline) {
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
  throw new VmError('boot-timeout', `The VM was not ready after ${BOOT_TIMEOUT_MS / 1000} s.`);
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
