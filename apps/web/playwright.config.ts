import { defineConfig, devices } from '@playwright/test';

// End-to-end tests (docs/tech/07): real browsers against the app and the local Supabase stack.
// Locally `pnpm e2e` starts the dev server on port 3005 (or reuses one); CI runs the built app.

const PORT = 3005;
const CI = Boolean(process.env.CI);

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${String(PORT)}`,
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
    ...devices['Pixel 7'],
  },
  projects: [{ name: 'phone' }],
  webServer: {
    command: CI
      ? `pnpm exec next start -p ${String(PORT)}`
      : `pnpm exec next dev -p ${String(PORT)}`,
    url: `http://localhost:${String(PORT)}`,
    reuseExistingServer: !CI,
    timeout: 120_000,
    // The Daily's switch is on for its tests (production keeps it off until launch).
    env: {
      NEXT_TELEMETRY_DISABLED: '1',
      DAILY_ENABLED: 'on',
      GOOGLE_SIGN_IN: 'on',
      CREWS: 'on',
      TV_MODE: 'on',
      SCENES: 'on',
    },
  },
});
