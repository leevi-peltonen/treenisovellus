import { defineConfig, devices } from "@playwright/test";

/**
 * Päästä päähän -testit (#94). Ajetaan selaimessa `npm run dev` -palvelinta vasten, jolloin
 * tietokantana on sql.js (src/devDb.ts) ja jokainen testi alkaa tyhjästä tietokannasta.
 */
export default defineConfig({
  testDir: "e2e",
  // Oma pääte, jotta vitest ei yritä ajaa näitä yksikkötesteinä.
  testMatch: "**/*.e2e.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:1420",
    // Sovelluksen minimi-ikkunakoko
    viewport: { width: 900, height: 600 },
    locale: "fi-FI",
    screenshot: "only-on-failure",
    trace: "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 900, height: 600 } } }],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:1420",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
