import { ensureImage, findLeftovers, portHolders, removeLeftovers, selectByToken } from './cleanup';
import { createFakeVm, type FakeVmOptions } from './fake';
import { queueStarter } from './starter';

const TOKEN = 'tfx-old01';

async function started(run: FakeVmOptions['run']) {
  const vm = createFakeVm({ ...(run && { run }) });
  await vm.start();
  return vm;
}

describe('issue 23: what New attempt offers to remove', () => {
  it('selects only names that contain the full old token', () => {
    const names = ['web-tfx-old01', 'count-tfx-old01-alpha', 'web-tfx-new01', 'web-tfx-old02', 'web-tfx-old0', 'web-old01', 'web', 'bridge', 'tfx-'];
    expect(selectByToken(names, TOKEN)).toEqual(['web-tfx-old01', 'count-tfx-old01-alpha']);
  });

  it.each(['', 'tfx-', 'tfx-old0', 'tfx-old012', 'tfx-OLD01', 'web', 'tfx-old0*', ' tfx-old01'])('refuses the token %j', (token) => {
    expect(() => selectByToken(['web-tfx-old01', 'web'], token)).toThrow('Invalid token');
  });

  it('runs no command for an invalid token', async () => {
    const commands: string[] = [];
    const vm = await started((command) => (commands.push(command), {}));
    await expect(findLeftovers(vm, [TOKEN, 'tfx-'])).rejects.toThrow('Invalid token');
    expect(commands).toEqual([]);
  });

  it('lists containers and networks, and removes just those, containers first', async () => {
    const commands: string[] = [];
    const vm = await started((command) => {
      commands.push(command);
      if (command.startsWith('docker ps -a')) return { stdout: `web-${TOKEN}\nweb-tfx-other\nmine\n` };
      if (command.startsWith('docker network ls')) return { stdout: `bridge\nhost\nshared-${TOKEN}\nnet-tfx-other\n` };
      return {};
    });
    const found = await findLeftovers(vm, [TOKEN]);
    expect(found).toEqual({ containers: [`web-${TOKEN}`], networks: [`shared-${TOKEN}`] });
    commands.length = 0;
    await removeLeftovers(vm, found);
    expect(commands).toEqual([`docker rm -f -- 'web-${TOKEN}'`, `docker network rm 'shared-${TOKEN}'`]);
    commands.length = 0;
    await removeLeftovers(vm, { containers: [], networks: [] });
    expect(commands).toEqual([]);
  });

  it('says why when Docker fails', async () => {
    const vm = await started(() => ({ exitCode: 1, stderr: 'Cannot connect\n' }));
    await expect(findLeftovers(vm, [TOKEN])).rejects.toThrow('Cannot connect');
    await expect(ensureImage(vm)).rejects.toThrow('Cannot connect');
  });

  it('names each container that holds a needed port once', async () => {
    const vm = await started((command) => (command.includes('publish=8080') ? { stdout: 'web\n' } : command.includes('publish=8081') ? { stdout: 'web\nblue\n' } : {}));
    expect(await portHolders(vm, [8080, 8081])).toEqual([
      { name: 'web', port: 8080 },
      { name: 'web', port: 8081 },
      { name: 'blue', port: 8081 },
    ]);
  });
});

describe('issue 23: writing the starter files twice at once', () => {
  it('writes the folder once: the second waits and finds it ready', async () => {
    let owner = '';
    const commands: string[] = [];
    const vm = await started((command) => {
      commands.push(command);
      const mark = /^echo (\S+) > /.exec(command);
      if (mark?.[1]) owner = mark[1];
      return command.startsWith('set -eu') ? { stdout: owner ? 'keep\n' : 'new\n' } : {};
    });
    const starter = { exerciseId: 'E3.1', token: TOKEN, files: [{ path: 'main.tf', content: 'x' }] };
    await Promise.all([queueStarter(vm, starter), queueStarter(vm, starter)]);
    expect(commands.map((c) => c.split(' ')[0])).toEqual(['set', 'mkdir', 'echo', 'set']);
  });
});
