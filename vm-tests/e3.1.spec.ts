import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type { Exercise } from '../src/content/types';
import { runChecks } from '../src/engine/checks';
import { applyToken } from '../src/engine/token';

const root = join(import.meta.dirname, '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const TOKEN = 'tfx-vm001';
const DIR = '/home/user/tf-practice/E3.1';

const catalogue = () => JSON.parse(read('e2e/.generated/catalogue.json')) as Exercise[];

/** The E3.1 Docker paste checks, by step id. */
function pasteChecks(id: string, output: string) {
  const step = catalogue().find((e) => e.id === 'E3.1')?.variants.docker?.steps.find((s) => s.kind === 'paste' && s.id === id);
  if (step?.kind !== 'paste') throw new Error(`no paste step ${id}`);
  return runChecks(output, step.checks, { token: TOKEN, format: step.format });
}

/** Runs a command in the VM, expects exit 0, and records how long it took. */
async function run(page: Page, times: Record<string, number>, name: string, command: string, input?: string) {
  const r = await page.evaluate(
    ({ command, input, cwd }) => window.vmLab?.run(command, { cwd, ...(input !== undefined && { input }) }),
    { command, input, cwd: DIR },
  );
  if (!r) throw new Error('the VM is not running');
  times[name] = Math.round(r.ms);
  console.log(`${name}: ${(r.ms / 1000).toFixed(1)} s`);
  expect(r.exitCode, `${command}\n${r.stdout}\n${r.stderr}`).toBe(0);
  return r.stdout;
}

function expectPass(id: string, output: string) {
  for (const result of pasteChecks(id, output)) expect(result.status, `${id}: ${result.message}\n${output}`).toBe('pass');
}

test('E3.1 (Docker) runs in the browser VM', async ({ page, context, baseURL, request }) => {
  const origin = new URL(baseURL ?? '').origin;
  const requests: string[] = [];
  const problems: string[] = [];
  let downloaded = 0;
  context.on('request', (r) => requests.push(r.url()));
  context.on('response', (r) => {
    // Not the HEAD that asks whether the image is there.
    if (r.request().method() === 'GET' && new URL(r.url()).pathname.startsWith('/vm/')) downloaded += Number(r.headers()['content-length'] ?? 0);
  });
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  const forVm = () => requests.filter((u) => /\/vm\/|unkernel/.test(new URL(u).pathname));

  await page.goto('/vm-lab.html');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  await page.waitForLoadState('networkidle');
  expect(forVm(), 'nothing for the VM before Start').toEqual([]);
  expect(requests.filter((u) => u.endsWith('.wasm'))).toEqual([]);

  await page.evaluate(() => {
    const vm = window.vmLab;
    vm?.subscribe(() => {
      const state = vm.getState();
      if (state.phase === 'downloading') document.body.dataset.downloaded = String(Math.max(state.loadedBytes, Number(document.body.dataset.downloaded ?? 0)));
    });
  });
  const clicked = Date.now();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('status')).toHaveText(/^Ready|^Failed/, { timeout: 240_000 });
  await expect(page.getByRole('status'), (await page.getByRole('alert').allTextContents()).join()).toHaveText(/^Ready/);
  const times: Record<string, number> = { 'Start to docker ps': Date.now() - clicked };
  console.log(await page.getByRole('status').textContent());
  expect(Number(await page.locator('body').getAttribute('data-downloaded')), 'download progress').toBeGreaterThan(1_000_000);
  expect(times['Start to docker ps']).toBeLessThan(180_000);

  // Through the page's own command box too.
  await page.getByLabel('Command').fill('docker ps && id -un');
  await page.getByRole('button', { name: 'Run' }).click();
  await expect(page.getByRole('log')).toContainText(/CONTAINER ID[\s\S]*user\n\[exit 0/, { timeout: 60_000 });

  await page.evaluate((dir) => window.vmLab?.run(`mkdir -p ${dir}`), DIR);
  const files: Record<string, string> = {
    'terraform.tf': read('starter/E3.1/docker/terraform.tf'),
    'main.tf': `${read('starter/E3.1/docker/main.tf')}\n${read('fixtures/E3.1/docker/solution/container.tf')}`,
  };
  for (const [name, content] of Object.entries(files)) {
    await run(page, times, `write ${name}`, `cat > ${name}`, applyToken(content, TOKEN));
  }

  expect(await run(page, times, 'terraform version', 'terraform version')).toContain('Terraform v1.12.2');
  await run(page, times, 'which editors', 'command -v nano vi');
  await run(page, times, 'terraform init', 'terraform init -no-color');
  const plan = await run(page, times, 'terraform plan', 'terraform plan -no-color');
  expectPass('plan', plan);
  expect(times['terraform plan']).toBeLessThan(60_000);
  await run(page, times, 'terraform apply', 'terraform apply -auto-approve -no-color');
  expectPass('show', await run(page, times, 'terraform show', 'terraform show -json'));

  const nginx = await page.evaluate(async () => {
    const res = await window.vmLab?.fetch(8080);
    return { status: res?.status, body: (await res?.text()) ?? '' };
  });
  expect(nginx.status).toBe(200);
  expect(nginx.body).toContain('Welcome to nginx!');

  expectPass('destroy', await run(page, times, 'terraform destroy', 'terraform destroy -auto-approve -no-color'));
  expect(await run(page, times, 'docker images', 'docker images -q')).toBe('');
  expect(await run(page, times, 'second apply', 'terraform apply -auto-approve -no-color')).toContain('Apply complete! Resources: 2 added');
  await run(page, times, 'second destroy', 'terraform destroy -auto-approve -no-color');

  const vmBytes = downloaded;
  const memory = await run(page, times, 'free', 'free -m; df -m /var/lib/docker /tmp');
  const manifest = (await (await request.get('/vm/manifest.json')).json()) as { rootfs: { name: string; size: number }; licenses: string };
  const range = await request.get(`/vm/${manifest.rootfs.name}`, { headers: { Range: 'bytes=0-1023' } });
  expect(range.status()).toBe(206);
  expect((await range.body()).length).toBe(1024);
  expect((await request.get(`/vm/${manifest.licenses}`)).status()).toBe(200);

  expect(requests.filter((u) => !u.startsWith('blob:') && new URL(u).origin !== origin)).toEqual([]);
  expect(problems).toEqual([]);
  console.log(memory);
  console.log(JSON.stringify({ times, rootfsBytes: manifest.rootfs.size, downloadedFromVm: vmBytes }, null, 2));
});
