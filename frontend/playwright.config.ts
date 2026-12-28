import { defineConfig } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 3,
  timeout: 20_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "en-GB",
    timezoneId: "Europe/London",
    // The sky draws still frames in this mode, which keeps software rendering cheap.
    contextOptions: { reducedMotion: "reduce" },
    channel: process.env.CI ? undefined : "chrome",
  },
  webServer: {
    command: `npm start -- -p ${PORT}`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
  },
});
