import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test as base, type Page } from '@playwright/test';
import type { Exercise } from '../src/content/types';
import { runChecks } from '../src/engine/checks';
import { applyToken } from '../src/engine/token';
import { vmFolder, vmMarkCommand, vmPrepareScript, vmWriteCommand } from '../src/lib/shell';
import { RECIPES, runCommand } from './recipes';

/**
 * Every Docker exercise the browser VM is offered on, one after another on the
 * same disk. One alone: npm run test:vm -- -g "exercise E4.2"
 */
const root = join(import.meta.dirname, '..');
const PAGE_COLS = 99;
const read = (path: string) => readFileSync(join(root, path), 'utf8');

async function startVm(page: Page) {
  await page.getByRole('button', { name: /^(Start|Retry)$/ }).click();
  await expect(page.getByRole('status')).toHaveText(/^Ready|^Failed/, { timeout: 240_000 });
  await expect(page.getByRole('status'), (await page.getByRole('alert').allTextContents()).join()).toHaveText(/^Ready/);
}

/** One VM for all of them, unless a test failed: then the next gets a new one. */
const test = base.extend<object, { lab: Page }>({
  lab: [
    async ({ browser }, use, info) => {
      const context = await browser.newContext({ baseURL: info.project.use.baseURL });
      const page = await context.newPage();
      await page.goto('/vm-lab.html');
      await startVm(page);
      await use(page);
      await context.close();
    },
    { scope: 'worker', timeout: 300_000 },
  ],
});

test.skip(({ browserName }) => browserName !== 'chromium', 'the other browsers are checked with E3.1 (docs/DECISIONS.md)');

for (const [index, [id, recipe]] of Object.entries(RECIPES).entries()) {
  test(`exercise ${id} runs in the browser VM`, async ({ lab: page }) => {
    const catalogue = JSON.parse(read('e2e/.generated/catalogue.json')) as Exercise[];
    const variant = catalogue.find((e) => e.id === id)?.variants.docker;
    if (!variant?.vm) throw new Error(`${id} is not marked as supported`);
    const token = `tfx-vm${String(index).padStart(3, '0')}`;
    const dir = vmFolder(id);
    const times: { command: string; ms: number }[] = [];

    let pasting: string | undefined;
    const run = async (command: string, options: { cwd?: string; input?: string } = { cwd: dir }) => {
      const result = await page.evaluate(({ command, options }) => window.vmLab?.run(command, options), { command, options });
      if (!result) throw new Error('the VM is not running');
      const shown = command.startsWith('script ') ? (pasting ?? command) : command;
      times.push({ command: shown, ms: result.ms });
      console.log(`${id} ${(result.ms / 1000).toFixed(1)} s  ${shown.slice(0, 90)}`);
      return result;
    };
    const succeeded = (command: string, result: Awaited<ReturnType<typeof run>>) => {
      expect(result.exitCode, `${command}\n${result.stdout}\n${result.stderr}`).toBe(0);
      return result.stdout;
    };
    const ok = async (command: string, options?: { cwd?: string; input?: string }) => succeeded(command, await run(command, options));
    const writeFile = (path: string, content: string) => ok(vmWriteCommand(id, path), { input: content });

    await ok(vmPrepareScript(id, token), {});
    for (const file of variant.starterFiles ?? []) await writeFile(file.path, applyToken(file.content, token));
    await ok(vmMarkCommand(id, token), {});

    const pasted: string[] = [];
    for (const action of recipe(token)) {
      if ('sh' in action) succeeded(action.sh, await runCommand((command) => run(command), action));
      else if ('write' in action) await writeFile(action.write, applyToken(read(action.from), token));
      else if ('append' in action) await ok(`cat >> ${action.append}`, { cwd: dir, input: `\n${applyToken(read(action.from), token)}` });
      else if ('http' in action) {
        expect(variant.vm.previewPorts, 'preview ports').toContain(action.http);
        const body = await page.evaluate(async (port) => (await window.vmLab?.fetch(port))?.text(), action.http);
        expect(body).toContain('Welcome to nginx!');
      } else if ('reload' in action) {
        await page.reload();
        await startVm(page);
        expect(await ok('terraform plan -no-color')).toContain('No changes.');
      } else {
        const step = variant.steps.find((s) => s.kind === 'paste' && s.id === action.paste);
        if (step?.kind !== 'paste') throw new Error(`no paste step ${action.paste}`);
        // The page's command, in a terminal as wide as the page's is in a 1280 px window:
        // Terraform wraps to the terminal. Some are meant to fail.
        const command = applyToken(step.command, token);
        pasting = command;
        await ok('cat > /tmp/paste.sh', { input: `stty cols ${PAGE_COLS} rows 24\n${action.env ? `export ${action.env}\n` : ''}${command}\n` });
        const { stdout, stderr } = await run(`script -qec 'bash /tmp/paste.sh' /dev/null`);
        const output = stdout + stderr;
        for (const result of runChecks(output, step.checks, { token, format: step.format })) {
          expect(result.status, `${action.paste}: ${result.message}\n${output}`).toBe('pass');
        }
        pasted.push(action.paste);
      }
    }
    expect(pasted, 'every paste step, in order').toEqual(variant.steps.flatMap((s) => (s.kind === 'paste' ? [s.id] : [])));

    // Cleaned up: nothing left to get in the next exercise's way.
    expect(await ok(`docker ps -a --format '{{.Names}}'`)).toBe('');
    expect((await ok(`docker network ls --format '{{.Name}}'`)).trim().split('\n').sort()).toEqual(['bridge', 'host', 'none']);
    const slowest = times.reduce((a, b) => (b.ms > a.ms ? b : a));
    console.log(`RESULT ${id} passed; slowest: ${slowest.command.slice(0, 90)} (${(slowest.ms / 1000).toFixed(1)} s)`);
  });
}
