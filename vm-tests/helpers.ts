import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import type { Exercise } from '../src/content/types';
import { runChecks } from '../src/engine/checks';
import { applyToken } from '../src/engine/token';

const root = join(import.meta.dirname, '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
export const TOKEN = 'tfx-vm001';
export const DIR = '/home/user/tf-practice/E3.1';

const catalogue = () => JSON.parse(read('e2e/.generated/catalogue.json')) as Exercise[];

/** The E3.1 Docker paste checks, by step id. */
function pasteChecks(id: string, output: string) {
  const step = catalogue().find((e) => e.id === 'E3.1')?.variants.docker?.steps.find((s) => s.kind === 'paste' && s.id === id);
  if (step?.kind !== 'paste') throw new Error(`no paste step ${id}`);
  return runChecks(output, step.checks, { token: TOKEN, format: step.format });
}

export function expectPass(id: string, output: string) {
  for (const result of pasteChecks(id, output)) expect(result.status, `${id}: ${result.message}\n${output}`).toBe('pass');
}

/** Runs a command in the VM, expects exit 0, and records how long it took. */
export async function run(page: Page, times: Record<string, number>, name: string, command: string, input?: string, cwd: string | undefined = DIR) {
  const r = await page.evaluate(
    ({ command, input, cwd }) => window.vmLab?.run(command, { ...(cwd && { cwd }), ...(input !== undefined && { input }) }),
    { command, input, cwd },
  );
  if (!r) throw new Error('no VM on this page');
  times[name] = Math.round(r.ms);
  console.log(`${name}: ${(r.ms / 1000).toFixed(1)} s`);
  expect(r.exitCode, `${command}\n${r.stdout}\n${r.stderr}`).toBe(0);
  return r.stdout;
}

/** Clicks Start (or Retry) and waits for the VM. Returns the time it took. */
export async function startVm(page: Page): Promise<number> {
  const clicked = Date.now();
  await page.getByRole('button', { name: /^(Start|Retry)$/ }).click();
  await expect(page.getByRole('status')).toHaveText(/^Ready|^Failed/, { timeout: 240_000 });
  await expect(page.getByRole('status'), (await page.getByRole('alert').allTextContents()).join()).toHaveText(/^Ready/);
  const ms = Date.now() - clicked;
  console.log(await page.getByRole('status').textContent());
  return ms;
}

/** The E3.1 starter files with the solution, for TOKEN. */
export async function writeE31(page: Page, times: Record<string, number>) {
  await run(page, times, 'mkdir', `mkdir -p ${DIR}`, undefined, '');
  const files: Record<string, string> = {
    'terraform.tf': read('starter/E3.1/docker/terraform.tf'),
    'main.tf': `${read('starter/E3.1/docker/main.tf')}\n${read('fixtures/E3.1/docker/solution/container.tf')}`,
  };
  for (const [name, content] of Object.entries(files)) {
    await run(page, times, `write ${name}`, `cat > ${name}`, applyToken(content, TOKEN));
  }
}
