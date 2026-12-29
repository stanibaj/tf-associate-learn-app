import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { applyToken } from '../src/engine/token';

/** New attempt and Reset environment on the real VM (issue #23). The same with the fake: e2e/vm-cleanup.spec.ts. */
const solution = readFileSync(join(import.meta.dirname, '..', 'fixtures/E3.1/docker/solution/container.tf'), 'utf8');
const rows = (page: Page) => page.getByRole('region', { name: 'Terminal' }).locator('.xterm-rows');
const input = (page: Page) => page.getByRole('textbox', { name: 'Terminal input' });
const PROMPT = /tf-practice\/E3\.1\$/;

/** Types a command on a clear screen, and waits until the screen shows what it should. */
async function command(page: Page, line: string, shows: RegExp) {
  await input(page).focus();
  await page.keyboard.type('clear');
  await page.keyboard.press('Enter');
  await page.keyboard.type(line);
  await page.keyboard.press('Enter');
  await expect(rows(page)).toContainText(shows, { timeout: 180_000 });
  // The command has ended only once the prompt is back: until then New attempt is refused.
  await expect(rows(page)).toContainText(/tf-practice\/E3\.1\$\s*$/, { timeout: 60_000 });
}

const token = async (page: Page) => (await page.locator('.token-value').textContent()) ?? '';

/** Adds the solution to the starter's main.tf, then init and apply. */
async function apply(page: Page) {
  await input(page).focus();
  await page.keyboard.type("cat >> main.tf <<'EOF'\n");
  await page.keyboard.type(applyToken(solution, await token(page)));
  await page.keyboard.type('EOF\n');
  await command(page, 'terraform init -no-color && echo init-ok', /\ninit-ok|successfully initialized[\s\S]*init-ok/);
  await command(page, 'terraform apply -auto-approve -no-color', /Apply complete! Resources: 2 added/);
}

const destroy = (page: Page) => command(page, 'terraform destroy -auto-approve -no-color', /Destroy complete! Resources: 2 destroyed/);
/** The names of all containers, between brackets. */
const CONTAINERS = `echo "all=[$(docker ps -a --format '{{.Names}}' | tr '\\n' ' ')]"`;

test('issue 23: New attempt removes or keeps the old containers, and Reset environment gives a clean VM', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('dialog', (d) => void d.accept());
  await page.setViewportSize({ width: 1440, height: 900 });
  const newAttempt = page.getByRole('button', { name: 'New attempt' });
  const leftovers = page.getByRole('dialog', { name: 'Left from your last attempt' });

  await page.goto('/?vm=1#/exercise/E3.1');
  await page.getByRole('button', { name: 'Start exercise' }).click();
  await page.locator('.run-choice').getByText('Run in browser').click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(rows(page)).toContainText(PROMPT, { timeout: 240_000 });
  const first = await token(page);
  await apply(page);

  await test.step('Remove them', async () => {
    await newAttempt.click();
    await expect(leftovers.getByRole('listitem')).toHaveText([`web-${first}`], { timeout: 120_000 });
    await page.screenshot({ path: test.info().outputPath('leftovers.png') });
    await leftovers.getByRole('button', { name: 'Remove them' }).click();
    await expect(leftovers).toHaveCount(0, { timeout: 120_000 });
    const second = await token(page);
    expect(second).not.toBe(first);
    await expect(page.getByText(`The folder for ${second} is ready.`)).toBeVisible();
    await expect(page.getByText('still uses port')).toHaveCount(0);
    await expect(rows(page)).toContainText(PROMPT, { timeout: 60_000 });
    await command(page, CONTAINERS, /all=\[\]/);
    await command(page, 'pwd; cat .tf-practice-token; ls -A; grep -c TODO main.tf; grep -c docker_container.web main.tf; echo end', new RegExp(`tf-practice/E3\\.1\\s*${second}[\\s\\S]*main\\.tf`));
    await expect(rows(page)).not.toContainText('terraform.tfstate');
    await command(page, 'ls ~/tf-practice/.previous; ls ~/tf-practice/.previous/*/terraform.tfstate', new RegExp(`E3\\.1-${first}[\\s\\S]*E3\\.1-${first}/terraform\\.tfstate`));
    await apply(page);
    await destroy(page);
  });

  await test.step('after destroy, New attempt brings the nginx image back', async () => {
    await command(page, 'echo "image=[$(docker images -q nginx:stable-alpine)]"', /image=\[\]/);
    const previous = await token(page);
    await newAttempt.click();
    await expect(page.locator('.token-value')).not.toHaveText(previous);
    await expect(page.getByText(`The folder for ${await token(page)} is ready.`)).toBeVisible({ timeout: 120_000 });
    await expect(leftovers).toHaveCount(0);
    await expect(rows(page)).toContainText(PROMPT, { timeout: 60_000 });
    await command(page, 'echo "image=[$(docker images -q nginx:stable-alpine)]"', /image=\[[0-9a-f]{12}\]/);
  });

  await test.step('Keep them, with the port still in use', async () => {
    const kept = await token(page);
    await apply(page);
    await command(page, `docker network create shared-${kept} >/dev/null && echo made`, /\nmade|[0-9a-z]made/);
    await newAttempt.click();
    await expect(leftovers.getByRole('listitem')).toHaveText([`web-${kept}`, `shared-${kept}`], { timeout: 120_000 });
    await leftovers.getByRole('button', { name: 'Keep them' }).click();
    await expect(page.getByText(`The container web-${kept} still uses port 8080`)).toBeVisible({ timeout: 120_000 });
    await expect(rows(page)).toContainText(PROMPT, { timeout: 60_000 });
    await command(page, CONTAINERS, new RegExp(`all=\\[web-${kept} \\]`));
  });

  await test.step('Reset environment', async () => {
    await page.getByLabel('to add').fill('2');
    await page.getByLabel('to change').fill('0');
    await page.getByLabel('to destroy').fill('0');
    await page.getByRole('button', { name: 'Lock in answer' }).click();
    const progress = () => page.evaluate(() => localStorage.getItem('tf-associate:progress:v1'));
    const before = await progress();
    const current = await token(page);

    await page.getByRole('button', { name: 'Reset environment' }).click();
    const dialog = page.getByRole('dialog', { name: 'Reset environment?' });
    await page.screenshot({ path: test.info().outputPath('reset.png') });
    await dialog.getByRole('button', { name: 'Delete and reset' }).click();
    await expect(dialog).toHaveCount(0, { timeout: 120_000 });
    await expect(rows(page)).toContainText(PROMPT, { timeout: 240_000 });
    await command(page, CONTAINERS, /all=\[\]/);
    await command(page, 'cat .tf-practice-token; ls -A ~/tf-practice; echo end', new RegExp(`${current}\\s*E3\\.1\\s*end`));
    await apply(page);
    await destroy(page);
    expect(await progress()).toBe(before);
    await page.screenshot({ path: test.info().outputPath('after.png') });
  });

  expect(problems).toEqual([]);
});
