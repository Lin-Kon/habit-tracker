// Browser smoke tests. Runs the app in Chromium at phone size. Serves the app with tools/serve.mjs.
import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;
const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || `http://127.0.0.1:${PORT}`;
export default defineConfig({
    testDir: "tests/e2e",
    timeout: process.env.CI ? 30_000 : 45_000,
    expect: { timeout: process.env.CI ? 5_000 : 8_000 },
    fullyParallel: true,
    workers: process.env.CI ? undefined : 2, // lower to 1 if RAM is tight
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
    use: {
        baseURL: BASE_URL,
        trace: process.env.CI ? "on-first-retry" : "off",
        serviceWorkers: "block",
        ...devices["Pixel 7"],
    },
    projects: [{ name: "phone-chromium", use: { ...devices["Pixel 7"], browserName: "chromium" } }],
    ...(process.env.PLAYWRIGHT_BASE_URL ? {} : {
        webServer: {
            command: `node tools/serve.mjs ${PORT}`,
            url: BASE_URL,
            reuseExistingServer: !process.env.CI,
        },
    }),
});
