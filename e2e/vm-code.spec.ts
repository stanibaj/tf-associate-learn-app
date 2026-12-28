import { expect, test } from '@playwright/test';

// Needs no VM files, so CI runs it: only unkernel's JavaScript (the web-* chunk).
test("issue 20: a failed download of the VM's code can be retried without reloading", async ({ page }) => {
  let requests = 0;
  await page.route('**/assets/web-*.js*', (route) => (requests++ === 0 ? route.abort() : route.fallback()));
  await page.goto('/vm-lab.html');
  await page.evaluate(() => ((window as { sameDocument?: boolean }).sameDocument = true));

  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('alert')).toContainText("The VM's code did not download");

  const next = page.waitForRequest('**/assets/web-*.js*');
  await page.getByRole('button', { name: 'Retry' }).click();
  await next;
  // What comes next depends on whether the VM files were built; either way the code is past.
  await expect(page.getByRole('status')).not.toHaveText(/^(Checking this browser|Not started)$/);
  await expect(page.getByRole('main')).not.toContainText("The VM's code did not download");
  expect(await page.evaluate(() => (window as { sameDocument?: boolean }).sameDocument)).toBe(true);
});
