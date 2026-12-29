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
  /** What the fake VM's port 8080 serves; unset: nothing answers. */
  __served?: string;
  __pwned?: boolean;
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
      // Not in the preview's sandboxed frame, which has no storage.
      if (window !== window.top) return;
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
            if (command === 'terraform plan -no-color') return { stdout: 'Plan: 2 to add, 0 to change, 0 to destroy.\n' };
            return {};
          },
          fetch() {
            if (w.__served === undefined) throw new TypeError('connection refused');
            return new Response(w.__served, { headers: { 'content-type': 'text/html' } });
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

test('issue 24: without any parameter E3.1 offers both, with “Use my own machine” chosen, and loads nothing for the VM', async ({ page, viewport }) => {
  const requests: string[] = [];
  page.on('request', (r) => requests.push(new URL(r.url()).pathname));
  await setUp(page);
  for (const hash of ['#/', '#/exercises', '#/exercise/E3.1']) {
    await page.goto(`/${hash}`);
    await page.waitForLoadState('networkidle');
  }
  await expect(prerequisites(page)).toBeVisible();
  if ((viewport?.width ?? 0) >= 1024) {
    await expect(onOwn(page)).toBeChecked();
    await expect(inBrowser(page)).not.toBeChecked();
  } else {
    await expect(inBrowser(page)).toHaveCount(0);
    await expect(page.getByText('needs a window at least 64rem')).toBeVisible();
  }
  expect(requests.filter((p) => p.startsWith('/vm/') || /unkernel|\/assets\/(web|session)-/.test(p))).toEqual([]);
});

test('no choice on exercises the VM does not support, or on GCP', async ({ page }) => {
  await setUp(page);
  for (const [id, why] of [
    ['E2.1', 'live Terraform registry'],
    ['E6.4', 'two terminals'],
    ['E8.1', 'HCP Terraform'],
  ] as const) {
    await page.goto(`/#/exercise/${id}`);
    // E8.1 has an attempt already.
    if (id !== 'E8.1') await page.getByRole('button', { name: 'Start exercise' }).click();
    await expect(prerequisites(page)).toBeVisible();
    await expect(page.getByText(`Use your own machine for this exercise`)).toContainText(why);
    await expect(inBrowser(page)).toHaveCount(0);
  }
  await open(page);
  await page.getByRole('radio', { name: 'GCP' }).check({ force: true });
  await expect(prerequisites(page)).toBeVisible();
  await expect(page.locator('.run-choice')).toHaveCount(0);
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

  test('issue 24: the terminal has at least 80 columns at every window width', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await setUp(page);
    await open(page);
    await startVm(page);
    // Terraform wraps to the terminal's width, and checks need some phrases on one line.
    let asked = 0;
    const columns = async () => {
      const tag = ` #${++asked}`;
      await input(page).focus();
      await page.keyboard.type(`tput cols${tag}\n`);
      const answer = new RegExp(`${tag}=(\\d+)`);
      await expect(screen(page)).toContainText(answer);
      return Number(answer.exec((await screen(page).textContent()) ?? '')?.[1]);
    };
    const overflow = () => page.locator('.vm-screen').evaluate((el) => el.scrollWidth - el.clientWidth);
    for (const width of [1024, 1279, 1280, 1440, 1600, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      // The terminal is refitted before the next frame is painted.
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await expect.poll(columns, `${width} px`).toBeGreaterThanOrEqual(80);
      await expect.poll(overflow, `${width} px: no sideways scrolling`).toBeLessThanOrEqual(0);
    }
    // A panel too narrow for them, as with large fonts, scrolls instead.
    await page.locator('.ex-dock-slot').evaluate((el) => ((el as HTMLElement).style.width = '24rem'));
    await expect.poll(columns).toBe(80);
    await expect.poll(overflow).toBeGreaterThan(0);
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

  test('issue 24: a browser that only unkernel’s check refuses, after Start, gets the usual instructions', async ({ page }) => {
    await setUp(page);
    await open(page);
    await failWith(page, 'unsupported-browser');
    await choose(page, 'Run in browser');
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await expect(page.getByText('Running in the browser isn’t possible here.')).toContainText('fake: unsupported-browser');
    await expect(prerequisites(page)).toBeVisible();
  });

  test('issue 24: the steps’ note and several preview buttons', async ({ page }) => {
    await setUp(page);
    await page.goto('/#/exercise/E5.1');
    await page.getByRole('button', { name: 'Start exercise' }).click();
    await choose(page, 'Run in browser');
    await expect(page.getByText('The steps are written for your own machine.')).toContainText('never sent');
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await expect(terminal(page).getByRole('button', { name: 'Open preview of port 8081' })).toBeVisible();
    await expect(terminal(page).getByRole('button', { name: 'Open preview of port 8082' })).toBeVisible();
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

test.describe('issue 22: Insert, terminal output and preview', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1024, 'the VM needs a wide window');

  const PLAN = 'terraform plan -no-color';
  const box = (page: Page, command = PLAN) => page.getByLabel(`Paste the output of ${command}`);
  const insert = (page: Page, command = PLAN) => page.getByRole('button', { name: `Insert command into the terminal: ${command}` });
  const outputButton = (page: Page, command = PLAN) => page.getByRole('button', { name: `Use terminal output for ${command}` });
  const preview = (page: Page) => page.getByRole('dialog', { name: 'Preview' });
  const serve = (page: Page, html: string) => page.evaluate((html) => void ((window as unknown as Seen).__served = html), html);
  const type = async (page: Page, line: string) => {
    await input(page).focus();
    await page.keyboard.type(`${line}\n`);
  };

  async function begin(page: Page, stepsPassed: string[] = []) {
    await setUp(page);
    await page.addInitScript(
      ({ token, stepsPassed }) => {
        if (window !== window.top) return;
        const attempt = { provider: 'docker', token, status: 'in-progress', stepsPassed, predictions: { 'predict-plan': { answer: { add: 2, change: 0, destroy: 0 }, correct: true } }, conceptCorrect: 0 };
        localStorage.setItem('tf-associate:progress:v1', JSON.stringify({ version: 1, defaultProvider: 'docker', exercises: { 'E3.1': attempt } }));
      },
      { token: TOKEN, stepsPassed },
    );
    await open(page);
  }

  test('Insert types the command without Enter, and not into a running program', async ({ page }) => {
    await begin(page);
    await expect(insert(page)).toHaveCount(0);
    await startVm(page);
    const before = await runs(page);

    await input(page).focus();
    await page.keyboard.type('half-typed');
    await insert(page).press('Enter');
    await expect(input(page)).toBeFocused();
    await expect(screen(page)).toContainText(`E3.1$ ${PLAN}`);
    await expect(screen(page)).not.toContainText('half-typed');
    expect(await runs(page)).toEqual(before);
    await page.keyboard.press('Enter');
    await expect.poll(() => runs(page)).toEqual([...before, PLAN]);
    await page.keyboard.press('Control+m');
    await expect(insert(page)).toBeFocused();

    await type(page, 'wait');
    await insert(page).click();
    await expect(page.getByText('A program is running in the terminal, so nothing was typed.')).toBeVisible();
    await input(page).focus();
    await page.keyboard.press('Control+c');
    await expect(page.getByText('A program is running')).toHaveCount(0);
    expect(await runs(page)).toEqual([...before, PLAN]);
  });

  test('Use terminal output fills the box, asks before replacing, and names another command', async ({ page }) => {
    await begin(page);
    await startVm(page);
    await expect(outputButton(page)).toBeDisabled();
    await expect(outputButton(page)).toHaveAccessibleDescription('No command has finished in the terminal yet.');

    await type(page, 'hello');
    await expect(outputButton(page)).toHaveAccessibleDescription(/Last finished command: hello\. It isn’t this step’s command/);
    await outputButton(page).press('Enter');
    await expect(box(page)).toHaveValue('world\n');
    await expect(page.getByRole('status').filter({ hasText: 'The box now has the output of “hello”. That is not this step’s command.' })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Check results' })).toHaveCount(0);

    await type(page, PLAN);
    await expect(outputButton(page)).toHaveAccessibleDescription(`Last finished command: ${PLAN}`);
    let asked = '';
    page.once('dialog', (dialog) => {
      asked = dialog.message();
      void dialog.dismiss();
    });
    await outputButton(page).click();
    expect(asked).toBe('Replace the text that is already in the box?');
    await expect(box(page)).toHaveValue('world\n');
    page.once('dialog', (dialog) => void dialog.accept());
    await outputButton(page).click();
    await expect(box(page)).toHaveValue('Plan: 2 to add, 0 to change, 0 to destroy.\n');
    await expect(page.getByText('not this step’s command')).toHaveCount(0);

    await type(page, 'silent');
    await outputButton(page).click();
    await expect(page.getByText('“silent” printed nothing, so the box was not filled.')).toBeVisible();
    await expect(box(page)).toHaveValue('Plan: 2 to add, 0 to change, 0 to destroy.\n');
    expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('2 to add,');
  });

  test('the preview runs no script, loads nothing from elsewhere, and says when nothing answers', async ({ page, context, baseURL }) => {
    const problems: string[] = [];
    const elsewhere: string[] = [];
    page.on('pageerror', (e) => problems.push(e.message));
    context.on('request', (r) => {
      if (new URL(r.url()).origin !== new URL(baseURL ?? '').origin) elsewhere.push(r.url());
    });
    await context.route(/evil\.test/, (route) => route.abort());
    await begin(page, ['plan']);
    await startVm(page);
    const open8080 = terminal(page).getByRole('button', { name: 'Open preview' });

    await open8080.press('Enter');
    await expect(preview(page).getByRole('status')).toHaveText(/Nothing answered on port 8080\. Run “docker ps”/);

    await serve(
      page,
      `<html><head><meta http-equiv="refresh" content="0;url=https://evil.test/refresh"><link rel="preconnect" href="https://evil.test"><style>h1{color:red}</style></head>
       <body><h1 style="color:red">Welcome</h1><img src="https://evil.test/pixel.png"><img src="/favicon.svg?preview"><a href="https://evil.test/link">a link</a>
       <img src="x" onerror="parent.__pwned = true"><script>parent.__pwned = true; document.body.append('script ran'); fetch('https://evil.test/fetch')</script></body></html>`,
    );
    const own: string[] = [];
    page.on('request', (r) => own.push(r.url()));
    await preview(page).getByRole('button', { name: 'Refresh' }).click();
    await expect(preview(page).getByRole('status')).toHaveText(/^HTTP 200/);
    await expect(preview(page)).toContainText('http://localhost:8080/');
    const iframe = preview(page).locator('iframe');
    await expect(iframe).toHaveAttribute('sandbox', '');
    const inside = iframe.contentFrame();
    await expect(inside.getByRole('heading', { name: 'Welcome' })).toBeVisible();
    await inside.getByText('a link').click();
    await page.waitForLoadState('networkidle');
    await expect(inside.getByText('script ran')).toHaveCount(0);
    await expect(inside.getByRole('heading', { name: 'Welcome' })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as Seen).__pwned)).toBeUndefined();
    expect(elsewhere).toEqual([]);
    expect(own.filter((url) => url.includes('favicon'))).toEqual([]);
    expect(await csp(page)).toEqual([]);
    expect(problems).toEqual([]);

    await preview(page).getByRole('button', { name: 'Close' }).press('Enter');
    await expect(preview(page)).toHaveCount(0);
    await expect(open8080).toBeFocused();

    // The link in the instructions opens the same preview in browser mode, and is a link otherwise.
    await page.getByRole('button', { name: 'Open preview of http://localhost:8080' }).click();
    await expect(preview(page).getByRole('status')).toHaveText(/^HTTP 200/);
    await page.keyboard.press('Escape');
    await expect(preview(page)).toHaveCount(0);
    await choose(page, 'Use my own machine');
    await expect(page.getByRole('link', { name: 'http://localhost:8080' })).toBeVisible();
    await expect(outputButton(page)).toHaveCount(0);
    await expect(insert(page)).toHaveCount(0);
  });
});

test('a narrow screen gets the reason and the usual instructions', async ({ page, viewport }) => {
  test.skip((viewport?.width ?? 0) >= 1024, 'phone only');
  await setUp(page);
  await page.addInitScript((key) => localStorage.setItem(key, 'browser'), RUN_MODE_KEY);
  await open(page);
  await expect(page.getByText('needs a window at least 64rem')).toBeVisible();
  await expect(prerequisites(page)).toBeVisible();
  await expect(inBrowser(page)).toHaveCount(0);
});
