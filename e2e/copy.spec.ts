import { expect, test } from '@playwright/test';

/**
 * Copy buttons must work on plain HTTP too (e.g. a tailnet address), where
 * browsers don't offer navigator.clipboard. Set E2E_INSECURE_URL to such an
 * origin to cover that case; the default run covers the secure-context path.
 * The clipboard is read back from a secure 127.0.0.1 page in the same browser
 * (E2E_BASE_URL when set, e.g. a local container).
 */
const SECURE = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${process.env.E2E_SECURE_PORT ?? '4174'}`;
const TARGET = process.env.E2E_INSECURE_URL ?? SECURE;

test(`copy buttons put the exact text on the clipboard (${TARGET})`, async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: SECURE });
  const page = await context.newPage();
  await page.goto(`${TARGET}/#/exercise/E3.1`);
  await page.getByRole('button', { name: 'Start exercise' }).click();
  const token = (await page.locator('.token-value').textContent())?.trim() ?? '';
  expect(token).toMatch(/^tfx-[a-z0-9]{5}$/);

  const reader = await context.newPage();
  await reader.goto(SECURE);
  const clipboard = () => reader.evaluate(() => navigator.clipboard.readText());

  // A starter file.
  const copyMain = page.getByRole('button', { name: 'Copy main.tf' });
  await copyMain.click();
  await expect(copyMain).toContainText('Copied');
  const main = await clipboard();
  expect(main).toContain(`web-${token}`);
  expect(main).toContain('resource "docker_image" "nginx"');

  // The token.
  await page.getByRole('button', { name: 'Copy token' }).click();
  await expect.poll(clipboard).toBe(token);

  // A command.
  await page.getByRole('button', { name: 'Copy starter download command' }).click();
  await expect.poll(clipboard).toContain(`${TARGET}/starter/${token}/E3.1-docker.tar`);
});
