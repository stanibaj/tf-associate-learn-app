import { expect, test } from '@playwright/test';
import { expectPass, run, startVm, writeE31 } from './helpers';

test('E3.1 (Docker) runs in the browser VM', async ({ page, context, baseURL, request }) => {
  const origin = new URL(baseURL ?? '').origin;
  const requests: string[] = [];
  const problems: string[] = [];
  let downloaded = 0;
  context.on('request', (r) => requests.push(r.url()));
  context.on('response', (r) => {
    // Not the HEAD that asks whether the image is there.
    if (r.request().method() === 'GET' && new URL(r.url()).pathname.startsWith('/vm/')) downloaded += Number(r.headers()['content-length'] ?? 0);
  });
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  const forVm = () => requests.filter((u) => /\/vm\/|unkernel/.test(new URL(u).pathname));

  await page.goto('/vm-lab.html');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  await page.waitForLoadState('networkidle');
  expect(forVm(), 'nothing for the VM before Start').toEqual([]);
  expect(requests.filter((u) => u.endsWith('.wasm'))).toEqual([]);

  await page.evaluate(() => {
    const vm = window.vmLab;
    vm?.subscribe(() => {
      const state = vm.getState();
      if (state.phase === 'downloading') document.body.dataset.downloaded = String(Math.max(state.loadedBytes, Number(document.body.dataset.downloaded ?? 0)));
    });
  });
  const times: Record<string, number> = { 'Start to docker ps': await startVm(page) };
  expect(Number(await page.locator('body').getAttribute('data-downloaded')), 'download progress').toBeGreaterThan(1_000_000);
  expect(times['Start to docker ps']).toBeLessThan(180_000);

  // Through the page's own command box too.
  await page.getByLabel('Command').fill('docker ps && id -un');
  await page.getByRole('button', { name: 'Run' }).click();
  await expect(page.getByRole('log')).toContainText(/CONTAINER ID[\s\S]*user\n\[exit 0/, { timeout: 60_000 });

  await writeE31(page, times);

  expect(await run(page, times, 'terraform version', 'terraform version')).toContain('Terraform v1.12.2');
  await run(page, times, 'which editors', 'command -v nano vi');
  await run(page, times, 'terraform init', 'terraform init -no-color');
  const plan = await run(page, times, 'terraform plan', 'terraform plan -no-color');
  expectPass('plan', plan);
  expect(times['terraform plan']).toBeLessThan(60_000);
  await run(page, times, 'terraform apply', 'terraform apply -auto-approve -no-color');
  expectPass('show', await run(page, times, 'terraform show', 'terraform show -json'));

  const nginx = await page.evaluate(async () => {
    const res = await window.vmLab?.fetch(8080);
    return { status: res?.status, body: (await res?.text()) ?? '' };
  });
  expect(nginx.status).toBe(200);
  expect(nginx.body).toContain('Welcome to nginx!');

  expectPass('destroy', await run(page, times, 'terraform destroy', 'terraform destroy -auto-approve -no-color'));
  expect(await run(page, times, 'docker images', 'docker images -q')).toBe('');
  expect(await run(page, times, 'second apply', 'terraform apply -auto-approve -no-color')).toContain('Apply complete! Resources: 2 added');
  await run(page, times, 'second destroy', 'terraform destroy -auto-approve -no-color');

  const vmBytes = downloaded;
  const memory = await run(page, times, 'free', 'free -m; df -m /var/lib/docker /tmp');
  const manifest = (await (await request.get('/vm/manifest.json')).json()) as { rootfs: { name: string; size: number }; licenses: string };
  const range = await request.get(`/vm/${manifest.rootfs.name}`, { headers: { Range: 'bytes=0-1023' } });
  expect(range.status()).toBe(206);
  expect((await range.body()).length).toBe(1024);
  expect((await request.get(`/vm/${manifest.licenses}`)).status()).toBe(200);

  expect(requests.filter((u) => !u.startsWith('blob:') && new URL(u).origin !== origin)).toEqual([]);
  expect(problems).toEqual([]);
  console.log(memory);
  console.log(JSON.stringify({ times, rootfsBytes: manifest.rootfs.size, downloadedFromVm: vmBytes }, null, 2));
});
