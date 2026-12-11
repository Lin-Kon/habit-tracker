import { test, expect } from "@playwright/test";
import { seedState } from "./seed.js";

test.beforeEach(async ({ page }) => {
    const seed = JSON.stringify(seedState());
    await page.addInitScript(s => {
        if (!sessionStorage.getItem("seeded")) {
            localStorage.setItem("habit-tracker-v1", s);
            sessionStorage.setItem("seeded", "1");
        }
    }, seed);
    await page.route(/fonts\.(googleapis|gstatic)\.com/, route => route.abort());
});

async function mockLocalAI(page, modelIds) {
    await page.addInitScript(() => {
        localStorage.setItem("ai_plugin_mode", "local");
    });
    await page.route("http://127.0.0.1:8080/health", route =>
        route.fulfill({ status: 200, contentType: "text/plain", body: "ok" })
    );
    await page.route("http://127.0.0.1:8080/v1/models", route =>
        route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ data: modelIds.map(id => ({ id })) })
        })
    );
}

test("coach chat shows model dropdown when multiple models are available", async ({ page }) => {
    await mockLocalAI(page, [
        "D:\\AI-Models\\qwen2.5-coder-1.5b-instruct-q4_k_m.gguf",
        "/models/Llama-3.2-3B-Instruct-Q4_K_M.gguf"
    ]);
    await page.goto("/");
    await page.locator("[data-coach-chat]").click();

    const select = page.locator("#cchatModel");
    await expect(select).toBeVisible();
    await expect(select.locator("option")).toHaveCount(2);
    await expect(select.locator("option").first()).toContainText("qwen2.5-coder-1.5b-instruct-q4_k_m");
    await expect(select.locator("option").first()).not.toContainText("AI-Models");
    await expect(page.locator(".cchat-model-name")).toHaveCount(0);
});

test("coach chat skips dropdown and shows model name when only one model is available", async ({ page }) => {
    await mockLocalAI(page, ["D:\\AI-Models\\qwen2.5-3b-instruct-q4_k_m.gguf"]);
    await page.goto("/");
    await page.locator("[data-coach-chat]").click();

    await expect(page.locator("#cchatModel")).toHaveCount(0);
    const label = page.locator(".cchat-model-name");
    await expect(label).toBeVisible();
    await expect(label).toHaveText("qwen2.5-3b-instruct-q4_k_m");
});

test("toggling 'Show model in coach chat' off in Settings hides model UI in chat", async ({ page }) => {
    await mockLocalAI(page, [
        "qwen2.5-coder-1.5b-instruct-q4_k_m.gguf",
        "Llama-3.2-3B-Instruct-Q4_K_M.gguf"
    ]);
    await page.goto("/");

    await page.locator("#settings-btn").click();
    await page.locator('details[data-sec="ai"] > summary').click();
    const toggle = page.locator("[data-ai-show-model]");
    await expect(toggle).toBeChecked();
    await toggle.uncheck();

    await page.locator('.bnav button[data-view="home"]').click();
    await page.locator("[data-coach-chat]").click();

    await expect(page.locator("#cchatModel")).toHaveCount(0);
    await expect(page.locator(".cchat-model-name")).toHaveCount(0);
});
