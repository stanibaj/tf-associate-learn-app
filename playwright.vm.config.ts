import { defineConfig, devices } from '@playwright/test';

// The browser VM test (npm run test:vm). It needs the VM files (npm run
// vm:build, or E2E_BASE_URL of a running production container), so it lives
// outside e2e/ and npm run test:e2e never picks it up.
const PORT = 4175;

export default defineConfig({
  globalSetup: './e2e/global-setup.ts',
  testDir: 'vm-tests',
  timeout: 1_200_000,
  reporter: 'list',
  use: { baseURL: process.env.E2E_BASE_URL ?? `http://127.0.0.1:${PORT}`, trace: 'retain-on-failure' },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: `npm run build && npx vite preview --port ${PORT} --strictPort --host 127.0.0.1 --bypass-lock`, url: `http://127.0.0.1:${PORT}`, reuseExistingServer: true, timeout: 120_000 },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    // Not part of the go/no-go; run with --project to record how they do.
    ...(process.env.VM_ALL_BROWSERS
      ? [
          { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
          { name: 'webkit', use: { ...devices['Desktop Safari'] } },
        ]
      : []),
  ],
});
