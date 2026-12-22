import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

/**
 * Opens the build under its production hostname (requests for it are answered
 * by the local server) and records everything sent to other hosts by the real
 * Umami tracker: page views and load times, never what the learner pasted.
 */
const PROD = 'https://tf-associate.stab.cloud';
const FIX = join(import.meta.dirname, '..', 'fixtures', 'E3.1', 'docker');

test('production counts page views, and a paste sends nothing', async ({ page, baseURL }) => {
  const sent: { url: string; body: string }[] = [];
  await page.route('**/*', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === PROD) {
      await route.fulfill({ response: await route.fetch({ url: `${baseURL}${url.pathname}` }) });
      return;
    }
    if (req.url() === 'https://stats.stab.cloud/script.js') {
      await route.continue(); // the live tracker: this test needs internet access
      return;
    }
    sent.push({ url: req.url(), body: req.postData() ?? '' });
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '{}' });
  });

  await page.goto(`${PROD}/#/`);
  await expect.poll(() => sent.length).toBe(1);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Exercises' }).click();
  await expect.poll(() => sent.length).toBe(2);
  await page.goto(`${PROD}/#/exercise/E3.1`);
  await expect.poll(() => sent.length).toBe(3);

  await page.getByRole('button', { name: 'Start exercise' }).click();
  const predict = page.locator('li#step-predict-plan');
  for (const [k, v] of [['add', '2'], ['change', '0'], ['destroy', '0']] as const) await predict.locator(`input[name="${k}"]`).fill(v);
  await predict.getByRole('button', { name: 'Lock in answer' }).click();
  const plan = page.locator('li#step-plan');
  await plan.getByRole('textbox').fill(readFileSync(join(FIX, 'plan.pass.txt'), 'utf8'));
  await plan.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(plan.locator('.results')).toBeVisible();
  // The tracker sends the load times 10 seconds after the page opened.
  const parse = (s: { body: string }) => JSON.parse(s.body) as { type: string; payload: Record<string, unknown> };
  await expect.poll(() => sent.map((s) => parse(s).type), { timeout: 20_000 }).toContain('performance');

  expect(new Set(sent.map((s) => s.url))).toEqual(new Set(['https://stats.stab.cloud/api/send']));
  const views = sent.map(parse).filter((b) => b.type === 'event').map((b) => b.payload);
  expect(views.map((p) => p.url)).toEqual(['/', '/exercises', '/exercise/E3.1']);
  for (const p of views) expect(Object.keys(p).sort()).toEqual(['hostname', 'language', 'referrer', 'screen', 'title', 'url', 'website']);
  const metrics = ['ttfb', 'fcp', 'lcp', 'cls', 'inp', 'duration'];
  const allowed = [...metrics, 'hostname', 'language', 'referrer', 'screen', 'title', 'url', 'website'];
  const performance = sent.map(parse).filter((b) => b.type === 'performance').map((b) => b.payload);
  expect(performance).toHaveLength(1);
  for (const p of performance) {
    expect(Object.keys(p).filter((k) => !allowed.includes(k))).toEqual([]);
    for (const m of metrics) if (m in p) expect(typeof p[m]).toBe('number');
  }
  // Nothing from the paste (or the exercise steps) in any request.
  for (const s of sent) expect(s.body).not.toMatch(/docker_container|web-tfx|Plan:|step-/);
});
