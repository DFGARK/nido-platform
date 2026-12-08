import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3100);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${port}`;

/**
 * End-to-end tests against the demo app (PGlite, fictitious data).
 * By default Playwright builds the app and starts a production server on a separate demo database
 * (.data/pglite-e2e), so it can run while `pnpm dev` is open (Next allows one dev server per folder).
 * Set E2E_BASE_URL to test an already running server instead. CHROME_PATH uses an installed Chrome.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ["--no-sandbox"] } : undefined,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, grep: /@mobile/ },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npx next build && npx next start -p ${port}`,
        url: `${baseURL}/es`,
        timeout: 400_000,
        reuseExistingServer: !process.env.CI,
        env: { NEXT_PUBLIC_DEMO_MODE: "true", NIDO_ENV: "local", NIDO_PGLITE_DIR: ".data/pglite-e2e", NEXT_PUBLIC_SITE_URL: baseURL },
      },
});
