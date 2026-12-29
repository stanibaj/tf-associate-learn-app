import { RECIPES, runCommand } from '../vm-tests/recipes';

// From the CI run where E4.3 failed.
const CONFLICT =
  'Error: Unable to create container: Error response from daemon: Conflict. The container name "/count-tfx-vm004-c" is already in use by container "3463b0668fcc". You have to remove (or rename) that container to be able to reuse that name.';

const results = (...list: string[]) => {
  const run = vi.fn<(command: string) => Promise<{ exitCode: number; stdout: string; stderr: string }>>();
  for (const stderr of list) run.mockResolvedValueOnce({ exitCode: stderr ? 1 : 0, stdout: '', stderr });
  return run;
};

// The apply after "b" leaves count_names is the one right after the plan-count paste.
const actions = RECIPES['E4.3']?.('tfx-vm004') ?? [];
const apply = actions[actions.findIndex((a) => 'paste' in a && a.paste === 'plan-count') + 1] as { sh: string; again?: RegExp };

describe("issue 24: E4.3's apply that reuses a container name", () => {
  it('is run once more when the old container is still being removed', async () => {
    const run = results(CONFLICT, '');
    expect((await runCommand(run, apply)).exitCode).toBe(0);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('is run at most twice', async () => {
    const run = results(CONFLICT, CONFLICT);
    expect((await runCommand(run, apply)).exitCode).toBe(1);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('is not run again for any other error', async () => {
    const run = results('Error: Unable to create container: no space left on device');
    expect((await runCommand(run, apply)).exitCode).toBe(1);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
