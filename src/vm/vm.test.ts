import { createVm } from './controller';
import { createFakeHost, createFakeVm, type FakeVmOptions } from './fake';
import { VmError, type BootOptions, type Guest, type PracticeVm, type VmFailure, type VmHost, type VmState } from './types';

const phases = (vm: PracticeVm) => {
  const seen: VmState['phase'][] = [];
  vm.subscribe(() => seen.push(vm.getState().phase));
  return seen;
};

/** A fake host that records what is done to it and its VM. */
function recorded(options: FakeVmOptions = {}) {
  const calls: string[] = [];
  const fake = createFakeHost(options);
  let boot: BootOptions | undefined;
  const host: VmHost = {
    ...fake,
    async lockDisk() {
      const release = await fake.lockDisk();
      calls.push(release ? 'lock' : 'lock refused');
      return release && (() => (calls.push('unlock'), release()));
    },
    async boot(o) {
      boot = o;
      calls.push('boot');
      const guest = await fake.boot(o);
      const wrapped: Guest = {
        ...guest,
        exec: async (command, runOptions) => (calls.push(`exec ${command}`), guest.exec(command, runOptions)),
        sync: async () => void calls.push('sync'),
        stop: async () => void calls.push('stop'),
      };
      return wrapped;
    },
    deleteDisk: async () => void calls.push('delete'),
  };
  /** What the controller passed to boot(). */
  const booting = () => {
    if (!boot) throw new Error('not booted');
    return boot;
  };
  return { host, calls, vm: createVm(host), boot: booting };
}

const REASONS: VmFailure[] = ['unsupported-browser', 'files-unavailable', 'not-enough-storage', 'disk-in-use', 'disk-unusable', 'boot-timeout', 'vm-error'];

describe('browser VM states', () => {
  it('goes from idle through downloading and starting to ready, and back', async () => {
    const vm = createFakeVm();
    const seen = phases(vm);
    expect(vm.getState()).toEqual({ phase: 'idle' });
    await vm.start();
    expect(seen).toEqual(['starting', 'downloading', 'downloading', 'starting', 'ready']);
    await vm.stop();
    expect(vm.getState().phase).toBe('idle');
  });

  it('reports download progress', async () => {
    const vm = createFakeVm();
    const states: VmState[] = [];
    vm.subscribe(() => states.push(vm.getState()));
    await vm.start();
    expect(states).toContainEqual({ phase: 'downloading', loadedBytes: 50, totalBytes: 100 });
  });

  it.each(REASONS)('fails with "%s", releases the disk, and can be retried', async (reason) => {
    const options: FakeVmOptions = { fail: reason };
    const { vm, calls } = recorded(options);
    await vm.start();
    expect(vm.getState()).toMatchObject({ phase: 'failed', reason });
    await vm.stop();
    expect(calls.filter((c) => c === 'lock')).toHaveLength(calls.filter((c) => c === 'unlock').length);

    delete options.fail;
    await vm.retry();
    expect(vm.getState().phase).toBe('ready');
  });

  it('turns an unexpected error into "vm-error"', async () => {
    const vm = createVm({ ...createFakeHost(), boot: async () => Promise.reject(new Error('boom')) });
    await vm.start();
    expect(vm.getState()).toEqual({ phase: 'failed', reason: 'vm-error', message: 'boom' });
  });

  it('leaves the disk alone when another tab has it', async () => {
    const { vm, calls } = recorded({ fail: 'disk-in-use' });
    await vm.start();
    await expect(vm.deleteDisk()).rejects.toMatchObject({ reason: 'disk-in-use' });
    expect(calls).not.toContain('boot');
    expect(calls).not.toContain('delete');
  });

  it('boots once however often start is called', async () => {
    const { vm, calls } = recorded();
    await Promise.all([vm.start(), vm.start()]);
    await vm.start();
    expect(calls.filter((c) => c === 'boot')).toHaveLength(1);
  });

  it('saves what a command did before run resolves, and before stopping', async () => {
    const { vm, calls } = recorded();
    await vm.start();
    await vm.run('touch a');
    expect(calls.slice(-2)).toEqual(['exec touch a', 'sync']);
    await vm.stop();
    expect(calls.slice(-3)).toEqual(['sync', 'stop', 'unlock']);
  });

  it('can be stopped while starting', async () => {
    const { vm, calls } = recorded();
    const started = vm.start();
    await vm.stop();
    await started;
    expect(vm.getState().phase).toBe('idle');
    expect(calls).not.toContain('boot');
    await vm.start();
    expect(vm.getState().phase).toBe('ready');
  });

  it('stops a VM that finishes booting after stop()', async () => {
    const { host, calls } = recorded();
    let go: () => void = () => {};
    const gate = new Promise<void>((resolve) => (go = resolve));
    const vm = createVm({ ...host, boot: async (o) => (await gate, host.boot(o)) });
    const started = vm.start();
    await vi.waitFor(() => expect(vm.getState().phase).toBe('downloading'));
    const stopped = vm.stop();
    go();
    await Promise.all([started, stopped]);
    expect(vm.getState().phase).toBe('idle');
    expect(calls.slice(-2)).toEqual(['stop', 'unlock']);
  });

  it('fails when the running VM dies, and stops it', async () => {
    const { vm, calls, boot } = recorded();
    await vm.start();
    boot().onFatal(new VmError('not-enough-storage', 'full'));
    expect(vm.getState()).toEqual({ phase: 'failed', reason: 'not-enough-storage', message: 'full' });
    await vm.stop();
    expect(calls).toContain('stop');
    expect(calls).toContain('unlock');
  });

  it('deletes the disk with the VM stopped and the lock held', async () => {
    const { vm, calls } = recorded();
    await vm.start();
    await vm.deleteDisk();
    expect(vm.getState().phase).toBe('idle');
    expect(calls.slice(-6)).toEqual(['sync', 'stop', 'unlock', 'lock', 'delete', 'unlock']);
  });

  it('runs commands and fetches only while ready', async () => {
    const vm = createFakeVm({ run: (command) => ({ stdout: command }), fetch: (port, path) => new Response(`${port}${path}`) });
    await expect(vm.run('ls')).rejects.toThrow('not running');
    await expect(vm.openShell()).rejects.toThrow('not running');
    await expect(vm.fetch(8080)).rejects.toThrow('not running');
    await vm.start();
    expect(await vm.run('ls')).toMatchObject({ stdout: 'ls', exitCode: 0 });
    expect(await (await vm.fetch(8080)).text()).toBe('8080/');
    await expect(vm.openShell()).resolves.toBeDefined();
  });
});
