import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * Walks every exercise and provider variant in the catalogue the way a learner
 * would, using the real recorded fixtures:
 * - starts it, runs the one-line starter command in a real shell, downloads the
 *   starter zip, and compares both with the starter files
 * - answers the first prediction wrongly (it must be recorded, not fail the
 *   exercise) and the rest correctly
 * - for every paste step: copies the command, pastes each recorded failing
 *   output and expects a failure with a hint, then the passing output
 * - answers the concept questions (one wrong where the pass rule allows it)
 * - expects "Passed", reloads, and expects it to stay passed
 * The catalogue comes from e2e/global-setup.ts.
 */

type Question =
  | { kind: 'single'; prompt: string; options: string[]; answer: number }
  | { kind: 'multi'; prompt: string; options: string[]; answers: number[] }
  | { kind: 'truefalse'; prompt: string; answer: boolean }
  | { kind: 'planCounts'; prompt: string; expected: Record<string, number> };
type Step =
  | { kind: 'instruction'; body: string }
  | { kind: 'predict'; id: string; question: Question }
  | { kind: 'paste'; id: string; label: string; command: string; format: 'json' | 'text'; checks: unknown[] }
  | { kind: 'compare'; predictId: string; pasteId: string; explain: string };
interface Variant {
  starterFiles?: { path: string; content: string }[];
  steps: Step[];
  docs: { url: string }[];
}
interface Exercise {
  id: string;
  title: string;
  variants: Record<string, Variant>;
  conceptQuestions: Question[];
  passRule: { minConceptCorrect: number };
}

const ROOT = join(import.meta.dirname, '..');
const CATALOGUE = JSON.parse(readFileSync(join(ROOT, 'e2e', '.generated', 'catalogue.json'), 'utf8')) as Exercise[];
const withToken = (s: string, token: string) => s.replaceAll('{{token}}', token);

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

/** Pick an answer: the right one, or a plausible wrong one. */
async function answer(form: Locator, q: Question, correct: boolean) {
  const options = form.locator('.options label');
  if (q.kind === 'single') {
    await options.nth(correct ? q.answer : (q.answer + 1) % q.options.length).click();
  } else if (q.kind === 'multi') {
    const pick = correct ? q.answers : [q.options.findIndex((_, i) => !q.answers.includes(i))];
    for (const i of pick) await options.nth(i).click();
  } else if (q.kind === 'truefalse') {
    const pickTrue = correct ? q.answer : !q.answer;
    await options.nth(pickTrue ? 0 : 1).click();
  } else {
    for (const [k, v] of Object.entries(q.expected)) {
      await form.locator(`input[name="${k}"]`).fill(String(correct || k !== 'add' ? v : v + 1));
    }
  }
  await form.locator('button[type="submit"]').click();
}

async function readClipboard(page: Page) {
  return page.evaluate(() => navigator.clipboard.readText());
}

for (const ex of CATALOGUE) {
  const providers = Object.keys(ex.variants);
  const cases = providers.length ? providers : [null];
  for (const provider of cases) {
    test(`${ex.id} ${provider ?? 'concept-only'}: complete the whole exercise like a learner`, async ({ page }) => {
      test.setTimeout(180_000);
      const variant = provider ? ex.variants[provider] : undefined;
      const fixDir = provider ? join(ROOT, 'fixtures', ex.id, provider) : '';
      const token = provider ? (JSON.parse(readFileSync(join(fixDir, 'meta.json'), 'utf8')) as { token: string }).token : '';
      const fixtures = provider ? readdirSync(fixDir) : [];

      if (provider) {
        await page.addInitScript(
          ({ id, prov, tok }: { id: string; prov: string; tok: string }) => {
            if (sessionStorage.getItem('seeded')) return;
            sessionStorage.setItem('seeded', '1');
            localStorage.setItem(
              'tf-associate:progress:v1',
              JSON.stringify({ version: 1, defaultProvider: prov, exercises: { [id]: { provider: prov, token: tok, status: 'in-progress', stepsPassed: [], predictions: {}, conceptCorrect: 0 } } }),
            );
          },
          { id: ex.id, prov: provider, tok: token },
        );
      }
      await page.goto(`/#/exercise/${ex.id}`);
      await expect(page.getByRole('heading', { level: 1 })).toContainText(ex.title);

      if (!provider) {
        await expect(page.getByText('This exercise has questions only')).toBeVisible();
        await page.getByRole('button', { name: 'Start exercise' }).click();
      } else {
        await expect(page.locator('.token-value')).toHaveText(token);

        // Every external link opens in a new tab without a referrer.
        for (const link of await page.locator('a[target="_blank"]').all()) {
          await expect(link).toHaveAttribute('rel', /noreferrer/);
          await expect(link).toHaveAttribute('href', /^https:\/\//);
        }

        // The starter zip holds exactly the starter files, with the token filled in.
        if (variant?.starterFiles?.length) {
          // So does the folder the one-line command makes, run with a throwaway HOME.
          // (Playwright's Desktop Chrome says it is on Windows, so pick bash.)
          await page.locator('.folder-setup').getByText('Linux / macOS').click();
          const command = await page.locator('.folder-setup code').first().innerText();
          const home = mkdtempSync(join(tmpdir(), 'tf-associate-e2e-'));
          try {
            execFileSync('bash', ['-o', 'pipefail', '-c', command], { env: { ...process.env, HOME: home } });
            const dir = join(home, 'tf-practice', ex.id);
            const unpacked = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile());
            expect(unpacked).toHaveLength(variant.starterFiles.length);
            for (const f of variant.starterFiles) expect(readFileSync(join(dir, f.path), 'utf8'), f.path).toBe(withToken(f.content, token));
          } finally {
            rmSync(home, { recursive: true, force: true });
          }

          await page.getByText('Use a zip file instead').click();
          const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download starter as zip' }).click()]);
          expect(download.suggestedFilename()).toContain(token);
          const zip = unzipSync(new Uint8Array(readFileSync(await download.path())));
          expect(Object.keys(zip).sort()).toEqual(variant.starterFiles.map((f) => f.path).sort());
          for (const f of variant.starterFiles) expect(strFromU8(zip[f.path] ?? new Uint8Array()), f.path).toBe(withToken(f.content, token));
        }
      }

      let firstPredict = true;
      let predictions = 0;
      for (const step of variant?.steps ?? []) {
        if (step.kind === 'predict') {
          const li = page.locator(`li#step-${step.id}`);
          await expect(li, `predict ${step.id} should be visible`).toBeVisible();
          await answer(li.locator('form'), step.question, !firstPredict);
          await expect(li.getByText('Answer locked.')).toBeVisible();
          firstPredict = false;
          predictions++;
        } else if (step.kind === 'paste') {
          const li = page.locator(`li#step-${step.id}`);
          await expect(li, `paste ${step.id} should be visible`).toBeVisible();
          const cmd = withToken(step.command, token);
          await li.getByRole('button', { name: `Copy command: ${cmd}` }).click();
          await expect.poll(() => readClipboard(page)).toBe(cmd);

          const box = li.getByRole('textbox');
          const ext = step.format === 'json' ? 'json' : 'txt';
          for (const fail of fixtures.filter((f) => f.startsWith(`${step.id}.fail-`))) {
            const text = readFileSync(join(fixDir, fail), 'utf8');
            if (!text.trim()) {
              // A command that printed nothing: there is nothing to paste, so Check stays disabled.
              await box.fill(text);
              await expect(li.getByRole('button', { name: 'Check', exact: true })).toBeDisabled();
              continue;
            }
            await box.fill(text);
            await li.getByRole('button', { name: 'Check', exact: true }).click();
            await expect(li.locator('.results'), fail).toContainText(/Fail:|Can’t read:/);
            await expect(li.locator('.check-hint').first(), `${fail} should show a hint`).toBeVisible();
          }
          await box.fill(readFileSync(join(fixDir, `${step.id}.pass.${ext}`), 'utf8'));
          await li.getByRole('button', { name: 'Check', exact: true }).click();
          await expect(li.locator('.results li')).toHaveCount(step.checks.length);
          await expect(li.locator('.results'), `${step.id}.pass`).not.toContainText(/Fail:|Can’t read:/);
          await expect(li.locator('.check-hint')).toHaveCount(0);
        } else if (step.kind === 'compare') {
          // The explanation is markdown; the page shows it without the backticks.
          await expect(page.getByText(step.explain.replace(/[`*]/g, '').slice(0, 60)).first()).toBeVisible();
        }
      }

      // Concept questions: one wrong where the pass rule leaves room, the rest right.
      const concept = page.locator('section[aria-labelledby="concept-h"] li.step');
      await expect(concept).toHaveCount(ex.conceptQuestions.length);
      const spare = ex.conceptQuestions.length - ex.passRule.minConceptCorrect;
      for (const [i, q] of ex.conceptQuestions.entries()) {
        await answer(concept.nth(i).locator('form'), q, !(i === 0 && spare > 0));
        await expect(concept.nth(i).locator('.feedback')).toBeVisible();
      }

      await expect(page.getByRole('heading', { name: 'Passed', exact: true })).toBeVisible();
      if (predictions > 0) await expect(page.getByText(`Predictions right: ${predictions - 1} of ${predictions}`)).toBeVisible();

      // Pastes are never stored.
      const stored = await page.evaluate(() => JSON.stringify(localStorage));
      if (provider) for (const f of fixtures.filter((x) => x.includes('.pass.')).slice(0, 3)) expect(stored).not.toContain(readFileSync(join(fixDir, f), 'utf8').slice(0, 80));

      await page.reload();
      await expect(page.locator('.ex-header .status-text')).toHaveText('Passed');
      expect(existsSync(fixDir) || !provider).toBe(true);
    });
  }
}
