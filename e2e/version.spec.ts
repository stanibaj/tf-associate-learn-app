import { expect, test } from '@playwright/test';

/** Only against a deployment: the dev factory sets the commit it wants to test. */
const EXPECTED = process.env.EXPECTED_COMMIT;

test('the deployment runs the expected commit', async ({ request }) => {
  test.skip(!EXPECTED, 'EXPECTED_COMMIT is not set');
  const res = await request.get('/version');
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ commit: EXPECTED });
});
