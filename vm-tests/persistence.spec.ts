import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, expect, test, type BrowserContext, type Page, type Route } from '@playwright/test';
import { applyToken } from '../src/engine/token';

const root = join(import.meta.dirname, '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const TOKEN = 'tfx-vm001';
const DIR = '/home/user/tf-practice/E3.1';

/** Runs a command in the VM, expects exit 0, and records how long it took. */
async function run(page: Page, times: Record<string, number>, name: string, command: string, input?: string, cwd: string | undefined = DIR) {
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
async function startVm(page: Page): Promise<number> {
  const clicked = Date.now();
  await page.getByRole('button', { name: /^(Start|Retry)$/ }).click();
  await expect(page.getByRole('status')).toHaveText(/^Ready|^Failed/, { timeout: 240_000 });
  await expect(page.getByRole('status'), (await page.getByRole('alert').allTextContents()).join()).toHaveText(/^Ready/);
  const ms = Date.now() - clicked;
  console.log(await page.getByRole('status').textContent());
  return ms;
}

/** The E3.1 starter files with the solution, for TOKEN. */
async function writeE31(page: Page, times: Record<string, number>) {
  await run(page, times, 'mkdir', `mkdir -p ${DIR}`, undefined, '');
  const files: Record<string, string> = {
    'terraform.tf': read('starter/E3.1/docker/terraform.tf'),
    'main.tf': `${read('starter/E3.1/docker/main.tf')}\n${read('fixtures/E3.1/docker/solution/container.tf')}`,
  };
  for (const [name, content] of Object.entries(files)) {
    await run(page, times, `write ${name}`, `cat > ${name}`, applyToken(content, TOKEN));
  }
}

const times: Record<string, number> = {};
const WEB = `web-${TOKEN}`;

const sh = (page: Page, command: string) => run(page, times, command, command, undefined, '');
const tf = (page: Page, command: string) => run(page, times, command, command, undefined, DIR);
const running = async (page: Page) => (await sh(page, "docker ps --format '{{.Names}}' | sort")).split('\n').filter(Boolean);
const all = async (page: Page) => (await sh(page, "docker ps -a --format '{{.Names}}' | sort")).split('\n').filter(Boolean);
const state = (page: Page) => page.evaluate(() => window.vmLab?.getState());

async function open(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  await page.goto('/vm-lab.html');
  return page;
}

async function reload(page: Page, name: string) {
  await page.reload();
  times[name] = await startVm(page);
}

/** What the learner left is there, and Terraform sees no difference. */
async function expectAsLeft(page: Page) {
  expect(await sh(page, `ls ${DIR}`)).toContain('terraform.tfstate');
  expect(await running(page)).toEqual([WEB]);
  expect(await tf(page, 'terraform plan -no-color')).toContain('No changes.');
  const nginx = await page.evaluate(async () => (await window.vmLab?.fetch(8080))?.text());
  expect(nginx).toContain('Welcome to nginx!');
}

/** Types a command in an interactive shell, then closes the tab the moment the prompt is back. */
async function typeAndClose(page: Page, command: string) {
  await page.evaluate(
    async ({ command, cwd }) => {
      const shell = await window.vmLab?.openShell({ cwd, cols: 200 });
      let text = '';
      const decoder = new TextDecoder();
      await new Promise<void>((resolve) => {
        let sent = false;
        shell?.onData((bytes) => {
          text += decoder.decode(bytes, { stream: true });
          if (!sent && text.includes('$ ')) {
            sent = true;
            text = '';
            shell.write(`${command}\n`);
          } else if (sent && /\n[^\n]*\$ $/.test(text)) resolve();
        });
      });
    },
    { command, cwd: DIR },
  );
  await page.close();
}

test('files, state and containers survive; one tab owns the disk', async ({ context }) => {
  const problems: string[] = [];
  context.on('page', (p) => p.on('pageerror', (e) => problems.push(e.message)));
  let page = await open(context);

  await test.step('apply E3.1', async () => {
    times['start, new disk'] = await startVm(page);
    await writeE31(page, times);
    await tf(page, 'terraform init -no-color');
    await tf(page, 'terraform apply -auto-approve -no-color');
    const usage = await page.evaluate(async () => (await navigator.storage.estimate()).usage);
    console.log(`storage used after one E3.1 run: ${((usage ?? 0) / 1048576).toFixed(0)} MiB`);
    console.log(await sh(page, 'df -m /var/lib/docker'));
  });

  await test.step('reload', async () => {
    await reload(page, 'start, existing disk, after reload');
    await expectAsLeft(page);
  });

  await test.step('close the tab without stopping, straight after commands', async () => {
    await sh(page, `echo from-run > ${DIR}/from-run`);
    await typeAndClose(page, 'echo from-shell > from-shell');
    page = await open(context);
    times['start, existing disk, after closing'] = await startVm(page);
    expect(await tf(page, 'cat from-run from-shell')).toBe('from-run\nfrom-shell\n');
    await expectAsLeft(page);
  });

  await test.step('a second tab is refused', async () => {
    const second = await open(context);
    await second.getByRole('button', { name: 'Start' }).click();
    await expect(second.getByRole('status')).toHaveText('Failed (disk-in-use)', { timeout: 30_000 });
    await expect(second.getByRole('alert')).toContainText('already running in another tab');
    const refused = await second.evaluate(() => window.vmLab?.deleteDisk().then(() => 'deleted', (e: { reason: string }) => e.reason));
    expect(refused).toBe('disk-in-use');
    await second.close();
    await expectAsLeft(page);
  });

  await test.step('a stopped container stays stopped, a removed one removed', async () => {
    for (const name of ['stopped', 'removed']) await sh(page, `docker run -d --name ${name} nginx:stable-alpine`);
    await sh(page, 'docker stop stopped && docker rm -f removed');
    await reload(page, 'start, with a stopped container');
    expect(await running(page)).toEqual([WEB]);
    expect(await all(page)).toEqual(['stopped', WEB]);

    // Stopped from a shell, and the tab closed as soon as the prompt is back.
    await typeAndClose(page, `docker stop ${WEB}`);
    page = await open(context);
    times['start, all stopped'] = await startVm(page);
    expect(await running(page)).toEqual([]);
    await sh(page, `docker rm -f ${WEB}`);
    await reload(page, 'start, web removed');
    expect(await all(page)).toEqual(['stopped']);
    expect(await tf(page, 'terraform plan -no-color')).toContain('Plan: 1 to add, 0 to change, 0 to destroy.');
  });

  await test.step('stop() and start() without a reload', async () => {
    await sh(page, 'docker start stopped');
    // Stopped by run(), and reloaded at once.
    await sh(page, 'docker stop stopped');
    await reload(page, 'start, stopped again');
    expect(await running(page)).toEqual([]);
    await sh(page, 'docker start stopped');
    await page.evaluate(() => window.vmLab?.stop());
    expect(await state(page)).toEqual({ phase: 'idle' });
    times['start, after stop()'] = await startVm(page);
    expect(await running(page)).toEqual(['stopped']);
  });

  await test.step('deleting the disk gives a clean VM', async () => {
    await page.evaluate(() => window.vmLab?.deleteDisk());
    times['start, after deleting'] = await startVm(page);
    expect(await sh(page, 'ls -A /home/user/tf-practice')).toBe('');
    expect(await all(page)).toEqual([]);
    expect(await sh(page, 'docker images -q')).toBe('');
    await writeE31(page, times);
    await tf(page, 'terraform init -no-color');
    expect(await tf(page, 'terraform apply -auto-approve -no-color')).toContain('Apply complete! Resources: 2 added');
  });

  expect(problems).toEqual([]);
  console.log(JSON.stringify(times, null, 2));
});

test('the work is still there after the browser was quit', async ({ baseURL }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'launches Chromium itself');
  // A profile on disk: the other tests' contexts keep IndexedDB in memory.
  const launch = () => chromium.launchPersistentContext(testInfo.outputPath('profile'), { ...(baseURL && { baseURL }) });

  let context = await launch();
  let page = await open(context);
  await startVm(page);
  await writeE31(page, times);
  await tf(page, 'terraform init -no-color');
  await tf(page, 'terraform apply -auto-approve -no-color');
  await context.close();

  context = await launch();
  page = await open(context);
  times['start, existing disk, after quitting the browser'] = await startVm(page);
  console.log(`start after quitting the browser: ${times['start, existing disk, after quitting the browser']} ms`);
  await expectAsLeft(page);
  await context.close();
});

test('a missing manifest or download can be retried without reloading', async ({ context }) => {
  const page = await open(context);
  for (const [pattern, method] of [
    ['**/vm/manifest.json', 'GET'],
    ['**/vm/rootfs.*', 'HEAD'],
  ] as const) {
    await page.route(pattern, (route) => (route.request().method() === method ? route.fulfill({ status: 404 }) : route.fallback()));
    await page.getByRole('button', { name: /^(Start|Retry)$/ }).click();
    await expect(page.getByRole('status')).toHaveText('Failed (files-unavailable)', { timeout: 60_000 });
    await page.unroute(pattern);
  }
  await startVm(page);
});

test('a disk this image cannot use is reported and kept', async ({ context }) => {
  const page = await open(context);
  const expectUnusable = async (message: string) => {
    await page.reload();
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByRole('status')).toHaveText('Failed (disk-unusable)', { timeout: 240_000 });
    await expect(page.getByRole('alert')).toContainText(message);
  };

  await test.step('another version', async () => {
    await startVm(page);
    await sh(page, `echo keep > /home/user/tf-practice/keep`);
    // Only root can write it; the docker group is as good as root.
    await sh(page, "docker run --rm -v /data:/d nginx:stable-alpine sh -c 'echo 99 > /d/version'");
    await expectUnusable("it has version '99'");
    // Still there: asked again, it says the same.
    await expectUnusable("it has version '99'");
    await page.evaluate(() => window.vmLab?.deleteDisk());
    await startVm(page);
    expect(await sh(page, 'ls -A /home/user/tf-practice')).toBe('');
  });

  await test.step('a damaged file system', async () => {
    await page.reload();
    // The first block holds ext4's superblock.
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('kwdisk:tf-associate-v1');
          open.onsuccess = () => {
            const tx = open.result.transaction('blocks', 'readwrite');
            tx.objectStore('blocks').put(new Uint8Array(4096).fill(0x5a), 0);
            tx.oncomplete = () => (open.result.close(), resolve());
            tx.onerror = () => reject(tx.error);
          };
        }),
    );
    await expectUnusable("The VM's disk can't be used");
    await page.evaluate(() => window.vmLab?.deleteDisk());
    await startVm(page);
  });
});

test('a stalled download fails, and a start under way can be stopped', async ({ context }) => {
  const page = await open(context);
  const status = page.getByRole('status');
  const stop = () => page.evaluate(() => window.vmLab?.stop());
  const startAndWaitFor = async (text: RegExp) => {
    await page.getByRole('button', { name: /^(Start|Retry)$/ }).click();
    await expect(status).toHaveText(text, { timeout: 120_000 });
  };

  // The kernel, never answered.
  await context.route('**/assets/unkernel-*.wasm', () => {});
  await startAndWaitFor(/^Downloading/);
  await stop();
  await expect(status).toHaveText('Not started');
  await startAndWaitFor(/^Failed \(files-unavailable\)/);
  await expect(page.getByRole('alert')).toContainText('stalled');
  await context.unrouteAll({ behavior: 'ignoreErrors' });

  // Once the worker has the kernel.
  await startAndWaitFor(/^Starting Docker/);
  await stop();
  await expect(status).toHaveText('Not started');

  // A real boot timeout: reads of the disk image are held back.
  const held: Route[] = [];
  await context.route('**/vm/rootfs.*', (route) => (route.request().method() === 'GET' ? void held.push(route) : route.fallback()));
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(status).toHaveText('Failed (boot-timeout)', { timeout: 240_000 });
  // The worker is stuck reading, so the tab still has the disk.
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByRole('alert')).toContainText('Reload the page');

  // The reads end at last: the old kernel is stopped, and Retry works without a reload.
  await context.unroute('**/vm/rootfs.*');
  for (const route of held) await route.continue().catch(() => {});
  await expect(async () => {
    await page.getByRole('button', { name: 'Retry' }).click();
    await expect(status).toHaveText(/^Ready/, { timeout: 60_000 });
  }).toPass({ timeout: 180_000 });
});
