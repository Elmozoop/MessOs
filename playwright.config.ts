import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

export default defineConfig({
  testDir: './e2e',
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // PW_CHANNEL=chrome uses the installed browser instead of Playwright's download.
    channel: process.env.PW_CHANNEL,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run build && npm start',
    url: `http://localhost:${PORT}/api/session`,
    timeout: 120_000,
    env: {
      PORT: String(PORT),
      SETUP_CODE: 'E2ESETUP',
      // A new empty database for every run.
      DATABASE_URL: `file:${join(tmpdir(), `mess-e2e-${Date.now()}.db`)}`,
    },
  },
});
