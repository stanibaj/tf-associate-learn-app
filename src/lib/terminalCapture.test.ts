import { spawn } from 'node:child_process';
import { createCapture, promptCommand, type CaptureState, type FinishedCommand } from './terminalCapture';

const mark = (body: string) => `\x1b]133;${body}\x07`;
const prompt = `${mark('A')}user@practice:~$ ${mark('B')}`;
const started = (command: string) => mark(`C;${Buffer.from(`    7  ${command}\n`).toString('base64')}`);

/** Feeds the stream in chunks of `size` bytes, as a PTY may cut it anywhere. */
function capture(stream: string, { size = Infinity, limit }: { size?: number; limit?: number } = {}): CaptureState {
  const c = createCapture(() => {}, limit);
  const bytes = new TextEncoder().encode(stream);
  for (let i = 0; i < bytes.length; i += size) c.push(bytes.subarray(i, i + Math.min(size, bytes.length)));
  return c.getState();
}

const session = (command: string, output: string, status = 0) => `${prompt}${command}\r\n${started(command)}${output}${mark(`D;${status}`)}${prompt}`;
const finished = (command: string, output: string, exitCode = 0): FinishedCommand => ({ command, output, exitCode, truncated: false });

describe('issue 22: the output of the last command', () => {
  it('is what came between the marks, without prompt or command, with \\n line ends', () => {
    const state = capture(session('terraform version', 'Terraform v1.12.2\r\non linux_arm64\r\n'));
    expect(state).toEqual({ shell: 'prompt', last: finished('terraform version', 'Terraform v1.12.2\non linux_arm64\n') });
  });

  it('is there only once the prompt is, so a command can be inserted at once', () => {
    expect(capture(`${prompt}a\r\n${started('a')}x\r\n${mark('D;0')}`)).toEqual({ shell: 'prompt', last: finished('a', 'x\n') });
  });

  it('survives chunks cut inside marks and characters', () => {
    const stream = session('cat x', 'é — ✓\r\n');
    for (const size of [1, 2, 3, 7]) expect(capture(stream, { size }).last).toEqual(finished('cat x', 'é — ✓\n'));
  });

  it('has no colour codes', () => {
    const output = '\x1b[0m\x1b[1mPlan:\x1b[0m \x1b[32m2\x1b[39m to add\x1b(B\r\n\x1b]0;title\x07';
    expect(capture(session('terraform plan', output), { size: 3 }).last?.output).toBe('Plan: 2 to add\n');
  });

  it('keeps a line longer than the terminal is wide in one piece', () => {
    const json = `{"a":"${'x'.repeat(100_000)}"}`;
    expect(capture(session('terraform show -json', `${json}\r\n`), { size: 4096 }).last?.output).toBe(`${json}\n`);
  });

  it('includes a question and the typed answer', () => {
    const output = 'Do you want to perform these actions?\r\n  Enter a value: yes\r\n\r\nApply complete!\r\n';
    expect(capture(session('terraform apply', output)).last?.output).toBe(output.replaceAll('\r\n', '\n'));
  });

  it('records a failing command, no output and Ctrl+C', () => {
    expect(capture(session('false', '', 1)).last).toEqual(finished('false', '', 1));
    expect(capture(session('true', '')).last).toEqual(finished('true', ''));
    expect(capture(session('sleep 9', '^C\r\n', 130)).last).toEqual(finished('sleep 9', '^C\n', 130));
  });

  it('drops output above the limit, and says so', () => {
    const state = capture(session('yes', 'y\r\n'.repeat(100)), { size: 16, limit: 100 });
    expect(state.last).toEqual({ command: 'yes', output: '', exitCode: 0, truncated: true });
    // The next command is captured again.
    expect(capture(session('yes', 'y\r\n'.repeat(100)) + session('echo a', 'a\r\n'), { limit: 100 }).last).toEqual(finished('echo a', 'a\n'));
  });

  it('keeps the earlier output while a command runs, or when nothing was run', () => {
    const state = capture(`${session('echo a', 'a\r\n')}sleep 9\r\n${started('sleep 9')}partial`);
    expect(state).toEqual({ shell: 'running', last: finished('echo a', 'a\n') });
    // Enter on an empty line, or Ctrl+C at the prompt: no C mark.
    expect(capture(`${session('echo a', 'a\r\n')}\r\n${mark('D;130')}${prompt}`).last).toEqual(finished('echo a', 'a\n'));
    expect(capture(`motd\r\n${mark('D;0')}${prompt}`)).toEqual({ shell: 'prompt' });
  });
});

/** The integration in a real bash on a real PTY (util-linux `script`), as in the VM. */
describe.runIf(process.platform === 'linux')('issue 22: the shell integration in bash', () => {
  it('marks commands, questions, failures and Ctrl+C', async () => {
    const child = spawn('script', ['-qfec', 'stty cols 40; exec bash --norc --noprofile -i', '/dev/null'], {
      env: { PATH: process.env.PATH, TERM: 'xterm', HISTFILE: '/dev/null', HISTCONTROL: 'ignoreboth', PROMPT_COMMAND: promptCommand('echo saving') },
    });
    const done: FinishedCommand[] = [];
    let raw = '';
    let prompts = 0;
    const c = createCapture((state) => {
      if (state.last && state.last !== done.at(-1)) done.push(state.last);
      if (state.shell === 'prompt') prompts++;
    });
    child.stdout.on('data', (bytes: Buffer) => {
      raw += bytes.toString();
      c.push(bytes);
    });
    const until = (test: () => boolean) => vi.waitFor(() => expect(test(), raw).toBe(true), { timeout: 10_000, interval: 10 });
    const run = async (line: string) => {
      const before = prompts;
      child.stdin.write(`${line}\r`);
      await until(() => prompts > before);
      return done.at(-1);
    };

    try {
      await until(() => prompts === 1);
      expect(await run('printf "\\033[31mred\\033[0m\\n"')).toEqual(finished('printf "\\033[31mred\\033[0m\\n"', 'red\n'));
      // A leading space would keep it out of history without our HISTCONTROL.
      expect((await run(" printf '%0100d\\n' 0"))?.output).toBe(`${'0'.repeat(100)}\n`);
      expect(await run('false')).toEqual(finished('false', '', 1));
      expect(await run('false')).toEqual(finished('false', '', 1));

      child.stdin.write('read -p "Enter a value: " a; echo "got $a"\r');
      await until(() => raw.includes('Enter a value: ') && c.getState().shell === 'running');
      expect((await run('yes'))?.output).toBe('Enter a value: yes\ngot yes\n');

      child.stdin.write('echo begin; sleep 30\r');
      await until(() => /begin\r\n/.test(raw.slice(raw.lastIndexOf('sleep 30'))));
      const before = prompts;
      child.stdin.write('\x03');
      await until(() => prompts > before);
      expect(done.at(-1)).toMatchObject({ command: 'echo begin; sleep 30', exitCode: 130 });
      expect(done.at(-1)?.output).toContain('begin\n');
    } finally {
      child.kill('SIGKILL');
    }
  }, 30_000);
});
