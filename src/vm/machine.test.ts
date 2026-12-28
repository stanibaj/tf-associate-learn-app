/** The real browserHost() over a mocked unkernel: its time limits. */
import type { CreateKernelOptions } from 'unkernel';
import { createVm } from './controller';
import { browserHost } from './machine';

const createKernel = vi.hoisted(() => vi.fn());

vi.mock('unkernel', () => ({
  createKernel,
  BootError: class extends Error {},
  checkSupport: async () => ({ ok: true, problems: [] }),
  dataDiskInfo: async () => ({ exists: true }),
}));
vi.mock('./manifest', () => ({ loadManifest: async () => ({ rootfs: { name: 'rootfs.erofs' } }), vmFileUrl: (name: string) => `/vm/${name}` }));

/** A kernel whose guest says `status` when asked how booting went. */
function kernel(status = 'ready') {
  return {
    disks: [{ persistent: true }],
    exec: vi.fn(async () => ({ stdout: status, stderr: '', exitCode: 0, signal: null })),
    stop: vi.fn(async () => {}),
    exited: new Promise(() => {}),
  };
}

/** createKernel() as a promise the test settles; `options` is what it was called with. */
function pending() {
  const call = {} as { options: CreateKernelOptions; resolve(vm: unknown): void };
  createKernel.mockImplementationOnce((options: CreateKernelOptions) => {
    call.options = options;
    return new Promise((resolve, reject) => {
      call.resolve = resolve;
      options.signal?.addEventListener('abort', () => (call as { onAbort?: (reject: (e: Error) => void) => void }).onAbort?.(reject));
    });
  });
  return call as typeof call & { onAbort?: (reject: (e: Error) => void) => void };
}

/** As unkernel does while its worker still answers. */
const rejectsOnAbort = (reject: (e: Error) => void) => reject(new Error('aborted'));

const download = { stage: 'download', what: 'kernel', loaded: 1, total: 10 } as never;
const compiled = { stage: 'compiled', ms: 1, memory64: true } as never;
const advance = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000);

describe("browser VM's time limits", () => {
  let held: boolean;

  beforeEach(() => {
    vi.useFakeTimers();
    createKernel.mockReset();
    held = false;
    vi.stubGlobal('indexedDB', {});
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: {
        request: async (_name: string, _options: unknown, run: () => Promise<void>) => {
          if (held) throw new DOMException('held', 'TimeoutError');
          held = true;
          await run();
          held = false;
        },
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'locks');
  });

  async function starting() {
    const vm = createVm(browserHost());
    const started = vm.start();
    await vi.waitFor(() => expect(createKernel).toHaveBeenCalled());
    return { vm, started };
  }

  it('fails with "boot-timeout" when the kernel never starts, and can be retried', async () => {
    const call = pending();
    call.onAbort = rejectsOnAbort;
    const { vm, started } = await starting();
    call.options.onProgress?.(compiled);
    await advance(181);
    await started;
    expect(vm.getState()).toMatchObject({ phase: 'failed', reason: 'boot-timeout' });
    expect(call.options.signal?.aborted).toBe(true);

    createKernel.mockResolvedValueOnce(kernel());
    await vm.retry();
    expect(vm.getState().phase).toBe('ready');
  });

  it('does not count the download against the boot limit', async () => {
    const call = pending();
    const { vm, started } = await starting();
    for (let i = 0; i < 10; i++) {
      await advance(50);
      call.options.onProgress?.(download);
    }
    call.options.onProgress?.(compiled);
    await advance(100);
    call.resolve(kernel());
    await started;
    expect(vm.getState().phase).toBe('ready');
    await advance(600);
    expect(vm.getState().phase).toBe('ready');
  });

  it('fails with "files-unavailable" when the download stalls', async () => {
    const call = pending();
    call.onAbort = rejectsOnAbort;
    const { vm, started } = await starting();
    call.options.onProgress?.(download);
    await advance(61);
    await started;
    expect(vm.getState()).toMatchObject({ phase: 'failed', reason: 'files-unavailable' });
  });

  it('counts the guest getting ready against the boot limit, and stops that kernel', async () => {
    const vmKernel = kernel('');
    createKernel.mockResolvedValueOnce(vmKernel);
    const { vm, started } = await starting();
    await advance(181);
    await started;
    expect(vm.getState()).toMatchObject({ phase: 'failed', reason: 'boot-timeout' });
    await vm.stop();
    expect(vmKernel.stop).toHaveBeenCalled();
    expect(held).toBe(false);
  });

  it('keeps the disk until a kernel that ignored the abort has been stopped', async () => {
    const call = pending();
    const { vm, started } = await starting();
    call.options.onProgress?.(compiled);
    await advance(200);
    await started;
    expect(vm.getState()).toMatchObject({ phase: 'failed', reason: 'boot-timeout' });
    expect(held).toBe(true);
    await vm.retry();
    expect(vm.getState()).toMatchObject({ phase: 'failed', reason: 'boot-timeout', message: expect.stringContaining('Reload') });
    expect(createKernel).toHaveBeenCalledTimes(1);

    const late = kernel();
    late.stop.mockImplementation(async () => expect(held).toBe(true));
    call.resolve(late);
    await vi.waitFor(() => expect(held).toBe(false));
    expect(late.stop).toHaveBeenCalled();
    createKernel.mockResolvedValueOnce(kernel());
    await vm.retry();
    expect(vm.getState().phase).toBe('ready');
  });

  it('can be stopped while the kernel is starting', async () => {
    const call = pending();
    call.onAbort = rejectsOnAbort;
    const { vm, started } = await starting();
    await vm.stop();
    await started;
    expect(vm.getState().phase).toBe('idle');
    expect(held).toBe(false);
  });
});
