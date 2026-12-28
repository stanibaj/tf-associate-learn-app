import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * "Run in browser" with the fake VM (src/vm/fake.ts), which only a build with
 * VITE_VM_FAKE has (playwright.config.ts). The real VM: vm-tests/.
 */
const TOKEN = 'tfx-vm001';
const RUN_MODE_KEY = 'tf-associate:run-mode:v1';

interface Seen {
  __vmRuns: string[];
  __csp: string[];
  __vmFake?: { fail?: string };
}

/** Changes how the fake VM's next start goes. */
const failWith = (page: Page, fail: string | null) =>
  page.evaluate((fail) => {
    const fake = (window as unknown as Seen).__vmFake;
    if (fake && fail) fake.fail = fail;
    else delete fake?.fail;
  }, fail);

test.skip(!!process.env.E2E_BASE_URL, 'a deployment has no fake VM');

async function setUp(page: Page, { fake = true, provider = 'docker' } = {}) {
  await page.route('**/vm/manifest.json', (route) => route.fulfill({ json: { rootfs: { name: 'rootfs.erofs', size: 1 }, totalBytes: 186019840, sources: [], licenses: 'licenses.txt' } }));
  await page.addInitScript(
    ({ token, fake, provider }) => {
      const w = window as unknown as Record<string, unknown> & Seen;
      w.__csp = [];
      document.addEventListener('securitypolicyviolation', (e) => w.__csp.push(`${e.violatedDirective} ${e.sample}`));
      w.__vmRuns = [];
      if (fake) {
        w.__vmFake = {
          run(command: string) {
            w.__vmRuns.push(command);
            if (command.startsWith('set -eu')) return { stdout: 'new\n' };
            if (command === 'hello') return { stdout: 'world\n' };
            // 16-colour, 256-colour and true colour: each is styled another way.
            if (command === 'colors') return { stdout: '\x1b[31mred\x1b[0m \x1b[1;38;5;208morange\x1b[0m \x1b[38;2;10;200;30;48;2;1;2;3mtrue\x1b[0m\n' };
            return {};
          },
        } as Seen['__vmFake'];
      }
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      const attempt = { provider, token, status: 'in-progress', stepsPassed: [], predictions: {}, conceptCorrect: 0 };
      localStorage.setItem('tf-associate:progress:v1', JSON.stringify({ version: 1, defaultProvider: provider, exercises: { 'E3.1': attempt, 'E3.2': attempt, 'E8.1': attempt } }));
    },
    { token: TOKEN, fake, provider },
  );
}

const open = async (page: Page, id = 'E3.1') => {
  await page.goto(`/?vm=1#/exercise/${id}`);
  await expect(page.getByRole('heading', { level: 2, name: 'Set up' })).toBeVisible();
};
const inBrowser = (page: Page) => page.getByRole('radio', { name: 'Run in browser' });
const onOwn = (page: Page) => page.getByRole('radio', { name: 'Use my own machine' });
const choose = (page: Page, name: 'Run in browser' | 'Use my own machine') => page.locator('.run-choice').getByText(name).click();
const prerequisites = (page: Page) => page.getByRole('heading', { name: 'Prerequisites' });
const terminal = (page: Page) => page.getByRole('region', { name: 'Terminal' });
const screen = (page: Page) => terminal(page).locator('.xterm-rows');
const input = (page: Page) => page.getByRole('textbox', { name: 'Terminal input' });
const csp = (page: Page) => page.evaluate(() => (window as unknown as Seen).__csp);
const runs = (page: Page) => page.evaluate(() => (window as unknown as Seen).__vmRuns);

async function startVm(page: Page) {
  await choose(page, 'Run in browser');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(screen(page)).toContainText('fake:/home/user/tf-practice/E3.1$');
}

test('without ?vm=1 there is no VM option, whatever was chosen before', async ({ page }) => {
  await setUp(page);
  await page.addInitScript((key) => localStorage.setItem(key, 'browser'), RUN_MODE_KEY);
  await page.goto('/#/exercise/E3.1?vm=1');
  await page.goto('/#/exercise/E3.1');
  await expect(prerequisites(page)).toBeVisible();
  await expect(inBrowser(page)).toHaveCount(0);
});

test('no choice on exercises the VM does not support, or on GCP', async ({ page }) => {
  await setUp(page);
  for (const id of ['E3.2', 'E8.1']) {
    await open(page, id);
    await expect(prerequisites(page)).toBeVisible();
    await expect(inBrowser(page)).toHaveCount(0);
  }
  await open(page);
  await expect(inBrowser(page)).toBeVisible();
  await page.getByRole('radio', { name: 'GCP' }).check({ force: true });
  await expect(prerequisites(page)).toBeVisible();
  await expect(inBrowser(page)).toHaveCount(0);
});

test.describe('on a wide screen', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1024, 'the VM needs a wide window');

  test('the choice is remembered, and only the manifest is requested before Start', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (r) => requests.push(new URL(r.url()).pathname));
    const forVm = () => requests.filter((p) => p.startsWith('/vm/') || /\/assets\/(web|session)-/.test(p));
    await setUp(page);
    await open(page);
    await expect(onOwn(page)).toBeChecked();
    await page.waitForLoadState('networkidle');
    expect(forVm()).toEqual([]);

    await choose(page, 'Run in browser');
    await expect(page.getByText('downloads about 186 MB and needs about 2 GB of memory')).toBeVisible();
    await expect(prerequisites(page)).toHaveCount(0);
    await expect(page.getByText('docker ps says')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Reference docs' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Starter files' })).toBeVisible();

    await page.reload();
    await expect(inBrowser(page)).toBeChecked();
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeEnabled();
    await page.waitForLoadState('networkidle');
    expect([...new Set(forVm())]).toEqual(['/vm/manifest.json']);
    expect(await runs(page)).toEqual([]);

    await choose(page, 'Use my own machine');
    await expect(prerequisites(page)).toBeVisible();
    await page.reload();
    await expect(onOwn(page)).toBeChecked();
  });

  test('failure, retry and switching back keep predictions and pasted text', async ({ page }) => {
    await setUp(page);
    await open(page);
    await page.getByLabel('to add').fill('2');
    await page.getByLabel('to change').fill('0');
    await page.getByLabel('to destroy').fill('0');
    await page.getByRole('button', { name: 'Lock in answer' }).click();
    const paste = page.getByLabel('Paste the output of terraform plan -no-color');
    await paste.fill('half a plan');
    const kept = async () => {
      await expect(paste).toHaveValue('half a plan');
      await expect(page.getByLabel('to add')).toHaveValue('2');
      await expect(page.getByLabel('to add')).toBeDisabled();
    };

    await failWith(page, 'boot-timeout');
    await choose(page, 'Run in browser');
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('fake: boot-timeout');
    await kept();

    await page.getByRole('button', { name: 'Retry' }).click();
    await expect(page.getByRole('alert')).toContainText('fake: boot-timeout');
    await page.getByRole('button', { name: 'Use my own machine' }).click();
    await expect(onOwn(page)).toBeChecked();
    await expect(prerequisites(page)).toBeVisible();
    await kept();

    await failWith(page, null);
    await startVm(page);
    await kept();
    await choose(page, 'Use my own machine');
    await expect(terminal(page)).toHaveCount(0);
    await kept();
  });

  test('the terminal is used and left with the keyboard alone, without CSP violations', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    await setUp(page);
    await open(page);

    await inBrowser(page).focus();
    await page.keyboard.press('Space');
    await expect(inBrowser(page)).toBeChecked();
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeEnabled();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeFocused();
    await page.keyboard.press('Enter');
    const go = page.getByRole('button', { name: 'Go to terminal' });
    await expect(go).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(input(page)).toBeFocused();
    await expect(input(page)).toHaveAccessibleDescription(/Press Ctrl\+M to leave the terminal/);

    await page.keyboard.type('hello');
    await page.keyboard.press('Enter');
    await expect(screen(page)).toContainText('world');
    await page.keyboard.press('Tab');
    await expect(input(page)).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(input(page)).toBeFocused();

    await page.keyboard.press('Control+m');
    await expect(go).toBeFocused();

    await go.press('Enter');
    await page.keyboard.press('Enter'); // ends the line that has the Tabs in it
    await page.keyboard.type('colors');
    await page.keyboard.press('Enter');
    const trueColor = screen(page).locator('span', { hasText: /^true$/ });
    await expect(trueColor).toHaveCSS('background-color', 'rgb(1, 2, 3)');
    // The stylesheet that stands in for xterm's <style> elements is in effect.
    await expect(screen(page).locator('span.xterm-fg-1').first()).not.toHaveCSS('color', await terminal(page).evaluate((el) => getComputedStyle(el).color));
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(terminal(page).locator('.xterm-scrollable-element')).toHaveCSS('background-color', 'rgb(23, 28, 38)');

    expect(await csp(page)).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('beside the instructions when wide, docked below them when not, and resized with its panel', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 800 });
    await setUp(page);
    await open(page);
    await startVm(page);
    const box = async (locator: Locator) => (await locator.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
    const beside = async () => {
      const article = await box(page.locator('article'));
      return (await box(terminal(page))).x >= article.x + article.width;
    };
    expect(await beside()).toBe(true);
    const rows = () => screen(page).locator(':scope > div').count();
    const tall = await rows();

    await page.setViewportSize({ width: 1100, height: 700 });
    await expect.poll(beside).toBe(false);
    await expect.poll(rows).toBeLessThan(tall);
    const dock = await box(terminal(page));
    expect(dock.y + dock.height).toBeLessThanOrEqual(700);
    // The end of the page can be scrolled clear of the dock.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const last = await box(page.locator('.result-box'));
    expect(last.y + last.height).toBeLessThanOrEqual(dock.y);

    await page.setViewportSize({ width: 900, height: 700 });
    await expect(page.getByText('needs a window at least 64rem')).toBeVisible();
    await expect(prerequisites(page)).toBeVisible();
    await expect(terminal(page)).toHaveCount(0);
    await page.setViewportSize({ width: 1440, height: 800 });
    await expect(screen(page)).toContainText('fake:/home/user/tf-practice/E3.1$');
  });

  test('writes the starter files, keeps the shell across pages, and can open a new one', async ({ page }) => {
    await setUp(page);
    await open(page);
    await startVm(page);
    const written = await runs(page);
    expect(written.slice(1)).toEqual([
      'mkdir -p /home/user/tf-practice/E3.1 && cat > /home/user/tf-practice/E3.1/terraform.tf',
      'mkdir -p /home/user/tf-practice/E3.1 && cat > /home/user/tf-practice/E3.1/main.tf',
      `echo ${TOKEN} > /home/user/tf-practice/E3.1/.tf-practice-token`,
    ]);

    await input(page).focus();
    await page.keyboard.type('hello\n');
    await expect(screen(page)).toContainText('world');
    await page.getByRole('link', { name: 'Review', exact: true }).click();
    await expect(terminal(page)).toHaveCount(0);
    await page.goBack();
    // The same VM and shell, with what was on screen.
    await expect(screen(page)).toContainText('world');
    expect(await runs(page)).toEqual([...written, 'hello']);

    await input(page).focus();
    await page.keyboard.type('exit\n');
    await expect(terminal(page).getByRole('status')).toHaveText('The shell has ended.');
    await page.getByRole('button', { name: 'Open a new shell' }).click();
    await expect(terminal(page).getByRole('status')).toHaveText('');
    await expect(input(page)).toBeFocused();
    await page.keyboard.type('hello\n');
    await expect.poll(async () => (await runs(page)).filter((c) => c === 'hello')).toHaveLength(2);
    expect(await csp(page)).toEqual([]);
  });

  test('says why in an unsupported browser, and shows the usual instructions', async ({ page }) => {
    // The real VM's own check, which fails before it downloads anything.
    await setUp(page, { fake: false });
    await page.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }));
    await open(page);
    await choose(page, 'Run in browser');
    await expect(page.getByText("This browser can't run the VM")).toBeVisible();
    await expect(prerequisites(page)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toHaveCount(0);
  });

  test('says why when the VM files are missing', async ({ page }) => {
    await setUp(page);
    await page.route('**/vm/manifest.json', (route) => route.fulfill({ status: 404 }));
    await open(page);
    await choose(page, 'Run in browser');
    await expect(page.getByText("The VM's files are missing")).toBeVisible();
    await expect(prerequisites(page)).toBeVisible();
  });
});

test('a narrow screen gets the reason and the usual instructions', async ({ page, viewport }) => {
  test.skip((viewport?.width ?? 0) >= 1024, 'phone only');
  await setUp(page);
  await open(page);
  await choose(page, 'Run in browser');
  await expect(page.getByText('needs a window at least 64rem')).toBeVisible();
  await expect(prerequisites(page)).toBeVisible();
});
