import { expect, test, type Page } from '@playwright/test';

/**
 * Issue 23: New attempt and Reset environment in browser mode, with the fake VM
 * (src/vm/fake.ts). The fake's Docker is a list of names in the page. The real
 * VM: vm-tests/reset.spec.ts.
 */
const OLD = 'tfx-old01';
const CLEANUP_KEY = 'tf-associate:vm-cleanup:v1';
const PROGRESS_KEY = 'tf-associate:progress:v1';

interface Fake {
  __vm: { containers: string[]; networks: string[]; commands: string[]; deleted: number };
  __vmFake?: { fail?: string };
  __rmFails?: boolean;
}

test.skip(!!process.env.E2E_BASE_URL, 'a deployment has no fake VM');

async function setUp(page: Page, { containers = [`web-${OLD}`, 'web-tfx-other', 'mine'], networks = ['bridge', `shared-${OLD}`], predicted = false, mode = 'browser' } = {}) {
  await page.route('**/vm/manifest.json', (route) => route.fulfill({ json: { rootfs: { name: 'rootfs.erofs', size: 1 }, totalBytes: 186019840, sources: [], licenses: 'licenses.txt' } }));
  await page.addInitScript(
    ({ token, containers, networks, predicted, mode }) => {
      // Not in the preview's sandboxed frame, which has no storage.
      if (window !== window.top) return;
      const w = window as unknown as { __vm: Fake['__vm']; __vmFake: unknown };
      const vm = (w.__vm = { containers, networks, commands: [] as string[], deleted: 0 });
      const lines = (names: string[]) => ({ stdout: names.map((n) => `${n}\n`).join('') });
      const quoted = (command: string) => [...command.matchAll(/'([^']*)'/g)].map((m) => m[1]);
      w.__vmFake = {
        run(command: string) {
          vm.commands.push(command);
          if (command.startsWith('set -eu')) return { stdout: 'new\n' };
          if (command.startsWith('docker ps -a')) return lines(vm.containers);
          if (command.startsWith('docker network ls')) return lines(vm.networks);
          // The web container of any attempt holds port 8080.
          if (command.startsWith('docker ps --filter publish=8080')) return lines(vm.containers.filter((n) => n.startsWith('web-')).slice(0, 1));
          if (command.startsWith('docker rm -f') && (window as unknown as Fake).__rmFails) return { exitCode: 1, stderr: 'fake: cannot remove' };
          if (command.startsWith('docker rm -f')) vm.containers = vm.containers.filter((n) => !quoted(command).includes(n));
          if (command.startsWith('docker network rm')) vm.networks = vm.networks.filter((n) => !quoted(command).includes(n));
          return {};
        },
        onDeleteDisk: () => void vm.deleted++,
      };
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('tf-associate:run-mode:v1', mode);
      const answer = { add: 2, change: 0, destroy: 0 };
      const attempt = { provider: 'docker', token, status: 'in-progress', stepsPassed: [], predictions: predicted ? { 'predict-plan': { answer, correct: true } } : {}, conceptCorrect: 0 };
      localStorage.setItem('tf-associate:progress:v1', JSON.stringify({ version: 1, defaultProvider: 'docker', exercises: { 'E3.1': attempt } }));
    },
    { token: OLD, containers, networks, predicted, mode },
  );
}

const terminal = (page: Page) => page.getByRole('region', { name: 'Terminal' });
const screen = (page: Page) => terminal(page).locator('.xterm-rows');
const input = (page: Page) => page.getByRole('textbox', { name: 'Terminal input' });
const newAttempt = (page: Page) => page.getByRole('button', { name: 'New attempt' });
const leftovers = (page: Page) => page.getByRole('dialog', { name: 'Left from your last attempt' });
const reset = (page: Page) => page.getByRole('button', { name: 'Reset environment' });
const resetDialog = (page: Page) => page.getByRole('dialog', { name: 'Reset environment?' });
const start = (page: Page) => page.getByRole('button', { name: 'Start', exact: true });
const fake = (page: Page) => page.evaluate(() => (window as unknown as Fake).__vm);
const failWith = (page: Page, fail: string | null) =>
  page.evaluate((fail) => {
    const options = (window as unknown as Fake).__vmFake;
    if (options && fail) options.fail = fail;
    else delete options?.fail;
  }, fail);
const token = async (page: Page) => (await page.locator('.token-value').textContent()) ?? '';
const stored = (page: Page, key: string) => page.evaluate((key) => localStorage.getItem(key), key);
const changing = (commands: string[]) => commands.filter((c) => /docker (rm|network rm)/.test(c));

async function open(page: Page) {
  await page.goto('/?vm=1#/exercise/E3.1');
  await expect(page.getByRole('heading', { level: 2, name: 'Set up' })).toBeVisible();
}

async function startVm(page: Page) {
  await start(page).click();
  await expect(screen(page)).toContainText('fake:/home/user/tf-practice/E3.1$');
}

test.describe('issue 23: New attempt and Reset environment', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1024, 'the VM needs a wide window');

  test('Remove them: lists what has the old token, removes only that, and gets the new folder ready', async ({ page }) => {
    await setUp(page);
    await open(page);
    await startVm(page);

    await newAttempt(page).press('Enter');
    const dialog = leftovers(page);
    await expect(dialog.getByRole('listitem')).toHaveText([`web-${OLD}`, `shared-${OLD}`]);
    await expect(dialog.getByRole('button', { name: 'Keep them' })).toBeFocused();
    const next = await token(page);
    expect(next).not.toBe(OLD);
    expect(changing((await fake(page)).commands)).toEqual([]);

    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: 'Remove them' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveCount(0);
    await expect(newAttempt(page)).toBeFocused();
    await expect(page.getByText(`The folder for ${next} is ready. The old one was moved to ~/tf-practice/.previous, not deleted.`)).toBeVisible();

    const after = await fake(page);
    expect(after.containers).toEqual(['web-tfx-other', 'mine']);
    expect(after.networks).toEqual(['bridge']);
    expect(changing(after.commands)).toEqual([`docker rm -f -- 'web-${OLD}'`, `docker network rm 'shared-${OLD}'`]);
    expect(after.commands).toContain(`echo ${next} > /home/user/tf-practice/E3.1/.tf-practice-token`);
    expect(after.commands.some((c) => c.includes('docker pull -q nginx:stable-alpine'))).toBe(true);
    await expect(screen(page)).toContainText('fake:/home/user/tf-practice/E3.1$');
    expect(await stored(page, CLEANUP_KEY)).toBe('[]');
  });

  test('Keep them: removes nothing, names the port that is still in use, and does not ask again', async ({ page }) => {
    await setUp(page);
    await open(page);
    await startVm(page);
    await newAttempt(page).click();
    await expect(leftovers(page)).toBeVisible();
    // Escape keeps too.
    await page.keyboard.press('Escape');
    await expect(leftovers(page)).toHaveCount(0);
    await expect(newAttempt(page)).toBeFocused();
    await expect(page.getByText(`The container web-${OLD} still uses port 8080, which this exercise needs.`)).toBeVisible();
    expect(changing((await fake(page)).commands)).toEqual([]);
    expect(await stored(page, CLEANUP_KEY)).toBe('[]');
  });

  test('a failed removal is not counted as done: it is offered again at the next start', async ({ page }) => {
    await setUp(page);
    await open(page);
    await startVm(page);
    await page.evaluate(() => void ((window as unknown as Fake).__rmFails = true));
    await newAttempt(page).click();
    await leftovers(page).getByRole('button', { name: 'Remove them' }).click();
    await expect(leftovers(page)).toHaveCount(0);
    await expect(page.getByText('Not everything was removed: fake: cannot remove')).toBeVisible();
    await expect(page.getByText('You will be asked about it again.')).toBeVisible();
    expect(await stored(page, CLEANUP_KEY)).toContain(OLD);

    await page.reload();
    await startVm(page);
    await leftovers(page).getByRole('button', { name: 'Remove them' }).click();
    await expect(leftovers(page)).toHaveCount(0);
    expect((await fake(page)).containers).toEqual(['web-tfx-other', 'mine']);
    await expect.poll(() => stored(page, CLEANUP_KEY)).toBe('[]');
  });

  test('New attempt in another tab: the tab that runs the VM asks', async ({ page, context }) => {
    await setUp(page);
    await open(page);
    await startVm(page);
    // Shares localStorage; its VM is never started.
    const other = await context.newPage();
    await other.route('**/vm/manifest.json', (route) => route.fulfill({ json: { rootfs: { name: 'rootfs.erofs', size: 1 }, totalBytes: 186019840, sources: [], licenses: 'licenses.txt' } }));
    await open(other);
    await newAttempt(other).click();
    await expect(leftovers(page).getByRole('listitem')).toHaveText([`web-${OLD}`, `shared-${OLD}`]);
  });

  test('no leftovers: no dialog, and the folder is ready', async ({ page }) => {
    await setUp(page, { containers: ['mine'], networks: ['bridge'] });
    await open(page);
    await startVm(page);
    await newAttempt(page).click();
    await expect(page.getByText(`The folder for ${await token(page)} is ready.`)).toBeVisible();
    await expect(leftovers(page)).toHaveCount(0);
    await expect(page.getByText('still uses port')).toHaveCount(0);
  });

  test('VM not running: it is not started, and the clean-up is offered at the next start, after a reload too', async ({ page }) => {
    await setUp(page, { predicted: true });
    await open(page);
    let asked = '';
    page.once('dialog', (d) => {
      asked = d.message();
      void d.accept();
    });
    await newAttempt(page).click();
    expect(asked).toContain('moved to ~/tf-practice/.previous, not deleted');
    await expect(start(page)).toBeVisible();
    await expect(leftovers(page)).toHaveCount(0);
    expect((await fake(page)).commands).toEqual([]);

    await page.reload();
    await startVm(page);
    await expect(leftovers(page).getByRole('listitem')).toHaveText([`web-${OLD}`, `shared-${OLD}`]);
    await leftovers(page).getByRole('button', { name: 'Remove them' }).click();
    await expect(leftovers(page)).toHaveCount(0);
    expect((await fake(page)).containers).toEqual(['web-tfx-other', 'mine']);
  });

  test('command still running: asks to stop it first, and changes nothing', async ({ page }) => {
    await setUp(page);
    await open(page);
    await startVm(page);
    await input(page).focus();
    await page.keyboard.type('wait\n');
    await newAttempt(page).click();
    await expect(page.getByRole('alert')).toContainText('A command is still running in the terminal. Stop it');
    expect(await token(page)).toBe(OLD);
    await page.locator('.segmented').getByText('GCP').click();
    await expect(page.getByRole('radio', { name: 'Docker' })).toBeChecked();
    await expect(leftovers(page)).toHaveCount(0);

    await input(page).focus();
    await page.keyboard.press('Control+c');
    await newAttempt(page).click();
    await expect(leftovers(page)).toBeVisible();
    await expect(page.getByText('A command is still running')).toHaveCount(0);
  });

  test('switching the provider away from Docker takes the same steps', async ({ page }) => {
    await setUp(page);
    await open(page);
    await startVm(page);
    await page.locator('.segmented').getByText('GCP').click();
    await leftovers(page).getByRole('button', { name: 'Remove them' }).click();
    await expect(leftovers(page)).toHaveCount(0);
    await expect(page.getByRole('radio', { name: 'GCP' })).toBeChecked();
    const next = await token(page);
    const after = await fake(page);
    expect(after.containers).toEqual(['web-tfx-other', 'mine']);
    expect(after.commands).toContain(`echo ${next} > /home/user/tf-practice/E3.1/.tf-practice-token`);
    expect(after.commands).toContain('mkdir -p /home/user/tf-practice/E3.1 && cat > /home/user/tf-practice/E3.1/providers.tf');
  });

  test('on your own machine, New attempt is as before', async ({ page }) => {
    await setUp(page, { mode: 'own', predicted: true });
    await open(page);
    let asked = '';
    page.once('dialog', (d) => {
      asked = d.message();
      void d.accept();
    });
    await newAttempt(page).click();
    expect(asked).toBe('Start a new attempt? Your answers for this exercise are cleared and you get a new token. Destroy the resources from this attempt first.');
    expect(await stored(page, CLEANUP_KEY)).toBeNull();
  });

  test('reset cancelled: nothing changes, and focus returns to the button', async ({ page }) => {
    await setUp(page);
    await open(page);
    await startVm(page);
    for (const close of ['Enter', 'Escape']) {
      await reset(page).press('Enter');
      await expect(resetDialog(page)).toContainText('for every exercise');
      await expect(resetDialog(page)).toContainText('Your exercise progress and answers stay.');
      await expect(resetDialog(page).getByRole('button', { name: 'Cancel' })).toBeFocused();
      await page.keyboard.press(close);
      await expect(resetDialog(page)).toHaveCount(0);
      await expect(reset(page)).toBeFocused();
    }
    expect((await fake(page)).deleted).toBe(0);
    await expect(screen(page)).toContainText('fake:/home/user/tf-practice/E3.1$');
  });

  test('reset: deletes the disk, starts again, writes the starter files and keeps progress', async ({ page }) => {
    await setUp(page, { predicted: true });
    await open(page);
    await startVm(page);
    const progress = await stored(page, PROGRESS_KEY);
    const written = () => fake(page).then((f) => f.commands.filter((c) => c === `echo ${OLD} > /home/user/tf-practice/E3.1/.tf-practice-token`).length);
    expect(await written()).toBe(1);

    await reset(page).press('Enter');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(resetDialog(page)).toHaveCount(0);
    await expect.poll(written).toBe(2);
    await expect(screen(page)).toContainText('fake:/home/user/tf-practice/E3.1$');
    await expect(page.getByRole('button', { name: 'Go to terminal' })).toBeFocused();
    expect((await fake(page)).deleted).toBe(1);
    expect(await stored(page, PROGRESS_KEY)).toBe(progress);
  });

  test('a damaged disk offers the reset, and another tab using the disk stops it', async ({ page }) => {
    await setUp(page);
    await open(page);
    await failWith(page, 'boot-timeout');
    await start(page).click();
    await expect(page.getByRole('alert')).toContainText('fake: boot-timeout');
    await expect(reset(page)).toHaveCount(0);

    await failWith(page, 'disk-unusable');
    await page.getByRole('button', { name: 'Retry' }).click();
    await expect(page.getByRole('alert')).toContainText('fake: disk-unusable');

    await failWith(page, 'disk-in-use');
    await reset(page).click();
    await resetDialog(page).getByRole('button', { name: 'Delete and reset' }).click();
    await expect(resetDialog(page).getByRole('alert')).toHaveText('Nothing was deleted. The VM is already running in another tab. Close it there, then try again.');
    expect((await fake(page)).deleted).toBe(0);

    await failWith(page, null);
    await resetDialog(page).getByRole('button', { name: 'Delete and reset' }).click();
    await expect(resetDialog(page)).toHaveCount(0);
    await expect(screen(page)).toContainText('fake:/home/user/tf-practice/E3.1$');
    expect((await fake(page)).deleted).toBe(1);
  });
});

test('issue 23: where the VM can’t run, New attempt is as on your own machine', async ({ page, viewport }) => {
  test.skip((viewport?.width ?? 0) >= 1024, 'phone only');
  await setUp(page, { predicted: true });
  await open(page);
  await expect(page.getByText('needs a window at least 64rem')).toBeVisible();
  let asked = '';
  page.once('dialog', (d) => {
    asked = d.message();
    void d.accept();
  });
  await newAttempt(page).click();
  expect(asked).toContain('Destroy the resources from this attempt first.');
  await expect.poll(() => token(page)).not.toBe(OLD);
  expect(await stored(page, CLEANUP_KEY)).toBeNull();
});

test('issue 23: “Reset all progress” says the VM’s files stay, with the flag on only', async ({ page }) => {
  for (const [url, mentioned] of [
    ['/?vm=1#/', true],
    // Released (issue 24): on without ?vm=1 too. Switched off: src/components/vmOff.test.tsx.
    ['/#/', true],
  ] as const) {
    await page.goto('about:blank');
    await page.goto(url);
    let asked = '';
    page.once('dialog', (d) => {
      asked = d.message();
      void d.dismiss();
    });
    await page.getByRole('button', { name: 'Reset all progress' }).click();
    expect(asked).toContain('Reset all progress?');
    expect(asked.includes('The browser VM’s files are not deleted. To delete them, use “Reset environment”')).toBe(mentioned);
  }
});
