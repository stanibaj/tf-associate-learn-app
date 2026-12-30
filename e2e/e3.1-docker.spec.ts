import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

/**
 * Completes E3.1 (Docker) with the real recorded fixtures, reloads, and sees it
 * marked passed. The fixtures were recorded with token tfx-k7q2x, so the attempt
 * is seeded with that token, the same way "Import progress" would.
 */
const FIX = join(import.meta.dirname, '..', 'fixtures', 'E3.1', 'docker');
const fx = (f: string) => readFileSync(join(FIX, f), 'utf8');
const TOKEN = (JSON.parse(fx('meta.json')) as { token: string }).token;

async function paste(page: Page, label: string, file: string) {
  await page.getByLabel(`Paste the output of ${label}`).fill(fx(file));
  const step = page.locator('li.step', { has: page.getByLabel(`Paste the output of ${label}`) });
  await step.getByRole('button', { name: 'Check' }).click();
  return step;
}

test('complete E3.1 with fixtures, reload, see it passed; pastes are never stored; no foreign requests', async ({ page, baseURL }) => {
  const origin = new URL(baseURL ?? 'http://127.0.0.1').origin;
  const foreign: string[] = [];
  // The live site, and only it, also loads our own Umami (spec, "Rules"; see analytics.spec.ts).
  const umami = origin === 'https://tf-associate.stab.cloud' ? 'https://stats.stab.cloud/' : undefined;
  page.on('request', (r) => {
    const u = r.url();
    if (umami && u.startsWith(umami)) return;
    if (!u.startsWith(origin) && !u.startsWith('data:') && !u.startsWith('blob:')) foreign.push(u);
  });

  await page.addInitScript((token) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem(
      'tf-associate:progress:v1',
      JSON.stringify({ version: 1, defaultProvider: 'docker', exercises: { 'E3.1': { provider: 'docker', token, status: 'in-progress', stepsPassed: [], predictions: {}, conceptCorrect: 0 } } }),
    );
  }, TOKEN);

  await page.goto('/#/exercise/E3.1');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('First resource');
  await expect(page.locator('.token-value')).toHaveText(TOKEN);

  // Reference docs: the provider's resource page, pinned to the recorded version, opening in a new tab.
  const containerDocs = page.getByRole('link', { name: /docker_container resource/ }).first();
  await expect(containerDocs).toHaveAttribute('href', /registry\.terraform\.io\/providers\/kreuzwerker\/docker\/3\.9\.0\/docs\/resources\/container$/);
  await expect(containerDocs).toHaveAttribute('target', '_blank');
  await expect(containerDocs).toHaveAttribute('rel', /noreferrer/);
  await expect(page.locator('.step-docs').getByRole('link', { name: /docker_container resource/ })).toBeVisible();

  // Side panel: all exercises, the open one expanded into its steps. Collapsed on a phone.
  const panel = page.getByRole('complementary', { name: 'Exercise progress' });
  const summary = panel.getByText('All exercises');
  if (await summary.isVisible()) {
    await expect(panel.getByRole('heading', { name: /Exercises/ })).toBeHidden();
    await summary.click();
  }
  const stepNav = panel.getByRole('list', { name: 'Steps in E3.1' });
  await expect(stepNav.locator('[aria-current="step"]')).toContainText('2. Predict');
  await expect(stepNav.getByText('3. Run and paste: Plan output')).toBeVisible();
  await expect(stepNav.getByRole('button', { name: /3\. Run and paste/ })).toHaveCount(0); // locked: not a jump target yet
  const outline = panel.getByRole('navigation', { name: /Exercises/ });
  await expect(outline.locator('[aria-current="page"]')).toContainText('E3.1');
  await expect(outline.getByRole('link', { name: /E4\.1/ })).toBeVisible();
  await expect(panel.getByRole('list', { name: /Steps in/ })).toHaveCount(1); // only the open exercise is expanded

  // Predict locks before the next step, and later steps stay hidden until then.
  const planBox = page.getByLabel('Paste the output of terraform plan -no-color');
  await expect(planBox).toHaveCount(0);
  await page.getByLabel('to add').fill('2');
  await page.getByLabel('to change').fill('0');
  await page.getByLabel('to destroy').fill('0');
  await page.getByRole('button', { name: 'Lock in answer' }).click();
  await expect(page.getByLabel('to add')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Lock in answer' })).toHaveCount(0);
  await expect(stepNav.locator('[aria-current="step"]')).toContainText('3. Run and paste: Plan output');

  // A failing paste shows every check's result with a hint, and doesn't unlock the next step.
  let step = await paste(page, 'terraform plan -no-color', 'plan.fail-wrong-label.txt');
  await expect(step.getByText('Fail:').first()).toBeVisible();
  // A failed check comes with a hint that points in the right direction.
  await expect(step.locator('.check-hint').first()).toContainText('local name, must be `web`'.replace(/`/g, ''));
  await expect(page.getByLabel('Paste the output of terraform show -json')).toHaveCount(0);

  step = await paste(page, 'terraform plan -no-color', 'plan.pass.txt');
  await expect(step.getByText('Fail:')).toHaveCount(0);
  await expect(page.getByText('Your prediction was right.')).toBeVisible();

  step = await paste(page, 'terraform show -json', 'show.pass.json');
  await expect(step.getByText('Fail:')).toHaveCount(0);

  await page.getByLabel('The container and the local nginx image, because both are in the state').check();
  await page.getByRole('button', { name: 'Lock in answer' }).click();
  step = await paste(page, 'terraform destroy -auto-approve -no-color', 'destroy.pass.txt');
  await expect(step.getByText('Fail:')).toHaveCount(0);

  // Concept questions.
  const concept = page.locator('section', { has: page.getByRole('heading', { name: 'Concept questions' }) });
  await concept.getByLabel('terraform init', { exact: true }).check();
  await concept.getByRole('button', { name: 'Answer' }).first().click();
  await concept.getByLabel('False').check();
  await concept.getByRole('button', { name: 'Answer' }).first().click();
  await concept.getByText('A, because the reference creates an implicit dependency').click();
  await concept.getByRole('button', { name: 'Answer' }).first().click();
  await concept.getByLabel('main.tf').check();
  await concept.getByLabel('.terraform.lock.hcl').check();
  await concept.getByRole('button', { name: 'Answer' }).first().click();

  await expect(page.getByRole('heading', { name: 'Passed', exact: true })).toBeVisible();
  await expect(page.getByText('Predictions right: 2 of 2')).toBeVisible();
  await expect(page.getByRole('link', { name: /E4\.1 Variables/ }).last()).toBeVisible();
  await expect(page.locator('.next-link')).toContainText('Next exercise: E3.2 Saved plans');

  // Pasted output is not in localStorage.
  const stored = await page.evaluate(() => JSON.stringify(localStorage));
  expect(stored).not.toContain('Destroy complete');
  expect(stored).not.toContain('format_version');
  expect(stored).not.toContain('will be created');

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Passed', exact: true })).toBeVisible();
  await page.goto('/#/exercises');
  await expect(page.getByRole('link', { name: /E3\.1.*Passed/ })).toBeVisible();
  await page.goto('/#/');
  await expect(page.getByText('1 of 22 passed')).toBeVisible();

  expect(foreign).toEqual([]);
});
