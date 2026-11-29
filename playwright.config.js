// Browser smoke tests. Runs the app in Chromium at phone size. Serves the app with tools/serve.mjs.
import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;
export default defineConfig({
    testDir: "tests/e2e",
    timeout: 30_000,
    expect: { timeout: 5_000 },
    fullyParallel: true,
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
    use: {
        baseURL: `http://127.0.0.1:${PORT}`,
        trace: "retain-on-failure",
        ...devices["Pixel 7"],
    },
    projects: [{ name: "phone-chromium", use: { ...devices["Pixel 7"], browserName: "chromium" } }],
    webServer: {
        command: `node tools/serve.mjs ${PORT}`,
        url: `http://127.0.0.1:${PORT}`,
        reuseExistingServer: !process.env.CI,
    },
});
