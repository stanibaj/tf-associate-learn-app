import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { applyToken } from '../src/engine/token';

/**
 * E3.1 (Docker) through the exercise page on the real VM (issue #22): Insert,
 * Enter, "Use terminal output" and Check for every paste step, and the preview.
 */
const solution = readFileSync(join(import.meta.dirname, '..', 'fixtures/E3.1/docker/solution/container.tf'), 'utf8');
const rows = (page: Page) => page.getByRole('region', { name: 'Terminal' }).locator('.xterm-rows');
const input = (page: Page) => page.getByRole('textbox', { name: 'Terminal input' });
const outputButton = (page: Page, command: string) => page.getByRole('button', { name: `Use terminal output for ${command}` });

async function type(page: Page, text: string) {
  await input(page).focus();
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
}

/** Waits for the command to end, which `step`'s button describes. */
const finished = (page: Page, step: string, command: string) => expect(outputButton(page, step)).toHaveAccessibleDescription(new RegExp(`^Last finished command: ${command}(\\.|$)`), { timeout: 180_000 });

/** Insert, Enter, Use terminal output, Check: the output is not edited. */
async function pasteStep(page: Page, command: string) {
  await page.getByRole('button', { name: `Insert command into the terminal: ${command}` }).click();
  await expect(input(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await finished(page, command, command);
  await outputButton(page, command).click();
  const step = page.locator('li.step', { has: outputButton(page, command) });
  await expect(step.getByRole('textbox')).not.toHaveValue('');
  await step.getByRole('button', { name: 'Check' }).click();
  await expect(step.getByRole('list', { name: 'Check results' })).toBeVisible();
  await expect(step.getByRole('heading', { level: 3 })).toContainText('All checks passed');
  return step;
}

test('E3.1 completes through the page, and the preview shows nginx', async ({ page, context, baseURL, browserName }) => {
  // Playwright's WebKit screenshot adds a stylesheet, which our CSP reports.
  const screenshot = async (name: string) => void (browserName !== 'webkit' && (await page.screenshot({ path: test.info().outputPath(name) })));
  const origin = new URL(baseURL ?? '').origin;
  const requests: string[] = [];
  const problems: string[] = [];
  context.on('request', (r) => requests.push(r.url()));
  // Not the message about the preview's sandboxed frame: Playwright's own script in it causes that.
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith("Blocked script execution in 'about:srcdoc'") && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  await page.addInitScript(() => {
    if (window === window.top) document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP: ${e.violatedDirective} ${e.sample}`));
  });
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.goto('/?vm=1#/exercise/E3.1');
  await page.getByRole('button', { name: 'Start exercise' }).click();
  const token = (await page.locator('.token-value').textContent()) ?? '';
  await page.locator('.run-choice').getByText('Run in browser').click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(rows(page)).toContainText(/tf-practice\/E3\.1\$/, { timeout: 240_000 });

  await page.getByLabel('to add').fill('2');
  await page.getByLabel('to change').fill('0');
  await page.getByLabel('to destroy').fill('0');
  await page.getByRole('button', { name: 'Lock in answer' }).click();

  const plan = 'terraform plan -no-color';
  await input(page).focus();
  await page.keyboard.type("cat >> main.tf <<'EOF'\n");
  await page.keyboard.type(applyToken(solution, token));
  await page.keyboard.type('EOF\n');
  await type(page, 'terraform init');
  await finished(page, plan, 'terraform init');
  await pasteStep(page, plan);

  // With colours and a question, as a learner runs it.
  const show = 'terraform show -json';
  await type(page, 'terraform apply');
  await expect(rows(page)).toContainText('Enter a value:', { timeout: 180_000 });
  await page.keyboard.type('yes');
  await page.keyboard.press('Enter');
  await finished(page, show, 'terraform apply');
  await page.locator('li.step', { has: outputButton(page, show) }).getByRole('textbox').fill('');
  await outputButton(page, show).click();
  const applied = await page.getByLabel(`Paste the output of ${show}`).inputValue();
  expect(applied).toMatch(/^[\s\S]*Enter a value: yes\n[\s\S]*Apply complete! Resources: 2 added[\s\S]*$/);
  expect(applied).not.toContain('\x1b');
  expect(applied).not.toContain('133;');
  await page.getByLabel(`Paste the output of ${show}`).fill('');
  const shown = await pasteStep(page, show);
  expect((await shown.getByRole('textbox').inputValue()).length).toBeGreaterThan(2000);

  await page.getByRole('region', { name: 'Terminal' }).getByRole('button', { name: 'Open preview' }).click();
  const preview = page.getByRole('dialog', { name: 'Preview' });
  await expect(preview.getByRole('status')).toHaveText(/^HTTP 200/, { timeout: 60_000 });
  await expect(preview.locator('iframe').contentFrame().getByRole('heading', { name: 'Welcome to nginx!' })).toBeVisible();
  await screenshot('preview.png');
  await preview.getByRole('button', { name: 'Close' }).click();
  await screenshot('steps.png');

  await page.getByText('The container and the local nginx image, because both are in the state').click();
  await page.getByRole('button', { name: 'Lock in answer' }).click();
  await pasteStep(page, 'terraform destroy -auto-approve -no-color');

  // Nothing listens any more.
  await page.getByRole('region', { name: 'Terminal' }).getByRole('button', { name: 'Open preview' }).click();
  await expect(preview.getByRole('status')).toHaveText(/Nothing answered on port 8080/, { timeout: 60_000 });

  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(/docker_container|Plan:|Destroy complete|format_version/);
  expect(requests.filter((u) => !u.startsWith('blob:') && new URL(u).origin !== origin)).toEqual([]);
  expect(problems).toEqual([]);
});

test('issue 24: at 1280 px, output Terraform wraps to the terminal passes E6.2’s check', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#/exercise/E6.2');
  await page.getByRole('button', { name: 'Start exercise' }).click();
  const token = (await page.locator('.token-value').textContent()) ?? '';
  await page.locator('.run-choice').getByText('Run in browser').click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(rows(page)).toContainText(/tf-practice\/E6\.2\$/, { timeout: 240_000 });

  await page.getByLabel('to import').fill('1');
  await page.getByLabel('to add').fill('1');
  await page.getByLabel('to change').fill('0');
  await page.getByLabel('to destroy').fill('1');
  await page.getByRole('button', { name: 'Lock in answer' }).click();

  const plan = 'terraform plan -generate-config-out=generated.tf -no-color';
  await type(page, `docker run -d --name imported-${token} nginx:stable-alpine`);
  await type(page, `printf 'import {\\n to = docker_container.imported\\n id = "%s"\\n}\\n' "$(docker inspect --format '{{.Id}}' imported-${token})" > imports.tf`);
  await type(page, 'terraform init');
  await finished(page, plan, 'terraform init');
  const step = await pasteStep(page, plan);
  await test.info().attach('e6.2-1280.png', { body: await page.screenshot(), contentType: 'image/png' });
  await expect(step.getByRole('textbox')).toHaveValue(/Terraform has generated configuration and written it to generated\.tf/);
});
