/** The scripts that write the starter files into the browser VM, run by a real bash. */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { vmMarkCommand, vmPrepareScript, vmWriteCommand } from '../src/lib/shell';
import { writeStarter } from '../src/vm/starter';
import type { PracticeVm } from '../src/vm/types';

describe('issue 21: starter files in the browser VM', () => {
  let home: string;
  beforeEach(() => (home = mkdtempSync(join(tmpdir(), 'vmhome-'))));
  afterEach(() => rmSync(home, { recursive: true, force: true }));

  const bash = (command: string, input = '') => {
    const r = spawnSync('bash', ['-c', command], { input, encoding: 'utf8' });
    return { stdout: r.stdout, stderr: r.stderr, exitCode: r.status, signal: null, ms: 0 };
  };
  /** writeStarter() over this machine's bash, with `home` in place of the VM's. */
  const vm = { run: async (command: string, options?: { input?: string }) => bash(command.replaceAll('/home/user', home), options?.input) } as unknown as PracticeVm;
  const write = (token: string) => writeStarter(vm, { exerciseId: 'E3.1', token, files: [{ path: 'main.tf', content: `# ${token}\n` }] });
  const read = (path: string) => readFileSync(join(home, 'tf-practice', path), 'utf8');

  it('writes the files and the token, then leaves the learner’s edits alone', async () => {
    await write('tfx-aaaaa');
    expect(read('E3.1/main.tf')).toBe('# tfx-aaaaa\n');
    expect(read('E3.1/.tf-practice-token')).toBe('tfx-aaaaa\n');

    writeFileSync(join(home, 'tf-practice/E3.1/main.tf'), 'edited');
    await write('tfx-aaaaa');
    expect(read('E3.1/main.tf')).toBe('edited');
    expect(existsSync(join(home, 'tf-practice/.previous'))).toBe(false);
  });

  it('moves another token’s folder aside, never over an earlier one', async () => {
    for (const [token, state] of [['tfx-aaaaa', 'first'], ['tfx-bbbbb', 'second'], ['tfx-aaaaa', 'third']] as const) {
      await write(token);
      writeFileSync(join(home, 'tf-practice/E3.1/terraform.tfstate'), state);
    }
    await write('tfx-ccccc');
    expect(read('.previous/E3.1-tfx-aaaaa/terraform.tfstate')).toBe('first');
    expect(read('.previous/E3.1-tfx-bbbbb/terraform.tfstate')).toBe('second');
    expect(read('.previous/E3.1-tfx-aaaaa-2/terraform.tfstate')).toBe('third');
    expect(read('E3.1/main.tf')).toBe('# tfx-ccccc\n');
  });

  it('keeps a folder without a usable token file, and reuses an empty one', async () => {
    mkdirSync(join(home, 'tf-practice/E3.1'), { recursive: true });
    await write('tfx-aaaaa');
    expect(existsSync(join(home, 'tf-practice/.previous'))).toBe(false);

    writeFileSync(join(home, 'tf-practice/E3.1/.tf-practice-token'), '../../x\n');
    await write('tfx-bbbbb');
    expect(read('.previous/E3.1-unknown/main.tf')).toBe('# tfx-aaaaa\n');
  });

  it('accepts only safe ids, tokens and paths', async () => {
    expect(() => vmPrepareScript('E3.1; rm -rf ~', 'tfx-aaaaa')).toThrow('Unsafe');
    expect(() => vmPrepareScript('..', 'tfx-aaaaa')).toThrow('Unsafe');
    expect(() => vmMarkCommand('E3.1', '$(id)')).toThrow('Unsafe');
    for (const path of ['../x', '/etc/passwd', 'a b', 'a/../b', '-rf', '', 'a//b', '.tf-practice-token', 'x;id']) {
      expect(() => vmWriteCommand('E3.1', path), path).toThrow('Unsafe');
    }
    await expect(writeStarter(vm, { exerciseId: 'E3.1', token: 'tfx-aaaaa', files: [{ path: '../x', content: '' }] })).rejects.toThrow('Unsafe');
    expect(existsSync(join(home, 'tf-practice'))).toBe(false);
    expect(vmWriteCommand('E3.1', 'modules/web/main.tf')).toBe('mkdir -p /home/user/tf-practice/E3.1/modules/web && cat > /home/user/tf-practice/E3.1/modules/web/main.tf');
  });
});
