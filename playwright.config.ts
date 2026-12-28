import { defineConfig, devices } from '@playwright/test';

const PORT = 4174;

export default defineConfig({
  globalSetup: './e2e/global-setup.ts',
  testDir: 'e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: process.env.E2E_BASE_URL ?? `http://127.0.0.1:${PORT}`, trace: 'retain-on-failure' },
  // Runs against the production build, so the CSP is the real one.
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npm run build && npx vite preview --port ${PORT} --strictPort --host 127.0.0.1 --bypass-lock`,
        url: `http://127.0.0.1:${PORT}`,
        reuseExistingServer: !process.env.CI, timeout: 120_000,
        // Lets a test turn on the fake browser VM (src/vm/index.ts). Production builds never set it.
        env: { VITE_VM_FAKE: '1' },
      },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, isMobile: false } },
  ],
});
