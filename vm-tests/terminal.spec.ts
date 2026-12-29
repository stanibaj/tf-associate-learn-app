import { expect, test, type Page } from '@playwright/test';

/** The exercise page's terminal on the real VM (issue #21). The same with the fake: e2e/vm-terminal.spec.ts. */
const rows = (page: Page) => page.getByRole('region', { name: 'Terminal' }).locator('.xterm-rows');
const input = (page: Page) => page.getByRole('textbox', { name: 'Terminal input' });
const PROMPT = /tf-practice\/E3\.1\$/;

/** Types a command, and waits until the screen shows what it should. */
async function command(page: Page, line: string, shows: RegExp) {
  await input(page).focus();
  await page.keyboard.type(line);
  await page.keyboard.press('Enter');
  await expect(rows(page)).toContainText(shows, { timeout: 120_000 });
}

async function start(page: Page) {
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(rows(page)).toContainText(PROMPT, { timeout: 240_000 });
}

test('E3.1 in the terminal: commands, nano, and the edit after a reload', async ({ page }) => {
  const problems: string[] = [];
  const requests: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('request', (r) => requests.push(new URL(r.url()).pathname));
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP: ${e.violatedDirective} ${e.sample}`)));

  await page.goto('/?vm=1#/exercise/E3.1');
  await page.getByRole('button', { name: 'Start exercise' }).click();
  const token = (await page.locator('.token-value').textContent()) ?? '';
  await page.locator('.run-choice').getByText('Run in browser').click();
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeEnabled();
  await page.waitForLoadState('networkidle');
  expect(requests.filter((p) => p.startsWith('/vm/'))).toEqual(['/vm/manifest.json']);
  await start(page);

  await command(page, 'ls -A && terraform version', /\.tf-practice-token[\s\S]*main\.tf[\s\S]*terraform\.tf[\s\S]*Terraform v1\.12\.2/);
  await command(page, 'echo "$TERM"; id -un; grep -c "$(cat .tf-practice-token)" main.tf', /xterm-256color\s*user/);
  // The shell knows the terminal's size.
  const height = await rows(page).locator(':scope > div').count();
  await command(page, 'clear; echo "rows=$(tput lines)"', new RegExp(`rows=${height}\\b`));
  await command(page, 'cat .tf-practice-token', new RegExp(token));

  await input(page).focus();
  await page.keyboard.type('nano main.tf');
  await page.keyboard.press('Enter');
  await expect(rows(page)).toContainText('GNU nano', { timeout: 60_000 });
  await page.keyboard.type('# edited in nano');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Control+o');
  await page.keyboard.press('Enter');
  await expect(rows(page)).toContainText(/Wrote \d+ lines/);
  await page.keyboard.press('Control+x');
  await expect(rows(page)).not.toContainText('GNU nano');
  await command(page, 'clear; head -n 1 main.tf; echo saved', /# edited in nano[\s\S]*saved/);

  await page.reload();
  await start(page);
  await command(page, 'head -n 1 main.tf; echo still-there', /# edited in nano[\s\S]*still-there/);

  expect(problems).toEqual([]);
});

test('issue 24: a paste step passes with output from a wide terminal', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  // Saved progress with the earlier steps done, so the last paste step is open.
  await page.addInitScript(() => {
    const done = { answer: 1, correct: true };
    const predictions = { 'predict-output-error': done, 'predict-json': done, 'predict-ephemeral': done };
    const attempt = { provider: 'docker', token: 'tfx-vm024', status: 'in-progress', stepsPassed: ['plan-output-error', 'output', 'output-json', 'show'], predictions, conceptCorrect: 0 };
    localStorage.setItem('tf-associate:progress:v1', JSON.stringify({ version: 1, defaultProvider: 'docker', exercises: { 'E4.5': attempt } }));
  });
  await page.goto('/#/exercise/E4.5');
  await page.locator('.run-choice').getByText('Run in browser').click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(rows(page)).toContainText(/tf-practice\/E4\.5\$/, { timeout: 240_000 });

  await command(page, 'echo "cols=$(tput cols)"', /cols=\d+/);
  const cols = /cols=(\d+)/.exec((await rows(page).textContent()) ?? '')?.[1] ?? '';
  // Wider than Terraform's own 78 columns, or this shows nothing.
  expect(Number(cols)).toBeGreaterThan(90);
  await command(page, "terraform init >/dev/null && sed -i 's/sensitive   = true/ephemeral   = true/' variables.tf && clear && echo ready", /ready\s*user@/);

  const PLAN = 'terraform plan -no-color';
  // The last such step: "Plan with the ephemeral variable".
  await page.getByRole('button', { name: `Insert command into the terminal: ${PLAN}` }).last().click();
  await page.keyboard.press('Enter');
  const step = page.locator('li.step', { has: page.getByRole('heading', { name: /Plan with the ephemeral variable/ }) });
  const output = step.getByRole('button', { name: `Use terminal output for ${PLAN}` });
  await expect(output).toHaveAccessibleDescription(`Last finished command: ${PLAN} (failed, exit 1)`, { timeout: 120_000 });
  await output.click();
  await step.getByRole('button', { name: /^Check/ }).click();
  await expect(step.getByRole('list', { name: 'Check results' })).toBeVisible();
  await expect(step.getByRole('list', { name: 'Check results' })).not.toContainText('Fail');

  // The terminal has its own width back.
  await command(page, 'clear; echo "after=$(tput cols)"', new RegExp(`after=${cols}\\b`));
});

test('issue 24: Ctrl+C reaches Terraform, and the terminal keeps its width', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/#/exercise/E3.1');
  await page.getByRole('button', { name: 'Start exercise' }).click();
  await page.locator('.run-choice').getByText('Run in browser').click();
  await start(page);
  await command(page, 'echo "cols=$(tput cols)"', /cols=\d+/);
  const cols = /cols=(\d+)/.exec((await rows(page).textContent()) ?? '')?.[1] ?? '';

  await command(page, 'terraform init >/dev/null && clear && terraform apply', /Enter a value/);
  await input(page).focus();
  await page.keyboard.press('Control+c');
  await expect(rows(page)).toContainText(/error asking for approval: interrupted[\s\S]*user@/, { timeout: 120_000 });
  await command(page, 'clear; echo "after=$(tput cols)"', new RegExp(`after=${cols}\\b`));
});
