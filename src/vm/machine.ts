/**
 * The Linux VM in the learner's browser (vm/ builds its root file system).
 * unkernel is imported only in startMachine(), so no page downloads it before
 * the learner starts a VM. The VM has no network.
 */
import type { ExecResult, KernelHandle } from 'unkernel';
import { loadManifest, type VmManifest } from './manifest';

export const MEMORY_MIB = 2048;
/** docker ps has to work within this long after Start. */
const DOCKER_TIMEOUT_MS = 180_000;

export interface Machine {
  manifest: VmManifest;
  /** Milliseconds from Start: the kernel booted, and docker ps first worked. */
  bootMs: number;
  dockerMs: number;
  /** A bash command line, as the VM's ordinary user. */
  run(command: string, options?: { input?: string; cwd?: string }): Promise<ExecResult & { ms: number }>;
  fetch: KernelHandle['fetch'];
  stop(): void;
}

export interface StartOptions {
  onStatus?: (status: string) => void;
  onConsole?: (bytes: Uint8Array) => void;
}

export async function startMachine({ onStatus, onConsole }: StartOptions = {}): Promise<Machine> {
  const started = performance.now();
  const { createKernel, checkSupport } = await import('unkernel');
  const support = await checkSupport();
  if (!support.ok) throw new Error(`This browser can't run the VM: ${support.problems.join(' ')}`);
  const manifest = await loadManifest();

  onStatus?.('Booting Linux');
  // In a worker, so the page stays responsive. One CPU: no cross-origin isolation needed.
  const vm = await createKernel({
    distro: new URL(`/vm/${manifest.rootfs.name}`, location.origin).href,
    worker: true,
    cpus: 1,
    memoryMiB: MEMORY_MIB,
    ...(onConsole && { onOutput: onConsole }),
  });
  const bootMs = performance.now() - started;

  const run: Machine['run'] = async (command, options) => {
    const from = performance.now();
    const result = await vm.exec('bash', ['-c', command], options);
    return { ...result, ms: performance.now() - from };
  };

  onStatus?.('Starting Docker');
  try {
    for (;;) {
      if ((await vm.exec('docker', ['ps'], { timeout: DOCKER_TIMEOUT_MS })).exitCode === 0) break;
      if (performance.now() - started > DOCKER_TIMEOUT_MS) {
        const log = await run('tail -n 20 /var/log/docker.log');
        throw new Error(`Docker did not start within ${DOCKER_TIMEOUT_MS / 1000} s.\n${log.stdout}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  } catch (error) {
    vm.stop();
    throw error;
  }

  return {
    manifest,
    bootMs,
    dockerMs: performance.now() - started,
    run,
    fetch: (url, init) => vm.fetch(url, init),
    stop: () => vm.stop(),
  };
}
