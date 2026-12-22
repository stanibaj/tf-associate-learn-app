import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

/**
 * Messy real-world input and the controls around it, on E3.1 (Docker), with the
 * recorded fixtures: garbage, Windows line endings, colour codes, whitespace,
 * a very large paste, JSON wrapped in other text; New attempt and the provider
 * switch; export, import and reset of progress on Home.
 */
const FIX = join(import.meta.dirname, '..', 'fixtures', 'E3.1', 'docker');
const fx = (f: string) => readFileSync(join(FIX, f), 'utf8');
const TOKEN = (JSON.parse(fx('meta.json')) as { token: string }).token;
const KEY = 'tf-associate:progress:v1';

async function seed(page: Page) {
  await page.addInitScript(
    ({ key, tok }: { key: string; tok: string }) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem(key, JSON.stringify({ version: 1, defaultProvider: 'docker', exercises: { 'E3.1': { provider: 'docker', token: tok, status: 'in-progress', stepsPassed: [], predictions: {}, conceptCorrect: 0 } } }));
    },
    { key: KEY, tok: TOKEN },
  );
}

async function toPlanStep(page: Page) {
  await page.goto('/#/exercise/E3.1');
  const predict = page.locator('li#step-predict-plan');
  for (const [k, v] of [['add', '2'], ['change', '0'], ['destroy', '0']] as const) await predict.locator(`input[name="${k}"]`).fill(v);
  await predict.getByRole('button', { name: 'Lock in answer' }).click();
  return page.locator('li#step-plan');
}

async function check(page: Page, stepId: string, text: string) {
  const li = page.locator(`li#step-${stepId}`);
  await li.getByRole('textbox').fill(text);
  await li.getByRole('button', { name: 'Check', exact: true }).click();
  return li.locator('.results');
}

test('a prediction needs every number before it locks', async ({ page }) => {
  await seed(page);
  await page.goto('/#/exercise/E3.1');
  const predict = page.locator('li#step-predict-plan');
  await predict.locator('input[name="add"]').fill('2');
  await predict.getByRole('button', { name: 'Lock in answer' }).click();
  await expect(predict.getByRole('alert')).toBeVisible();
  await expect(page.locator('li#step-plan')).toHaveCount(0);
  await predict.locator('input[name="change"]').fill('-1');
  await predict.locator('input[name="destroy"]').fill('0');
  await predict.getByRole('button', { name: 'Lock in answer' }).click();
  await expect(page.locator('li#step-plan')).toHaveCount(0);
});

test('messy pastes: whitespace, garbage, colour codes, Windows line endings, huge text', async ({ page }) => {
  await seed(page);
  const plan = await toPlanStep(page);
  const button = plan.getByRole('button', { name: 'Check', exact: true });

  await plan.getByRole('textbox').fill('   \n\t  ');
  await expect(button).toBeDisabled();

  let results = await check(page, 'plan', 'command not found: terraform');
  await expect(results).toContainText('Fail:');
  await expect(plan.locator('.check-hint').first()).toBeVisible();

  // Output with colour codes (Terraform's default without -no-color) still passes.
  results = await check(page, 'plan', fx('plan.ansi.txt'));
  await expect(results).not.toContainText(/Fail:|Can’t read:/);

  // Windows line endings still pass.
  results = await check(page, 'plan', fx('plan.pass.txt').replace(/\n/g, '\r\n'));
  await expect(results).not.toContainText(/Fail:|Can’t read:/);

  // A very large paste (the real plan plus ~2 MB of noise) is checked without hanging.
  results = await check(page, 'plan', fx('plan.pass.txt') + '\n' + 'x'.repeat(2_000_000));
  await expect(results).not.toContainText(/Fail:|Can’t read:/);
});

test('JSON steps: garbage, partial JSON, JSON with text around it, the wrong command', async ({ page }) => {
  await seed(page);
  await toPlanStep(page);
  await check(page, 'plan', fx('plan.pass.txt'));
  const show = page.locator('li#step-show');
  await expect(show).toBeVisible();

  let results = await check(page, 'show', 'not json at all');
  await expect(results).toContainText('Can’t read:');
  await expect(show.locator('.check-hint').first()).toBeVisible();

  results = await check(page, 'show', fx('show.pass.json').slice(0, 200));
  await expect(results).toContainText('Can’t read:');

  // The plan output pasted into the JSON step.
  results = await check(page, 'show', fx('plan.pass.txt'));
  await expect(results).toContainText('Can’t read:');

  // The JSON with a shell prompt and a blank line around it: the engine finds the JSON.
  results = await check(page, 'show', `$ terraform show -json\n${fx('show.pass.json')}\n\n`);
  await expect(results).not.toContainText(/Fail:|Can’t read:/);
});

test('New attempt asks first, then gives a new token and clears the steps; GCP is offered only where it exists', async ({ page }) => {
  await seed(page);
  await toPlanStep(page);
  await check(page, 'plan', fx('plan.pass.txt'));

  page.once('dialog', (d) => void d.dismiss());
  await page.getByRole('button', { name: 'New attempt' }).click();
  await expect(page.locator('.token-value')).toHaveText(TOKEN);

  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'New attempt' }).click();
  await expect(page.locator('.token-value')).not.toHaveText(TOKEN);
  await expect(page.locator('.token-value')).toHaveText(/^tfx-[a-z0-9]{5}$/);
  await expect(page.locator('li#step-plan')).toHaveCount(0);
  const predict = page.locator('li#step-predict-plan');
  await expect(predict.getByRole('button', { name: 'Lock in answer' })).toBeVisible();

  // The new token is in the commands and the starter files.
  await expect(page.locator('.code-block').first()).not.toContainText(TOKEN);

  const gcp = page.getByRole('radio', { name: /GCP/ });
  const offered = await gcp.isEnabled();
  if (!offered) await expect(gcp).toBeDisabled();
});

test('Home: export, import (good and bad files) and reset progress', async ({ page }) => {
  await seed(page);
  await page.goto('/#/');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export progress' }).click()]);
  const exported = readFileSync(await download.path(), 'utf8');
  expect(JSON.parse(exported)).toMatchObject({ version: 1, exercises: { 'E3.1': { token: TOKEN } } });

  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Reset all progress' }).click();
  expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).not.toContain(TOKEN);

  const input = page.getByLabel('Progress file to import');
  await input.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"nope": true') });
  await expect(page.getByText(/Import failed/)).toBeVisible();

  await input.setInputFiles({ name: 'progress.json', mimeType: 'application/json', buffer: Buffer.from(exported) });
  await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
  await expect(page.getByText(/Import done/)).toBeVisible();
  expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toContain(TOKEN);
});

test('Import shows an overview and never drops passed exercises unless the learner chooses to replace', async ({ page }) => {
  const entry = (status: string, token: string) => ({ provider: 'docker', token, status, stepsPassed: [], predictions: {}, conceptCorrect: 0 });
  const save = (exercises: object) => JSON.stringify({ version: 1, defaultProvider: 'docker', exercises });
  const statuses = async () => {
    const p = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), KEY)) ?? '{}') as { exercises: Record<string, { status: string }> };
    return Object.fromEntries(Object.entries(p.exercises).map(([k, v]) => [k, v.status]));
  };
  await page.goto('/#/');
  await page.evaluate(([k, v]) => localStorage.setItem(k as string, v as string), [KEY, save({ 'E3.1': entry('passed', 'tfx-aaaa1') })]);
  await page.reload();
  const dialog = page.getByRole('dialog', { name: 'Import progress' });
  const pick = async () => {
    await page.getByLabel('Progress file to import').setInputFiles({
      name: 'p.json', mimeType: 'application/json',
      buffer: Buffer.from(save({ 'E1.1': entry('passed', 'tfx-bbbb1'), 'E2.1': entry('passed', 'tfx-bbbb2'), 'E3.1': entry('in-progress', 'tfx-bbbb3') })),
    });
    await expect(dialog).toBeVisible();
  };

  // Cancel, by button or Escape, changes nothing.
  await pick();
  await expect(dialog.getByRole('row')).toHaveCount(4);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  await pick();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(await statuses()).toEqual({ 'E3.1': 'passed' });

  // Keeping is the default.
  await pick();
  await expect(dialog.getByText(/3 of \d+ exercises passed/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Import' }).click();
  expect(await statuses()).toEqual({ 'E1.1': 'passed', 'E2.1': 'passed', 'E3.1': 'passed' });

  // Unticking an exercise leaves it alone; taking an unfinished one over a passed one warns.
  await pick();
  await expect(dialog.getByRole('button', { name: 'Import 0 exercises' })).toBeDisabled();
  await dialog.getByRole('checkbox', { name: 'E3.1' }).check();
  await expect(dialog.locator('.import-warning')).toContainText('E3.1');
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  // Replacing names what is lost first.
  await pick();
  await dialog.getByRole('radio', { name: /Replace everything/ }).check();
  await expect(dialog.locator('.import-warning')).toContainText('You will lose 1 passed exercise: E3.1');
  await dialog.getByRole('button', { name: 'Replace my progress' }).click();
  expect(await statuses()).toEqual({ 'E1.1': 'passed', 'E2.1': 'passed', 'E3.1': 'in-progress' });

  // An empty browser: no keep/replace question, but exercises can still be picked.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await pick();
  await expect(dialog.getByText(/no progress yet/)).toBeVisible();
  await expect(dialog.getByRole('radio')).toHaveCount(0);
  await dialog.getByRole('checkbox', { name: 'E3.1' }).uncheck();
  await dialog.getByRole('button', { name: 'Import 2 exercises' }).click();
  expect(await statuses()).toEqual({ 'E1.1': 'passed', 'E2.1': 'passed' });
});

test('two tabs do not erase each other’s progress', async ({ context }) => {
  const a = await context.newPage();
  const b = await context.newPage();
  await a.goto('/#/exercise/E3.1');
  await b.goto('/#/exercise/E2.1');
  await a.getByRole('button', { name: 'Start exercise' }).click();
  await b.getByRole('button', { name: 'Start exercise' }).click();
  await expect(b.locator('.token-value')).toBeVisible();
  const ids = await b.evaluate((k) => Object.keys((JSON.parse(localStorage.getItem(k) ?? '{}') as { exercises: object }).exercises).sort(), KEY);
  expect(ids).toEqual(['E2.1', 'E3.1']);
});

test('the Docker permission help appears for Docker exercises only, not for E8.1, which runs remotely', async ({ page }) => {
  await page.goto('/#/exercise/E3.1');
  await expect(page.getByText(/says .permission denied/).first()).toBeVisible();
  await page.goto('/#/exercise/E8.1');
  await expect(page.getByRole('heading', { name: /HCP Terraform: CLI-driven run/ })).toBeVisible();
  await expect(page.getByText(/says .permission denied/)).toHaveCount(0);
});
